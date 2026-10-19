// @vitest-environment jsdom
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CheckoutResult, CheckoutView } from '@/features/payment/types'
import { ErrorCode } from '@/lib/api-error'
import { applySessionResponse } from '@/lib/auth'
import type { LoginRedirectState } from '@/routes/guards'
import { apiErr, json, sessionBody, setupFakeApi } from '@/test/fake-api'
import { renderApp } from '@/test/render-app'

const api = setupFakeApi()
const ID = '01a155e9-57f1-7960-8955-cc9bf1d7da63'
const GET = `/api/payments/${ID}`
const PAY = `/api/payments/${ID}/pay`

let balance = '100000.00'
let view: CheckoutView

function checkoutView(over: Partial<CheckoutView> = {}): CheckoutView {
  return {
    payment_id: ID,
    merchant_name: 'Toko Kopi',
    amount: '25000.50',
    currency: 'IDR',
    description: 'Order #42',
    status: 'pending',
    expires_at: '2026-10-21T10:00:00Z',
    paid_at: null,
    paid_by_me: false,
    ...over,
  }
}

const result: CheckoutResult = {
  payment_id: ID,
  status: 'paid',
  amount: '25000.50',
  currency: 'IDR',
  paid_at: '2026-10-20T10:00:00Z',
  reference_id: '6f1c0f6e-2b55-5d3a-9d55-0d3b7c1f0001',
  wallet_id: '01a15321-5808-7802-8ed7-207e694fcc7b',
  balance_after: '74999.50',
}

const plain = (s: string | null) => (s ?? '').replace(/\u00a0/g, ' ')
const keys = () => api.callsTo(PAY).map((r) => r.headers.get('Idempotency-Key'))

beforeEach(() => {
  balance = '100000.00'
  view = checkoutView()
  vi.spyOn(toast, 'success')
  api.routes['/api/auth/refresh'] = () => json(200, sessionBody('tok', { role: 'user' }))
  api.routes['/api/wallet/balance'] = () =>
    json(200, {
      data: {
        wallet_id: result.wallet_id,
        balance,
        currency: 'IDR',
        updated_at: '2026-10-20T00:00:00Z',
      },
    })
  api.routes[GET] = () => json(200, { data: view })
})

afterEach(() => {
  vi.restoreAllMocks()
})

const payButton = () => screen.findByRole('button', { name: /^Bayar Rp/ })

