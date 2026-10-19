// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
// RouterProvider dari 'react-router' (bukan 'react-router/dom'): di Vitest keduanya ter-resolve ke salinan
// modul berbeda sehingga konteks router tidak terbaca.
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { bindSessionToCache } from '@/features/auth/session-cache'
import { ErrorCode } from '@/lib/api-error'
import { applySessionResponse, clearSession, getSession } from '@/lib/auth'
import type { Role } from '@/lib/auth'
import { createQueryClient } from '@/lib/query-client'
import { routes } from '@/routes'
import type { LoginRedirectState } from '@/routes/guards'
import { apiErr, json, sessionBody, setupFakeApi } from '@/test/fake-api'

const api = setupFakeApi()

function renderApp(path: string, state?: unknown) {
  const queryClient = createQueryClient()
  const unbind = bindSessionToCache(queryClient)
  const router = createMemoryRouter(routes, { initialEntries: [{ pathname: path, state }] })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  )
  return { router, queryClient, unbind }
}

/** Cookie refresh di browser masih sah untuk role ini (simulasi reload halaman). */
function cookieSessionFor(role: Role) {
  api.routes['/api/auth/refresh'] = () => json(200, sessionBody(`tok-${role}`, { role }))
}

function noCookieSession() {
  api.routes['/api/auth/refresh'] = () => apiErr(401, ErrorCode.TokenInvalid)
}

describe('pemulihan sesi saat aplikasi dimuat', () => {
  it('tanpa sesi: halaman role → login, halaman asal disimpan', async () => {
    noCookieSession()
    const { router } = renderApp('/user')

    expect(await screen.findByRole('heading', { name: 'Masuk ke PaySim' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    const state = router.state.location.state as LoginRedirectState
    expect(state.from?.pathname).toBe('/user')
  })

  it('cookie masih sah: `/` → dashboard sesuai role, satu kali refresh', async () => {
    cookieSessionFor('merchant')
    const { router } = renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Dashboard Merchant' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/merchant')
    expect(screen.getByText('merchant@paysim.test')).toBeInTheDocument()
    expect(api.callsTo('/api/auth/refresh')).toHaveLength(1)
  })

  it('server tidak terjangkau: tawarkan coba lagi, bukan mengusir ke login', async () => {
    api.routes['/api/auth/refresh'] = () => apiErr(503, ErrorCode.Unavailable)
    const { router } = renderApp('/user')

    const retry = await screen.findByRole('button', { name: 'Coba lagi' })
    expect(router.state.location.pathname).toBe('/user')

    cookieSessionFor('user')
    await userEvent.click(retry)
    expect(await screen.findByRole('heading', { name: 'Dashboard Pengguna' })).toBeInTheDocument()
  })
})

describe('RBAC', () => {
  it('role lain → Akses ditolak dengan tautan ke dashboard sendiri', async () => {
    cookieSessionFor('user')
    renderApp('/admin')

    expect(await screen.findByRole('heading', { name: 'Akses ditolak' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Kembali ke dashboard' })).toHaveAttribute(
      'href',
      '/user',
    )
  })

  it.each([
    ['user', 'Dashboard Pengguna'],
    ['merchant', 'Dashboard Merchant'],
    ['admin', 'Dashboard Admin'],
  ] as const)('%s hanya melihat area sendiri', async (role, heading) => {
    cookieSessionFor(role)
    renderApp(`/${role}`)

    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
  })

  it('route tidak dikenal → 404', async () => {
    noCookieSession()
    renderApp('/tidak-ada')

    expect(
      await screen.findByRole('heading', { name: 'Halaman tidak ditemukan' }),
    ).toBeInTheDocument()
  })
})

describe('halaman tamu', () => {
  it('sudah login membuka /login → dashboard role', async () => {
    cookieSessionFor('admin')
    const { router } = renderApp('/login')

    expect(await screen.findByRole('heading', { name: 'Dashboard Admin' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/admin')
  })

  it('login berhasil → kembali ke halaman asal milik role yang sama', async () => {
    noCookieSession()
    const from = { pathname: '/user', search: '?tab=riwayat', hash: '' }
    const { router } = renderApp('/login', { from } satisfies LoginRedirectState)
    await screen.findByRole('heading', { name: 'Masuk ke PaySim' })

    act(() => {
      applySessionResponse(sessionBody('tok', { role: 'user' }))
    })

    expect(await screen.findByRole('heading', { name: 'Dashboard Pengguna' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?tab=riwayat')
  })

  it('halaman asal milik role lain → dashboard sendiri, bukan Akses ditolak', async () => {
    noCookieSession()
    const from = { pathname: '/user', search: '', hash: '' }
    const { router } = renderApp('/login', { from } satisfies LoginRedirectState)
    await screen.findByRole('heading', { name: 'Masuk ke PaySim' })

    act(() => {
      applySessionResponse(sessionBody('tok', { role: 'merchant' }))
    })

    expect(await screen.findByRole('heading', { name: 'Dashboard Merchant' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/merchant')
  })
})

describe('sesi berakhir & logout', () => {
  it('sesi mati di tengah pemakaian → login dengan halaman asal', async () => {
    cookieSessionFor('user')
    const { router } = renderApp('/user')
    await screen.findByRole('heading', { name: 'Dashboard Pengguna' })

    act(() => {
      clearSession()
    })

    expect(await screen.findByRole('heading', { name: 'Masuk ke PaySim' })).toBeInTheDocument()
    expect((router.state.location.state as LoginRedirectState).from?.pathname).toBe('/user')
  })

  it('logout → POST /api/auth/logout, sesi & cache dibuang, ke login tanpa halaman asal', async () => {
    cookieSessionFor('user')
    api.routes['/api/auth/logout'] = () => new Response(null, { status: 204 })
    const { router, queryClient } = renderApp('/user')
    await screen.findByRole('heading', { name: 'Dashboard Pengguna' })
    queryClient.setQueryData(['wallet', 'balance'], { balance: '1.00' })

    await userEvent.click(screen.getByRole('button', { name: 'Keluar' }))

    expect(await screen.findByRole('heading', { name: 'Masuk ke PaySim' })).toBeInTheDocument()
    expect(api.callsTo('/api/auth/logout')).toHaveLength(1)
    expect(getSession()).toBeNull()
    expect(queryClient.getQueryData(['wallet', 'balance'])).toBeUndefined()
    expect(router.state.location.state).toBeNull()
  })

  it('logout gagal di server → tetap login, pesan error', async () => {
    cookieSessionFor('user')
    api.routes['/api/auth/logout'] = () => apiErr(503, ErrorCode.Unavailable)
    renderApp('/user')
    await screen.findByRole('heading', { name: 'Dashboard Pengguna' })

    await userEvent.click(screen.getByRole('button', { name: 'Keluar' }))

    expect(await screen.findByText('Gagal keluar, coba lagi.')).toBeInTheDocument()
    expect(getSession()).not.toBeNull()
    expect(screen.getByRole('heading', { name: 'Dashboard Pengguna' })).toBeInTheDocument()
  })
})
