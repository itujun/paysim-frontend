import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  apiGet,
  apiList,
  apiMutate,
  authPost,
  IN_PROGRESS_MAX_RETRIES,
  IN_PROGRESS_RETRY_DELAY_MS,
} from '@/lib/api-client'
import { ApiError, ErrorCode } from '@/lib/api-error'
import { applySessionResponse, getFreshAccessToken, getSession } from '@/lib/auth'
import type { SessionResponse } from '@/lib/auth'
import { apiErr, bearer, json, sessionBody, setupFakeApi } from '@/test/fake-api'
import type { Handler } from '@/test/fake-api'

const api = setupFakeApi()
const callsTo = (path: string) => api.callsTo(path)

/** Endpoint yang hanya menerima access token `valid`; token lain → ACCESS_TOKEN_EXPIRED. */
function protectedRoute(body: unknown): Handler {
  return (req) =>
    bearer(req) === 'Bearer valid' ? json(200, body) : apiErr(401, ErrorCode.AccessTokenExpired)
}

describe('unwrap & request', () => {
  it('apiGet mengirim Bearer dan mengembalikan isi data', async () => {
    applySessionResponse(sessionBody('valid'))
    api.routes['/api/wallet/balance'] = protectedRoute({ data: { balance: '150000.05' } })

    await expect(apiGet('/api/wallet/balance')).resolves.toEqual({ balance: '150000.05' })
    expect(bearer(api.calls[0]!)).toBe('Bearer valid')
  })

  it('apiList mempertahankan meta dan mengirim query berulang', async () => {
    applySessionResponse(sessionBody('valid'))
    api.routes['/api/wallet/transactions'] = protectedRoute({
      data: [{ id: 't1' }],
      meta: { next_cursor: 'abc' },
    })

    const res = await apiList('/api/wallet/transactions', {
      query: { limit: 20, type: ['topup', 'transfer_in'], cursor: undefined },
    })

    expect(res).toEqual({ data: [{ id: 't1' }], meta: { next_cursor: 'abc' } })
    expect(new URL(api.calls[0]!.url).search).toBe('?limit=20&type=topup&type=transfer_in')
  })

  it('error backend → ApiError dengan code dan Retry-After', async () => {
    api.routes['/api/auth/login'] = () => apiErr(429, ErrorCode.RateLimited, { 'Retry-After': '6' })

    const err = await authPost('/api/auth/login', {}).catch((e: unknown) => e)

    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 429, code: ErrorCode.RateLimited, retryAfter: 6 })
    expect((err as ApiError).retryable).toBe(true)
  })

  it('respons non-JSON (502 proxy) dan jaringan putus tetap jadi ApiError', async () => {
    applySessionResponse(sessionBody('valid'))
    api.routes['/api/a'] = () => new Response('Bad Gateway', { status: 502 })
    api.routes['/api/b'] = () => {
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
    api.routes['/api/x'] = protectedRoute({ balance: '1.00' })

    await expect(apiGet('/api/x')).rejects.toMatchObject({ code: ErrorCode.Internal })
  })

  it('authPost tidak meng-unwrap dan tidak mengirim access token', async () => {
    applySessionResponse(sessionBody('valid'))
    api.routes['/api/auth/login'] = () => json(200, sessionBody('baru'))

    const body = await authPost<SessionResponse>('/api/auth/login', { email: 'a@x.id' })

    expect(body.access_token).toBe('baru')
    expect(bearer(api.calls[0]!)).toBeNull()
  })
})

