import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { apiGet, apiList, apiMutate, authPost } from '@/lib/api-client'
import { ApiError, ErrorCode } from '@/lib/api-error'
import { applySessionResponse, clearSession, getFreshAccessToken, getSession } from '@/lib/auth'
import type { SessionResponse } from '@/lib/auth'

// ---- Fake backend: fetch diganti handler per path, setiap panggilan dicatat ----

type Handler = (req: Request) => Response | Promise<Response>

let routes: Record<string, Handler>
let calls: Request[]

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

function apiErr(status: number, code: string, headers: Record<string, string> = {}): Response {
  return json(status, { error: { code, message: code } }, headers)
}

function sessionBody(token: string, expiresInMs = 15 * 60_000): SessionResponse {
  return {
    access_token: token,
    token_type: 'Bearer',
    expires_in: Math.round(expiresInMs / 1000),
    expires_at: new Date(Date.now() + expiresInMs).toISOString(),
    user: { id: 'u1', email: 'a@x.id', role: 'user', created_at: '2026-10-19T00:00:00Z' },
  }
}

const bearer = (req: Request) => req.headers.get('Authorization')
const callsTo = (path: string) => calls.filter((r) => new URL(r.url).pathname === path)

/** Endpoint yang hanya menerima access token `valid`; token lain → ACCESS_TOKEN_EXPIRED. */
function protectedRoute(body: unknown): Handler {
  return (req) =>
    bearer(req) === 'Bearer valid' ? json(200, body) : apiErr(401, ErrorCode.AccessTokenExpired)
}

beforeEach(() => {
  routes = {}
  calls = []
  clearSession()
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const req = new Request(new URL(input, 'http://paysim.test'), init)
    calls.push(req)
    const handler = routes[new URL(req.url).pathname]
    if (!handler) throw new Error(`route tidak terdaftar: ${req.url}`)
    return handler(req)
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('unwrap & request', () => {
  it('apiGet mengirim Bearer dan mengembalikan isi data', async () => {
    applySessionResponse(sessionBody('valid'))
    routes['/api/wallet/balance'] = protectedRoute({ data: { balance: '150000.05' } })

    await expect(apiGet('/api/wallet/balance')).resolves.toEqual({ balance: '150000.05' })
    expect(bearer(calls[0]!)).toBe('Bearer valid')
  })

  it('apiList mempertahankan meta dan mengirim query berulang', async () => {
    applySessionResponse(sessionBody('valid'))
    routes['/api/wallet/transactions'] = protectedRoute({
      data: [{ id: 't1' }],
      meta: { next_cursor: 'abc' },
    })

    const res = await apiList('/api/wallet/transactions', {
      query: { limit: 20, type: ['topup', 'transfer_in'], cursor: undefined },
    })

    expect(res).toEqual({ data: [{ id: 't1' }], meta: { next_cursor: 'abc' } })
    expect(new URL(calls[0]!.url).search).toBe('?limit=20&type=topup&type=transfer_in')
  })

  it('error backend → ApiError dengan code dan Retry-After', async () => {
    routes['/api/auth/login'] = () => apiErr(429, ErrorCode.RateLimited, { 'Retry-After': '6' })

    const err = await authPost('/api/auth/login', {}).catch((e: unknown) => e)

    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 429, code: ErrorCode.RateLimited, retryAfter: 6 })
    expect((err as ApiError).retryable).toBe(true)
  })

  it('respons non-JSON (502 proxy) dan jaringan putus tetap jadi ApiError', async () => {
    applySessionResponse(sessionBody('valid'))
    routes['/api/a'] = () => new Response('Bad Gateway', { status: 502 })
    routes['/api/b'] = () => {
      throw new TypeError('fetch failed')
    }

    await expect(apiGet('/api/a')).rejects.toMatchObject({
      status: 502,
      code: ErrorCode.Unavailable,
    })
    await expect(apiGet('/api/b')).rejects.toMatchObject({ status: 0, code: ErrorCode.Network })
  })

  it('respons resource tanpa envelope data ditolak', async () => {
    applySessionResponse(sessionBody('valid'))
    routes['/api/x'] = protectedRoute({ balance: '1.00' })

    await expect(apiGet('/api/x')).rejects.toMatchObject({ code: ErrorCode.Internal })
  })

  it('authPost tidak meng-unwrap dan tidak mengirim access token', async () => {
    applySessionResponse(sessionBody('valid'))
    routes['/api/auth/login'] = () => json(200, sessionBody('baru'))

    const body = await authPost<SessionResponse>('/api/auth/login', { email: 'a@x.id' })

    expect(body.access_token).toBe('baru')
    expect(bearer(calls[0]!)).toBeNull()
  })
})

describe('apiMutate', () => {
  it('mengirim Idempotency-Key dan membaca Idempotent-Replayed', async () => {
    applySessionResponse(sessionBody('valid'))
    routes['/api/wallet/transfer'] = () =>
      json(201, { data: { reference_id: 'r1' } }, { 'Idempotent-Replayed': 'true' })

    const res = await apiMutate('/api/wallet/transfer', { amount: '1.00' }, 'key-1')

    expect(res).toEqual({ data: { reference_id: 'r1' }, replayed: true })
    expect(calls[0]!.headers.get('Idempotency-Key')).toBe('key-1')
    expect(await calls[0]!.json()).toEqual({ amount: '1.00' })
  })

  it('respons pertama (tanpa Idempotent-Replayed) → replayed false', async () => {
    applySessionResponse(sessionBody('valid'))
    routes['/api/wallet/transfer'] = () => json(201, { data: { reference_id: 'r1' } })

    const res = await apiMutate('/api/wallet/transfer', { amount: '1.00' }, 'key-1')

    expect(res.replayed).toBe(false)
  })

  it('setelah refresh, request diulang dengan body & key yang sama', async () => {
    applySessionResponse(sessionBody('lama'))
    routes['/api/auth/refresh'] = () => json(200, sessionBody('valid'))
    routes['/api/wallet/transfer'] = protectedRoute({ data: { ok: true } })

    await apiMutate('/api/wallet/transfer', { amount: '5.00' }, 'key-2')

    const sent = callsTo('/api/wallet/transfer')
    expect(sent).toHaveLength(2)
    for (const req of sent) {
      expect(req.headers.get('Idempotency-Key')).toBe('key-2')
      expect(await req.json()).toEqual({ amount: '5.00' })
    }
  })
})

