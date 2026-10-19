import { ApiError, networkError, toApiError } from '@/lib/api-error'

export type Role = 'user' | 'merchant' | 'admin'

export interface User {
  id: string
  email: string
  role: Role
  created_at: string
}

/** Body login & refresh (bentuk OAuth2, tanpa envelope `data`). Refresh token hanya di cookie HttpOnly. */
export interface SessionResponse {
  access_token: string
  token_type: 'Bearer'
  expires_in: number
  expires_at: string
  user: User
}

export interface Session {
  accessToken: string
  /** Epoch ms. */
  expiresAt: number
  user: User
}

const REFRESH_PATH = '/api/auth/refresh'
const REFRESH_LOCK = 'paysim:auth-refresh'
/** Refresh lebih awal agar token tidak kedaluwarsa di tengah jalan (jam client bisa sedikit meleset). */
const EXPIRY_SKEW_MS = 30_000

// ---- Store sesi (memori saja: access token tidak pernah ke localStorage → tidak bisa dicuri XSS dari storage) ----

let session: Session | null = null
const listeners = new Set<() => void>()

export function getSession(): Session | null {
  return session
}

/** Untuk `useSyncExternalStore`. */
export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function setSession(next: Session | null): void {
  session = next
  listeners.forEach((l) => {
    l()
  })
}

export function applySessionResponse(body: SessionResponse): Session {
  const next: Session = {
    accessToken: body.access_token,
    expiresAt: Date.parse(body.expires_at),
    user: body.user,
  }
  setSession(next)
  return next
}

export function clearSession(): void {
  if (session !== null) setSession(null)
}

// ---- Refresh single-flight ----

let inflight: Promise<Session> | null = null

/**
 * Rotasi refresh token. Backend menganggap dua refresh dengan cookie yang sama sebagai
 * pencurian (reuse) dan mencabut seluruh sesi, jadi refresh WAJIB satu per satu:
 *   - dalam satu tab: semua pemanggil berbagi promise yang sama;
 *   - antar tab: Web Locks menyerialkan, tab berikutnya mengirim cookie hasil rotasi tab sebelumnya.
 *
 * Gagal 401/403 (sesi mati: invalid/expired/reused/nonaktif) → sesi dihapus.
 * Gagal sementara (jaringan/429/5xx) → sesi dipertahankan, error dilempar (aman diulang).
 */
export function refreshSession(): Promise<Session> {
  inflight ??= withRefreshLock(doRefresh).finally(() => {
    inflight = null
  })
  return inflight
}

function withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  // `navigator.locks` tidak ada di browser lama / konteks non-secure (http selain localhost).
  if (typeof navigator === 'undefined' || !('locks' in navigator)) return fn()
  return navigator.locks.request(REFRESH_LOCK, fn)
}

async function doRefresh(): Promise<Session> {
  let res: Response
  try {
    res = await fetch(REFRESH_PATH, { method: 'POST', credentials: 'same-origin' })
  } catch (err) {
    throw networkError(err)
  }
  if (!res.ok) {
    const err = await toApiError(res)
    if (err.status === 401 || err.status === 403) clearSession()
    throw err
  }
  return applySessionResponse((await res.json()) as SessionResponse)
}

/**
 * Access token untuk request berikutnya; refresh lebih dulu bila hampir kedaluwarsa.
 * `null` = belum login. Refresh proaktif yang gagal sementara tidak menggagalkan request
 * selama token lama belum benar-benar kedaluwarsa.
 */
export async function getFreshAccessToken(now = Date.now()): Promise<string | null> {
  const current = session
  if (current === null) return null
  if (current.expiresAt - now > EXPIRY_SKEW_MS) return current.accessToken
  try {
    return (await refreshSession()).accessToken
  } catch (err) {
    const transient = err instanceof ApiError && err.status !== 401 && err.status !== 403
    if (transient && current.expiresAt > now) return current.accessToken
    throw err
  }
}