describe('apiMutate', () => {
  it('mengirim Idempotency-Key dan membaca Idempotent-Replayed', async () => {
    applySessionResponse(sessionBody('valid'))
    api.routes['/api/wallet/transfer'] = () =>
      json(201, { data: { reference_id: 'r1' } }, { 'Idempotent-Replayed': 'true' })

    const res = await apiMutate('/api/wallet/transfer', { amount: '1.00' }, 'key-1')

    expect(res).toEqual({ data: { reference_id: 'r1' }, replayed: true })
    expect(api.calls[0]!.headers.get('Idempotency-Key')).toBe('key-1')
    expect(await api.calls[0]!.json()).toEqual({ amount: '1.00' })
  })

  it('respons pertama (tanpa Idempotent-Replayed) → replayed false', async () => {
    applySessionResponse(sessionBody('valid'))
    api.routes['/api/wallet/transfer'] = () => json(201, { data: { reference_id: 'r1' } })

    const res = await apiMutate('/api/wallet/transfer', { amount: '1.00' }, 'key-1')

    expect(res.replayed).toBe(false)
  })

  it('setelah refresh, request diulang dengan body & key yang sama', async () => {
    applySessionResponse(sessionBody('lama'))
    api.routes['/api/auth/refresh'] = () => json(200, sessionBody('valid'))
    api.routes['/api/wallet/transfer'] = protectedRoute({ data: { ok: true } })

    await apiMutate('/api/wallet/transfer', { amount: '5.00' }, 'key-2')

    const sent = callsTo('/api/wallet/transfer')
    expect(sent).toHaveLength(2)
    for (const req of sent) {
      expect(req.headers.get('Idempotency-Key')).toBe('key-2')
      expect(await req.json()).toEqual({ amount: '5.00' })
    }
  })

  describe('409 IDEMPOTENCY_IN_PROGRESS', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('diulang setelah jeda dengan key & body sama sampai hasilnya tersedia', async () => {
      vi.useFakeTimers()
      applySessionResponse(sessionBody('valid'))
      let n = 0
      api.routes['/api/wallet/transfer'] = () =>
        ++n < 3
          ? apiErr(409, ErrorCode.IdempotencyInProgress)
          : json(201, { data: { ok: true } }, { 'Idempotent-Replayed': 'true' })

      const promise = apiMutate('/api/wallet/transfer', { amount: '5.00' }, 'key-3')
      await vi.advanceTimersByTimeAsync(IN_PROGRESS_RETRY_DELAY_MS - 1)
      expect(callsTo('/api/wallet/transfer')).toHaveLength(1) // belum diulang sebelum jeda
      await vi.advanceTimersByTimeAsync(IN_PROGRESS_RETRY_DELAY_MS * 2)

      await expect(promise).resolves.toEqual({ data: { ok: true }, replayed: true })
      const sent = callsTo('/api/wallet/transfer')
      expect(sent).toHaveLength(3)
      for (const req of sent) {
        expect(req.headers.get('Idempotency-Key')).toBe('key-3')
        expect(await req.json()).toEqual({ amount: '5.00' })
      }
    })

    it('berhenti setelah batas percobaan dan meneruskan 409', async () => {
      vi.useFakeTimers()
      applySessionResponse(sessionBody('valid'))
      api.routes['/api/wallet/transfer'] = () => apiErr(409, ErrorCode.IdempotencyInProgress)

      const promise = apiMutate('/api/wallet/transfer', {}, 'k').catch((e: unknown) => e)
      await vi.advanceTimersByTimeAsync(IN_PROGRESS_RETRY_DELAY_MS * (IN_PROGRESS_MAX_RETRIES + 1))

      expect(await promise).toMatchObject({ code: ErrorCode.IdempotencyInProgress })
      expect(callsTo('/api/wallet/transfer')).toHaveLength(IN_PROGRESS_MAX_RETRIES + 1)
    })

    it('error lain (422 bisnis, 503) tidak diulang otomatis', async () => {
      applySessionResponse(sessionBody('valid'))
      api.routes['/api/a'] = () => apiErr(422, ErrorCode.InsufficientBalance)
      api.routes['/api/b'] = () => apiErr(503, ErrorCode.Unavailable)

      await expect(apiMutate('/api/a', {}, 'k')).rejects.toMatchObject({ status: 422 })
      await expect(apiMutate('/api/b', {}, 'k')).rejects.toMatchObject({ status: 503 })
      expect(callsTo('/api/a')).toHaveLength(1)
      expect(callsTo('/api/b')).toHaveLength(1)
    })
  })
})

