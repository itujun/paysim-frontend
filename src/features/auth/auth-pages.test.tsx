// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { ErrorCode } from '@/lib/api-error'
import type { LoginRedirectState } from '@/routes/guards'
import { apiErr, json, sessionBody, setupFakeApi, stubMerchantDashboard } from '@/test/fake-api'
import { renderApp } from '@/test/render-app'

const api = setupFakeApi()

beforeEach(() => {
  // Belum ada sesi di cookie: halaman tamu langsung tampil.
  api.routes['/api/auth/refresh'] = () => apiErr(401, ErrorCode.TokenInvalid)
  stubMerchantDashboard(api)
})

const user = () => userEvent.setup()

async function fill(label: RegExp | string, value: string) {
  await user().type(await screen.findByLabelText(label), value)
}

describe('login', () => {
  it('sukses → sesi tersimpan dan diarahkan ke dashboard role', async () => {
    api.routes['/api/auth/login'] = () => json(200, sessionBody('tok', { role: 'merchant' }))
    const { router } = renderApp('/login')

    await fill(/^email$/i, '  Merchant@PaySim.test ')
    await fill(/^password$/i, 'apa-saja')
    await user().click(screen.getByRole('button', { name: 'Masuk' }))

    expect(await screen.findByRole('heading', { name: 'Dashboard Merchant' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/merchant')
    expect(await api.callsTo('/api/auth/login')[0]!.json()).toEqual({
      email: 'merchant@paysim.test',
      password: 'apa-saja',
    })
  })

  it('input kosong → error Zod, tanpa request', async () => {
    renderApp('/login')
    await screen.findByRole('heading', { name: 'Masuk ke PaySim' })

    await user().click(screen.getByRole('button', { name: 'Masuk' }))

    expect(await screen.findByText('Email wajib diisi')).toBeInTheDocument()
    expect(screen.getByText('Password wajib diisi')).toBeInTheDocument()
    expect(api.callsTo('/api/auth/login')).toHaveLength(0)
  })

  it('401 → pesan generik, password dikosongkan', async () => {
    api.routes['/api/auth/login'] = () => apiErr(401, ErrorCode.InvalidCredentials)
    renderApp('/login')

    await fill(/^email$/i, 'a@paysim.test')
    await fill(/^password$/i, 'salah123')
    await user().click(screen.getByRole('button', { name: 'Masuk' }))

    expect(await screen.findByText('Email atau password salah.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^password$/i)).toHaveValue('')
  })

  it('429 → hitung mundur dari Retry-After, tombol ditahan', async () => {
    api.routes['/api/auth/login'] = () =>
      apiErr(429, ErrorCode.RateLimited, { 'Retry-After': '90' })
    renderApp('/login')

    await fill(/^email$/i, 'a@paysim.test')
    await fill(/^password$/i, 'salah123')
    await user().click(screen.getByRole('button', { name: 'Masuk' }))

    expect(await screen.findByText('Terlalu banyak percobaan')).toBeInTheDocument()
    expect(screen.getByText('Coba lagi dalam 90 detik.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Masuk' })).toBeDisabled()
  })

  it('email dari state (setelah register) terisi otomatis', async () => {
    renderApp('/login', { email: 'baru@paysim.test' } satisfies LoginRedirectState)

    expect(await screen.findByLabelText(/^email$/i)).toHaveValue('baru@paysim.test')
  })

  it('toggle tampilkan password', async () => {
    renderApp('/login')
    const input = await screen.findByLabelText(/^password$/i)

    expect(input).toHaveAttribute('type', 'password')
    await user().click(screen.getByRole('button', { name: 'Tampilkan password' }))
    expect(input).toHaveAttribute('type', 'text')
  })
})

describe('register pengguna', () => {
  async function submitUser(email = 'baru@paysim.test') {
    await fill(/^email$/i, email)
    await fill(/^password$/i, 'rahasia123')
    await fill(/konfirmasi password/i, 'rahasia123')
    await user().click(screen.getByRole('button', { name: 'Daftar' }))
  }

  it('sukses → login otomatis → dashboard pengguna', async () => {
    api.routes['/api/auth/register'] = () => json(201, sessionBody('x').user)
    api.routes['/api/auth/login'] = () => json(200, sessionBody('tok', { role: 'user' }))
    renderApp('/register')

    await screen.findByRole('heading', { name: 'Daftar akun PaySim' })
    await submitUser()

    expect(await screen.findByRole('heading', { name: 'Dashboard Pengguna' })).toBeInTheDocument()
    expect(await api.callsTo('/api/auth/register')[0]!.json()).toEqual({
      email: 'baru@paysim.test',
      password: 'rahasia123',
    })
  })

  it('409 → error di field email', async () => {
    api.routes['/api/auth/register'] = () => apiErr(409, ErrorCode.EmailAlreadyExists)
    renderApp('/register')

    await screen.findByRole('heading', { name: 'Daftar akun PaySim' })
    await submitUser()

    expect(await screen.findByText('Email sudah terdaftar.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^email$/i)).toHaveAttribute('aria-invalid', 'true')
    expect(api.callsTo('/api/auth/login')).toHaveLength(0)
  })

  it('login otomatis gagal (429) → ke /login dengan email terisi', async () => {
    api.routes['/api/auth/register'] = () => json(201, sessionBody('x').user)
    api.routes['/api/auth/login'] = () => apiErr(429, ErrorCode.RateLimited, { 'Retry-After': '6' })
    const { router } = renderApp('/register')

    await screen.findByRole('heading', { name: 'Daftar akun PaySim' })
    await submitUser()

    expect(await screen.findByRole('heading', { name: 'Masuk ke PaySim' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(screen.getByLabelText(/^email$/i)).toHaveValue('baru@paysim.test')
  })
})

describe('register merchant', () => {
  const registration = {
    user: { ...sessionBody('x', { role: 'merchant' }).user },
    merchant: {
      id: 'm1',
      business_name: 'Toko Budi',
      callback_url: 'https://toko.id/hook',
      balance: '0.00',
    },
    api_key: 'psk_sb_rahasia-sekali',
    webhook_secret: 'whsec_rahasia-webhook',
  }

  async function submitMerchant() {
    await user().click(await screen.findByRole('tab', { name: 'Merchant' }))
    await fill(/nama bisnis/i, 'Toko Budi')
    await fill(/callback url/i, 'https://toko.id/hook')
    await fill(/^email$/i, 'merchant@paysim.test')
    await fill(/^password$/i, 'rahasia123')
    await fill(/konfirmasi password/i, 'rahasia123')
    await user().click(screen.getByRole('button', { name: 'Daftar sebagai merchant' }))
  }

  it('API key tampil sekali; lanjut hanya setelah konfirmasi → login → dashboard merchant', async () => {
    api.routes['/api/auth/register/merchant'] = () => json(201, registration)
    api.routes['/api/auth/login'] = () => json(200, sessionBody('tok', { role: 'merchant' }))
    const { router } = renderApp('/register')

    await submitMerchant()

    expect(await screen.findByLabelText('API key')).toHaveTextContent('psk_sb_rahasia-sekali')
    expect(screen.getByLabelText('Webhook secret')).toHaveTextContent('whsec_rahasia-webhook')
    expect(router.state.location.search).toBe('?as=merchant')
    expect(api.callsTo('/api/auth/login')).toHaveLength(0)
    const next = screen.getByRole('button', { name: 'Lanjut ke dashboard' })
    expect(next).toBeDisabled()

    await user().click(screen.getByRole('checkbox'))
    await user().click(next)

    expect(await screen.findByRole('heading', { name: 'Dashboard Merchant' })).toBeInTheDocument()
    expect(await api.callsTo('/api/auth/register/merchant')[0]!.json()).toEqual({
      email: 'merchant@paysim.test',
      password: 'rahasia123',
      business_name: 'Toko Budi',
      callback_url: 'https://toko.id/hook',
    })
  })

  it('VALIDATION_ERROR backend dipetakan ke field (callback_url → Callback URL)', async () => {
    api.routes['/api/auth/register/merchant'] = () =>
      json(400, { error: { code: ErrorCode.Validation, message: 'callback_url: wajib https' } })
    renderApp('/register')

    await submitMerchant()

    const field = (await screen.findByText('Wajib https')).closest('[data-slot="field"]')
    expect(field).not.toBeNull()
    expect(within(field as HTMLElement).getByLabelText(/callback url/i)).toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })

  it('tab merchant bisa dibuka langsung lewat ?as=merchant', async () => {
    renderApp('/register?as=merchant')

    expect(await screen.findByLabelText(/nama bisnis/i)).toBeInTheDocument()
  })
})