describe('refresh token', () => {
  it('single-flight: 10 request serentak dengan token kedaluwarsa → tepat 1 refresh', async () => {
    applySessionResponse(sessionBody('lama'))
    routes['/api/auth/refresh'] = async () => {
      await new Promise((r) => setTimeout(r, 20))
      return json(200, sessionBody('valid'))
    }
    routes['/api/wallet/balance'] = protectedRoute({ data: { balance: '1.00' } })

    const results = await Promise.all(
      Array.from({ length: 10 }, () => apiGet('/api/wallet/balance')),
    )

    expect(results).toHaveLength(10)
    expect(callsTo('/api/auth/refresh')).toHaveLength(1)
    expect(getSession()?.accessToken).toBe('valid')
  })

  it('token sudah diganti request lain → ulang dengan token baru tanpa refresh lagi', async () => {
    applySessionResponse(sessionBody('lama'))
    routes['/api/auth/refresh'] = () => json(200, sessionBody('valid'))
    routes['/api/wallet/balance'] = (req) => {
      // Respons 401 untuk token lama tiba SETELAH sesi sudah diperbarui.
      if (bearer(req) === 'Bearer lama') applySessionResponse(sessionBody('valid'))
      return protectedRoute({ data: {} })(req)
    }

    await apiGet('/api/wallet/balance')

    expect(callsTo('/api/auth/refresh')).toHaveLength(0)
    expect(callsTo('/api/wallet/balance').map(bearer)).toEqual(['Bearer lama', 'Bearer valid'])
  })

  it('refresh 401 (sesi mati) → sesi dihapus dan error diteruskan', async () => {
    applySessionResponse(sessionBody('lama'))
    routes['/api/auth/refresh'] = () => apiErr(401, ErrorCode.TokenReused)
    routes['/api/wallet/balance'] = protectedRoute({ data: {} })

    await expect(apiGet('/api/wallet/balance')).rejects.toMatchObject({
      code: ErrorCode.TokenReused,
    })
    expect(getSession()).toBeNull()
  })

  it('refresh gagal sementara (503) → sesi dipertahankan, error bisa diulang', async () => {
    applySessionResponse(sessionBody('lama'))
    routes['/api/auth/refresh'] = () => apiErr(503, ErrorCode.Unavailable, { 'Retry-After': '1' })
    routes['/api/wallet/balance'] = protectedRoute({ data: {} })

    const err = await apiGet('/api/wallet/balance').catch((e: unknown) => e)

    expect(err).toMatchObject({ status: 503, retryable: true })
    expect(getSession()?.accessToken).toBe('lama')
  })

  it('401 UNAUTHORIZED (token palsu) → tanpa refresh, sesi dihapus', async () => {
    applySessionResponse(sessionBody('palsu'))
    routes['/api/auth/refresh'] = () => json(200, sessionBody('valid'))
    routes['/api/wallet/balance'] = () => apiErr(401, ErrorCode.Unauthorized)

    await expect(apiGet('/api/wallet/balance')).rejects.toMatchObject({
      code: ErrorCode.Unauthorized,
    })
    expect(callsTo('/api/auth/refresh')).toHaveLength(0)
    expect(getSession()).toBeNull()
  })

  it('tetap 401 setelah refresh → berhenti (tanpa loop), sesi dihapus', async () => {
    applySessionResponse(sessionBody('lama'))
    routes['/api/auth/refresh'] = () => json(200, sessionBody('juga-ditolak'))
    routes['/api/wallet/balance'] = () => apiErr(401, ErrorCode.AccessTokenExpired)

    await expect(apiGet('/api/wallet/balance')).rejects.toMatchObject({ status: 401 })
    expect(callsTo('/api/auth/refresh')).toHaveLength(1)
    expect(callsTo('/api/wallet/balance')).toHaveLength(2)
    expect(getSession()).toBeNull()
  })

  it('token hampir kedaluwarsa → refresh proaktif sebelum request', async () => {
    applySessionResponse(sessionBody('lama', 10_000))
    routes['/api/auth/refresh'] = () => json(200, sessionBody('valid'))
    routes['/api/wallet/balance'] = protectedRoute({ data: {} })

    await apiGet('/api/wallet/balance')

    expect(callsTo('/api/wallet/balance').map(bearer)).toEqual(['Bearer valid'])
  })

  it('refresh proaktif gagal sementara → token lama yang belum expired tetap dipakai', async () => {
    applySessionResponse(sessionBody('lama', 10_000))
    routes['/api/auth/refresh'] = () => {
      throw new TypeError('fetch failed')
    }

    await expect(getFreshAccessToken()).resolves.toBe('lama')
    expect(getSession()?.accessToken).toBe('lama')
  })
})
