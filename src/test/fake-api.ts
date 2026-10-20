import { afterEach, beforeEach, vi } from 'vitest'

import { clearSession } from '@/lib/auth'
import type { Role, SessionResponse } from '@/lib/auth'

// Fake backend untuk test: `fetch` diganti handler per path, setiap panggilan dicatat.

export type Handler = (req: Request) => Response | Promise<Response>

export interface FakeApi {
  routes: Record<string, Handler>
  calls: Request[]
  callsTo: (path: string) => Request[]
}

export function json(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

export function apiErr(
  status: number,
  code: string,
  headers: Record<string, string> = {},
): Response {
  return json(status, { error: { code, message: code } }, headers)
}

export function sessionBody(
  token: string,
  { expiresInMs = 15 * 60_000, role = 'user' }: { expiresInMs?: number; role?: Role } = {},
): SessionResponse {
  return {
    access_token: token,
    token_type: 'Bearer',
    expires_in: Math.round(expiresInMs / 1000),
    expires_at: new Date(Date.now() + expiresInMs).toISOString(),
    user: {
      id: `id-${role}`,
      email: `${role}@paysim.test`,
      role,
      created_at: '2026-10-19T00:00:00Z',
    },
  }
}

/** Data dashboard merchant (profil & daftar invoice) untuk test yang tidak menguji isinya. */
export function stubMerchantDashboard(api: FakeApi) {
  api.routes['/api/merchant/profile'] = () =>
    json(200, {
      data: {
        merchant_id: 'm1',
        business_name: 'Toko',
        callback_url: 'https://toko.test/hook',
        balance: '0.00',
        currency: 'IDR',
        webhook_secret_configured: true,
        updated_at: '2026-10-20T00:00:00Z',
      },
    })
  api.routes['/api/merchant/payments'] = () => json(200, { data: [], meta: { next_cursor: null } })
  api.routes['/api/merchant/refunds'] = () => json(200, { data: [], meta: { next_cursor: null } })
}

export const bearer = (req: Request) => req.headers.get('Authorization')

/** Pasang fake backend untuk setiap test di file ini; sesi lokal dikosongkan di awal tiap test. */
export function setupFakeApi(): FakeApi {
  const api: FakeApi = {
    routes: {},
    calls: [],
    callsTo: (path) => api.calls.filter((r) => new URL(r.url).pathname === path),
  }

  beforeEach(() => {
    api.routes = {}
    api.calls = []
    clearSession()
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      const req = new Request(new URL(input, 'http://paysim.test'), init)
      api.calls.push(req)
      const handler = api.routes[new URL(req.url).pathname]
      if (!handler) throw new Error(`route tidak terdaftar: ${req.url}`)
      return handler(req)
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  return api
}