describe('refresh token', () => {
  it('single-flight: 10 request serentak dengan token kedaluwarsa → tepat 1 refresh', async () => {
    applySessionResponse(sessionBody('lama'))
    api.routes['/api/auth/refresh'] = async () => {
      await new Promise((r) => setTimeout(r, 20))
      return json(200, sessionBody('valid'))
    }
    api.routes['/api/wallet/balance'] = protectedRoute({ data: { balance: '1.00' } })

    const results = await Promise.all(
      Array.from({ length: 10 }, () => apiGet('/api/wallet/balance')),
    )

    expect(results).toHaveLength(10)
    expect(callsTo('/api/auth/refresh')).toHaveLength(1)
    expect(getSession()?.accessToken).toBe('valid')
  })

  it('token sudah diganti request lain → ulang dengan token baru tanpa refresh lagi', async () => {
    applySessionResponse(sessionBody('lama'))
    api.routes['/api/auth/refresh'] = () => json(200, sessionBody('valid'))
    api.routes['/api/wallet/balance'] = (req) => {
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
    api.routes['/api/auth/refresh'] = () => apiErr(401, ErrorCode.TokenReused)
    api.routes['/api/wallet/balance'] = protectedRoute({ data: {} })

    await expect(apiGet('/api/wallet/balance')).rejects.toMatchObject({
      code: ErrorCode.TokenReused,
    })
    expect(getSession()).toBeNull()
  })

  it('refresh gagal sementara (503) → sesi dipertahankan, error bisa diulang', async () => {
    applySessionResponse(sessionBody('lama'))
    api.routes['/api/auth/refresh'] = () =>
      apiErr(503, ErrorCode.Unavailable, { 'Retry-After': '1' })
    api.routes['/api/wallet/balance'] = protectedRoute({ data: {} })

    const err = await apiGet('/api/wallet/balance').catch((e: unknown) => e)

    expect(err).toMatchObject({ status: 503, retryable: true })
    expect(getSession()?.accessToken).toBe('lama')
  })

  it('401 UNAUTHORIZED (token palsu) → tanpa refresh, sesi dihapus', async () => {
    applySessionResponse(sessionBody('palsu'))
    api.routes['/api/auth/refresh'] = () => json(200, sessionBody('valid'))
    api.routes['/api/wallet/balance'] = () => apiErr(401, ErrorCode.Unauthorized)

    await expect(apiGet('/api/wallet/balance')).rejects.toMatchObject({
      code: ErrorCode.Unauthorized,
    })
    expect(callsTo('/api/auth/refresh')).toHaveLength(0)
    expect(getSession()).toBeNull()
  })

  it('tetap 401 setelah refresh → berhenti (tanpa loop), sesi dihapus', async () => {
    applySessionResponse(sessionBody('lama'))
    api.routes['/api/auth/refresh'] = () => json(200, sessionBody('juga-ditolak'))
    api.routes['/api/wallet/balance'] = () => apiErr(401, ErrorCode.AccessTokenExpired)

    await expect(apiGet('/api/wallet/balance')).rejects.toMatchObject({ status: 401 })
    expect(callsTo('/api/auth/refresh')).toHaveLength(1)
    expect(callsTo('/api/wallet/balance')).toHaveLength(2)
    expect(getSession()).toBeNull()
  })

  it('token hampir kedaluwarsa → refresh proaktif sebelum request', async () => {
    applySessionResponse(sessionBody('lama', { expiresInMs: 10_000 }))
    api.routes['/api/auth/refresh'] = () => json(200, sessionBody('valid'))
    api.routes['/api/wallet/balance'] = protectedRoute({ data: {} })

    await apiGet('/api/wallet/balance')

    expect(callsTo('/api/wallet/balance').map(bearer)).toEqual(['Bearer valid'])
  })

  it('refresh proaktif gagal sementara → token lama yang belum expired tetap dipakai', async () => {
    applySessionResponse(sessionBody('lama', { expiresInMs: 10_000 }))
    api.routes['/api/auth/refresh'] = () => {
      throw new TypeError('fetch failed')
    }

    await expect(getFreshAccessToken()).resolves.toBe('lama')
    expect(getSession()?.accessToken).toBe('lama')
  })
})