describe('halaman bayar /pay/:id', () => {
  it('invoice pending: merchant, nominal, saldo → bayar → ringkasan, saldo diambil ulang', async () => {
    api.routes[PAY] = () => json(201, { data: result })
    renderApp(`/pay/${ID}`)
    expect(await screen.findByText('Toko Kopi')).toBeInTheDocument()
    expect(plain((await payButton()).textContent)).toBe('Bayar Rp 25.000,50')
    expect(screen.getByText('Order #42')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByText('Saldo kamu')).toBeInTheDocument()
    })
    const balanceCalls = () => api.callsTo('/api/wallet/balance').length
    const before = balanceCalls()

    await userEvent.click(await payButton())

    expect(await screen.findByText('Pembayaran berhasil')).toBeInTheDocument()
    expect(screen.getByText(result.reference_id)).toBeInTheDocument()
    expect(
      plain(screen.getByText('Saldo kamu sekarang').nextElementSibling?.textContent ?? null),
    ).toBe('Rp 74.999,50')
    expect(keys()[0]).toMatch(/^[0-9a-f-]{36}$/)
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringMatching(/^Pembayaran Rp\s25\.000,50 berhasil$/),
    )
    await waitFor(() => {
      expect(balanceCalls()).toBeGreaterThan(before)
    })
  })

  it('Idempotent-Replayed → ringkasan tanpa toast ganda', async () => {
    api.routes[PAY] = () => json(201, { data: result }, { 'Idempotent-Replayed': 'true' })
    renderApp(`/pay/${ID}`)
    await userEvent.click(await payButton())
    expect(await screen.findByText('Pembayaran berhasil')).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('saldo kurang (dibandingkan eksak per sen) → peringatan + tautan top-up, tombol nonaktif', async () => {
    balance = '25000.49'
    renderApp(`/pay/${ID}`)
    expect(await screen.findByText('Saldo tidak cukup')).toBeInTheDocument()
    // Nav juga punya tautan "Top-up" — yang diuji tautan di dalam peringatan.
    const alert = screen.getByText('Saldo tidak cukup').closest<HTMLElement>('[role="alert"]')!
    expect(within(alert).getByRole('link', { name: 'Top-up' })).toHaveAttribute(
      'href',
      '/user/topup',
    )
    expect(await payButton()).toBeDisabled()
  })

  it('saldo tepat sama dengan nominal → boleh bayar', async () => {
    balance = '25000.50'
    renderApp(`/pay/${ID}`)
    expect(await payButton()).toBeEnabled()
    expect(screen.queryByText('Saldo tidak cukup')).not.toBeInTheDocument()
  })

  it.each([
    ['paid', true, 'Sudah kamu bayar'],
    ['paid', false, 'Invoice sudah dibayar'],
    ['expired', false, 'Invoice kedaluwarsa'],
    ['refunded', false, 'Pembayaran sudah di-refund'],
  ] as const)(
    'status %s (paid_by_me=%s) → "%s", tanpa tombol bayar',
    async (status, mine, title) => {
      view = checkoutView({
        status,
        paid_by_me: mine,
        paid_at: status === 'paid' ? '2026-10-20T09:00:00Z' : null,
      })
      renderApp(`/pay/${ID}`)
      expect(await screen.findByText(title)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^Bayar/ })).not.toBeInTheDocument()
    },
  )

  it('404 → tidak ditemukan; id bukan UUID → tanpa request', async () => {
    api.routes[GET] = () => apiErr(404, ErrorCode.PaymentNotFound)
    renderApp(`/pay/${ID}`)
    expect(await screen.findByText('Invoice tidak ditemukan')).toBeInTheDocument()
  })

  it('id bukan UUID → tidak ditemukan tanpa request', async () => {
    renderApp('/pay/abc')
    expect(await screen.findByText('Invoice tidak ditemukan')).toBeInTheDocument()
    expect(
      api.calls.filter((r) => new URL(r.url).pathname.startsWith('/api/payments')),
    ).toHaveLength(0)
  })

  it('409 sudah dibayar orang lain → pesan + tampilan diambil ulang dari server', async () => {
    api.routes[PAY] = () => {
      view = checkoutView({ status: 'paid', paid_at: '2026-10-20T09:00:00Z' })
      return apiErr(409, ErrorCode.PaymentAlreadyPaid)
    }
    renderApp(`/pay/${ID}`)
    await userEvent.click(await payButton())
    expect(await screen.findByText('Invoice sudah dibayar')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Bayar/ })).not.toBeInTheDocument()
  })

  it('503 → pesan, bayar lagi memakai key sama; 422 final → key baru', async () => {
    const outcomes = [
      () => apiErr(503, ErrorCode.Unavailable),
      () => apiErr(422, ErrorCode.MerchantInactive),
      () => json(201, { data: result }),
    ]
    api.routes[PAY] = () => outcomes.shift()!()
    renderApp(`/pay/${ID}`)
    await userEvent.click(await payButton())
    expect(await screen.findByText(/Server sedang sibuk/)).toBeInTheDocument()
    await userEvent.click(await payButton())
    expect(
      await screen.findByText('Merchant sedang tidak dapat menerima pembayaran.'),
    ).toBeInTheDocument()
    await userEvent.click(await payButton())
    await screen.findByText('Pembayaran berhasil')
    const [a, b, c] = keys()
    expect(b).toBe(a)
    expect(c).not.toBe(b)
  })

  it('429 → hitung mundur, tombol ditahan', async () => {
    api.routes[PAY] = () => apiErr(429, ErrorCode.RateLimited, { 'Retry-After': '30' })
    renderApp(`/pay/${ID}`)
    await userEvent.click(await payButton())
    expect(await screen.findByText(/Coba lagi dalam 30 detik/)).toBeInTheDocument()
    expect(await payButton()).toBeDisabled()
  })

  it('merchant membuka tautan bayar → Akses ditolak', async () => {
    api.routes['/api/auth/refresh'] = () => json(200, sessionBody('tok', { role: 'merchant' }))
    renderApp(`/pay/${ID}`)
    expect(await screen.findByText('Akses ditolak')).toBeInTheDocument()
  })
})

describe('pembeli belum login', () => {
  beforeEach(() => {
    api.routes['/api/auth/refresh'] = () => apiErr(401, ErrorCode.TokenInvalid)
  })

  it('→ login dengan halaman asal; setelah login kembali ke halaman bayar', async () => {
    const { router } = renderApp(`/pay/${ID}`)
    await screen.findByRole('heading', { name: 'Masuk ke PaySim' })
    expect((router.state.location.state as LoginRedirectState).from?.pathname).toBe(`/pay/${ID}`)
    act(() => {
      applySessionResponse(sessionBody('tok', { role: 'user' }))
    })
    expect(await screen.findByText('Toko Kopi')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`/pay/${ID}`)
  })

  it('daftar akun baru dari halaman login → setelah daftar kembali ke halaman bayar', async () => {
    api.routes['/api/auth/register'] = () =>
      json(201, {
        id: 'u1',
        email: 'baru@mail.com',
        role: 'user',
        created_at: '2026-10-20T00:00:00Z',
      })
    api.routes['/api/auth/login'] = () => json(200, sessionBody('tok', { role: 'user' }))
    const { router } = renderApp(`/pay/${ID}`)
    await userEvent.click(await screen.findByRole('link', { name: 'Daftar' }))
    await screen.findByRole('heading', { name: 'Daftar akun PaySim' })
    await userEvent.click(screen.getByRole('tab', { name: 'Merchant' })) // berganti tab tidak menghapus asal
    await userEvent.click(screen.getByRole('tab', { name: 'Pengguna' }))
    await userEvent.type(screen.getByLabelText('Email'), 'baru@mail.com')
    await userEvent.type(screen.getByLabelText('Password'), 'rahasia123')
    await userEvent.type(screen.getByLabelText('Konfirmasi password'), 'rahasia123')
    await userEvent.click(screen.getByRole('button', { name: /Daftar/ }))
    expect(await screen.findByText('Toko Kopi')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`/pay/${ID}`)
  })
})
