import { ApiError, ErrorCode, isApiError, networkError, toApiError } from '@/lib/api-error'
import { clearSession, getFreshAccessToken, getSession, refreshSession } from '@/lib/auth'

// Satu-satunya tempat yang tahu dua bentuk respons backend:
//   - endpoint resource → `{ data, meta? }` (apiGet/apiList/apiPost/apiMutate meng-unwrap);
//   - endpoint auth     → objek langsung (authPost, hanya untuk features/auth).
// Path selalu relatif `/api/...`: dev lewat proxy Vite, production lewat Caddy (satu origin).

export type QueryParams = Record<string, string | number | readonly string[] | null | undefined>

export interface ListMeta {
  next_cursor: string | null
}

export interface ListResult<T> {
  data: T[]
  meta: ListMeta
}

export interface MutationResult<T> {
  data: T
  /** `true` = hasil lama yang diputar ulang (Idempotency-Key sama) — jangan tampilkan notifikasi sukses ganda. */
  replayed: boolean
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: QueryParams
  headers?: Record<string, string>
  signal?: AbortSignal
  /** Kirim access token + tangani 401 (default `true`). */
  auth?: boolean
}

function buildUrl(path: string, query?: QueryParams): string {
  if (!query) return path
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined) continue
    if (typeof value === 'object') {
      for (const v of value) params.append(key, v)
    } else {
      params.append(key, String(value))
    }
  }
  const qs = params.toString()
  return qs ? `${path}?${qs}` : path
}

async function send(url: string, opts: RequestOptions, token: string | null): Promise<Response> {
  const headers = new Headers(opts.headers)
  headers.set('Accept', 'application/json')
  if (opts.body !== undefined) headers.set('Content-Type', 'application/json')
  if (token !== null) headers.set('Authorization', `Bearer ${token}`)
  try {
    return await fetch(url, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: 'same-origin',
      signal: opts.signal,
    })
  } catch (err) {
    // Abort dari pemanggil (TanStack Query membatalkan query) diteruskan apa adanya.
    if (opts.signal?.aborted) throw err
    throw networkError(err)
  }
}

/**
 * Inti semua request. 401 `ACCESS_TOKEN_EXPIRED` → refresh (single-flight) lalu ulang SEKALI;
 * 401 lain (token palsu/rusak, atau tetap 401 setelah refresh) → sesi dihapus → login ulang.
 */
export async function request(path: string, opts: RequestOptions = {}): Promise<Response> {
  const url = buildUrl(path, opts.query)
  const useAuth = opts.auth ?? true
  const token = useAuth ? await getFreshAccessToken() : null

  let res = await send(url, opts, token)
  if (res.status === 401 && token !== null) {
    const err = await toApiError(res)
    if (err.code !== ErrorCode.AccessTokenExpired) {
      clearSession()
      throw err
    }
    // Request lain mungkin sudah me-refresh selama request ini berjalan → cukup pakai token baru.
    const current = getSession()?.accessToken
    const retryToken =
      current !== undefined && current !== token ? current : (await refreshSession()).accessToken
    res = await send(url, opts, retryToken)
    if (res.status === 401) clearSession()
  }
  if (!res.ok) throw await toApiError(res)
  return res
}

async function readJson(res: Response): Promise<unknown> {
  if (res.status === 204) return undefined
  try {
    return await res.json()
  } catch {
    throw new ApiError(res.status, ErrorCode.Internal, 'Respons server bukan JSON yang valid')
  }
}

function unwrap(res: Response, body: unknown): { data: unknown; meta?: unknown } {
  if (typeof body !== 'object' || body === null || !('data' in body)) {
    throw new ApiError(res.status, ErrorCode.Internal, 'Respons server tidak memiliki field data')
  }
  return body
}

type ReadOptions = Pick<RequestOptions, 'query' | 'signal'>

/** GET endpoint resource → isi `data`. */
export async function apiGet<T>(path: string, opts: ReadOptions = {}): Promise<T> {
  const res = await request(path, opts)
  return unwrap(res, await readJson(res)).data as T
}

/** GET endpoint list → `{ data, meta }` (meta.next_cursor untuk keyset pagination). */
export async function apiList<T>(path: string, opts: ReadOptions = {}): Promise<ListResult<T>> {
  const res = await request(path, opts)
  const body = unwrap(res, await readJson(res))
  if (!Array.isArray(body.data)) {
    throw new ApiError(res.status, ErrorCode.Internal, 'Respons list tidak berisi array')
  }
  const meta = (body.meta ?? { next_cursor: null }) as ListMeta
  return { data: body.data as T[], meta }
}

async function sendJson<T>(
  method: 'POST' | 'PATCH',
  path: string,
  body: unknown,
  opts: Pick<RequestOptions, 'signal'>,
): Promise<T> {
  const res = await request(path, { ...opts, method, body })
  return unwrap(res, await readJson(res)).data as T
}

/** POST tanpa Idempotency-Key (mis. create top-up Midtrans) → isi `data`. */
export function apiPost<T>(
  path: string,
  body?: unknown,
  opts: Pick<RequestOptions, 'signal'> = {},
): Promise<T> {
  return sendJson<T>('POST', path, body, opts)
}

/** PATCH (ubah sebagian resource, mis. status akun di panel admin) → isi `data`. */
export function apiPatch<T>(
  path: string,
  body: unknown,
  opts: Pick<RequestOptions, 'signal'> = {},
): Promise<T> {
  return sendJson<T>('PATCH', path, body, opts)
}

/** `409 IDEMPOTENCY_IN_PROGRESS` = request sebelumnya (key sama) masih diproses server. */
export const IN_PROGRESS_RETRY_DELAY_MS = 1000
export const IN_PROGRESS_MAX_RETRIES = 3

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason as Error)
      return
    }
    const id = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(id)
        reject(signal.reason as Error)
      },
      { once: true },
    )
  })
}

/**
 * POST mutasi uang dengan Idempotency-Key. Key dibuat SEKALI per aksi user dan dipakai ulang
 * untuk setiap retry aksi yang sama (409/429/503/jaringan putus). 409 IN_PROGRESS diulang
 * otomatis beberapa kali dengan key sama — hasilnya diputar ulang begitu request pertama selesai.
 */
export async function apiMutate<T>(
  path: string,
  body: unknown,
  idempotencyKey: string,
  opts: Pick<RequestOptions, 'signal'> = {},
): Promise<MutationResult<T>> {
  const send = () =>
    request(path, {
      ...opts,
      method: 'POST',
      body,
      headers: { 'Idempotency-Key': idempotencyKey },
    })
  let res: Response
  for (let attempt = 0; ; attempt++) {
    try {
      res = await send()
      break
    } catch (err) {
      if (!isApiError(err, ErrorCode.IdempotencyInProgress) || attempt >= IN_PROGRESS_MAX_RETRIES) {
        throw err
      }
      await sleep(IN_PROGRESS_RETRY_DELAY_MS, opts.signal)
    }
  }
  return {
    data: unwrap(res, await readJson(res)).data as T,
    replayed: res.headers.get('Idempotent-Replayed') === 'true',
  }
}

/**
 * POST endpoint auth (`/api/auth/*`): body apa adanya tanpa unwrap. Default tanpa access token
 * (login/register/logout); `auth: true` untuk logout-all.
 */
export async function authPost<T = undefined>(
  path: string,
  body?: unknown,
  opts: Pick<RequestOptions, 'auth' | 'signal'> = {},
): Promise<T> {
  const res = await request(path, { auth: false, ...opts, method: 'POST', body })
  return (await readJson(res)) as T
}
