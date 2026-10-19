// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MerchantPayment, MerchantProfile } from '@/features/merchant/types'
import { ErrorCode } from '@/lib/api-error'
import { apiErr, json, sessionBody, setupFakeApi } from '@/test/fake-api'
import { renderApp } from '@/test/render-app'

const api = setupFakeApi()
let profile: MerchantProfile

function payment(
  over: Partial<MerchantPayment> & Pick<MerchantPayment, 'payment_id'>,
): MerchantPayment {
  return {
    amount: '25000.50',
    currency: 'IDR',
    description: 'Kopi',
    status: 'pending',
    created_at: '2026-10-20T03:00:00Z',
    expires_at: '2026-10-21T03:00:00Z',
    paid_at: null,
    checkout_url: `https://paysim.test/pay/${over.payment_id}`,
    webhook: null,
    ...over,
  }
}

const plain = (el: HTMLElement) => el.textContent.replace(/\u00a0/g, ' ')

beforeEach(() => {
  profile = {
    merchant_id: 'm1',
    business_name: 'Toko Kopi',
    callback_url: 'https://toko.test/hook',
    balance: '125000.75',
    currency: 'IDR',
    webhook_secret_configured: true,
    updated_at: '2026-10-20T03:00:00Z',
  }
  api.routes['/api/auth/refresh'] = () => json(200, sessionBody('tok', { role: 'merchant' }))
  api.routes['/api/merchant/profile'] = () => json(200, { data: profile })
  api.routes['/api/merchant/payments'] = () => json(200, { data: [], meta: { next_cursor: null } })
})

describe('profil merchant', () => {
  it('saldo, callback URL, status secret', async () => {
    renderApp('/merchant')
    expect(plain(await screen.findByText(/Rp\s125\.000,75/))).toBe('Rp 125.000,75')
    expect(screen.getByText('https://toko.test/hook')).toBeInTheDocument()
    expect(screen.getByText('Terpasang')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Rotate secret/ })).toBeInTheDocument()
  })

  it('tanpa secret → peringatan; buat secret: konfirmasi → tampil sekali → disembunyikan', async () => {
    profile.webhook_secret_configured = false
    api.routes['/api/merchant/webhook-secret/rotate'] = () => {
      profile.webhook_secret_configured = true
      return json(200, { data: { webhook_secret: 'whsec_baru' } })
    }
    renderApp('/merchant')
    expect(await screen.findByText('Webhook tidak dikirim')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Buat secret/ }))
    expect(screen.getByText(/langsung tidak berlaku/)).toBeInTheDocument()
    expect(api.callsTo('/api/merchant/webhook-secret/rotate')).toHaveLength(0) // belum dikirim

    await userEvent.click(screen.getByRole('button', { name: 'Ya, buat secret baru' }))
    expect(await screen.findByLabelText('Webhook secret')).toHaveTextContent('whsec_baru')
    await waitFor(() => {
      expect(screen.getByText('Terpasang')).toBeInTheDocument() // profil diambil ulang
    })
    await userEvent.click(screen.getByRole('button', { name: 'Sudah saya simpan' }))
    expect(screen.queryByText('whsec_baru')).not.toBeInTheDocument()
    expect(api.callsTo('/api/merchant/webhook-secret/rotate')).toHaveLength(1)
  })

  it('batal → tanpa request', async () => {
    renderApp('/merchant')
    await userEvent.click(await screen.findByRole('button', { name: /Rotate secret/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Batal' }))
    expect(screen.getByRole('button', { name: /Rotate secret/ })).toBeInTheDocument()
    expect(api.callsTo('/api/merchant/webhook-secret/rotate')).toHaveLength(0)
  })

  it('rotate 429 → hitung mundur, tombol ditahan', async () => {
    api.routes['/api/merchant/webhook-secret/rotate'] = () =>
      apiErr(429, ErrorCode.RateLimited, { 'Retry-After': '120' })
    renderApp('/merchant')
    await userEvent.click(await screen.findByRole('button', { name: /Rotate secret/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Ya, buat secret baru' }))
    expect(await screen.findByText(/Coba lagi dalam 120 detik/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ya, buat secret baru' })).toBeDisabled()
  })
})

describe('daftar invoice', () => {
  it('status, badge webhook, tautan bayar hanya untuk pending, muat lebih banyak', async () => {
    const first = [
      payment({ payment_id: 'p1' }),
      payment({
        payment_id: 'p2',
        status: 'paid',
        paid_at: '2026-10-20T04:00:00Z',
        webhook: { event_type: 'payment.succeeded', status: 'retrying', attempt_count: 2 },
      }),
    ]
    const second = [
      payment({
        payment_id: 'p3',
        status: 'refunded',
        description: null,
        webhook: { event_type: 'refund.succeeded', status: 'failed', attempt_count: 5 },
      }),
    ]
    api.routes['/api/merchant/payments'] = (req) =>
      new URL(req.url).searchParams.get('cursor') === 'c1'
        ? json(200, { data: second, meta: { next_cursor: null } })
        : json(200, { data: first, meta: { next_cursor: 'c1' } })
    renderApp('/merchant')

    const list = await screen.findByRole('list', { name: 'Daftar invoice' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]!).getByText('Menunggu')).toBeInTheDocument()
    expect(
      within(items[0]!).getByRole('button', { name: 'Salin tautan bayar' }),
    ).toBeInTheDocument()
    expect(within(items[1]!).getByText('Dibayar')).toBeInTheDocument()
    expect(within(items[1]!).getByText('payment.succeeded · dicoba ulang (2×)')).toBeInTheDocument()
    expect(
      within(items[1]!).queryByRole('button', { name: 'Salin tautan bayar' }),
    ).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Muat lebih banyak' }))
    await waitFor(() => {
      expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    })
    const third = within(list).getAllByRole('listitem')[2]!
    expect(within(third).getByText('Di-refund')).toBeInTheDocument()
    expect(within(third).getByText('refund.succeeded · gagal (5×)')).toBeInTheDocument()
    expect(within(third).getByText(/Tanpa deskripsi/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Muat lebih banyak' })).not.toBeInTheDocument()
  })

  it('kosong → ajakan membuat invoice', async () => {
    renderApp('/merchant')
    expect(await screen.findByText('Belum ada invoice')).toBeInTheDocument()
  })

  it('gagal dimuat → pesan + coba lagi', async () => {
    // 500 tidak diulang otomatis (503 diulang query client — error sementara).
    api.routes['/api/merchant/payments'] = () => apiErr(500, ErrorCode.Internal)
    renderApp('/merchant')
    expect(await screen.findByText('Daftar invoice gagal dimuat')).toBeInTheDocument()
  })
})

describe('buat payment request', () => {
  const created = {
    payment_id: 'p-new',
    merchant_id: 'm1',
    amount: '25000.50',
    currency: 'IDR',
    description: 'Order #42',
    callback_url: 'https://toko.test/hook',
    status: 'pending',
    expires_at: '2026-10-21T03:00:00Z',
    created_at: '2026-10-20T03:00:00Z',
    checkout_url: 'https://paysim.test/pay/p-new',
  }
  const keys = () =>
    api
      .callsTo('/api/merchant/payments')
      .filter((r) => r.method === 'POST')
      .map((r) => r.headers.get('Idempotency-Key'))
  const posts = () => api.callsTo('/api/merchant/payments').filter((r) => r.method === 'POST')

  beforeEach(() => {
    vi.spyOn(toast, 'success')
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function fillAndSubmit(amount = '25.000,50') {
    const input = await screen.findByLabelText('Nominal (Rp)')
    await userEvent.clear(input)
    await userEvent.type(input, amount)
    await userEvent.type(screen.getByLabelText('Deskripsi (opsional)'), 'Order #42')
    await userEvent.click(screen.getByRole('radio', { name: '1 jam' }))
    await userEvent.click(screen.getByRole('button', { name: 'Buat invoice' }))
  }

  it('kirim body ternormalisasi + Idempotency-Key → tautan bayar tampil, daftar diambil ulang', async () => {
    const getPayments = api.routes['/api/merchant/payments']!
    api.routes['/api/merchant/payments'] = (req) =>
      req.method === 'POST' ? json(201, { data: created }) : getPayments(req)
    renderApp('/merchant')
    await screen.findByText('Belum ada invoice')
    const listCalls = () =>
      api.callsTo('/api/merchant/payments').filter((r) => r.method === 'GET').length
    const before = listCalls()

    await fillAndSubmit()

    expect(await screen.findByLabelText('Tautan bayar')).toHaveTextContent(
      'https://paysim.test/pay/p-new',
    )
    expect(await posts()[0]!.clone().json()).toEqual({
      amount: '25000.50',
      description: 'Order #42',
      expires_in: 3600,
    })
    expect(keys()[0]).toMatch(/^[0-9a-f-]{36}$/)
    expect(toast.success).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Nominal (Rp)')).toHaveValue('') // form dikosongkan untuk invoice berikutnya
    await waitFor(() => {
      expect(listCalls()).toBeGreaterThan(before)
    })
  })

  it('error validasi server → di field; 503 → key sama saat dikirim ulang', async () => {
    const getPayments = api.routes['/api/merchant/payments']!
    const outcomes = [
      () =>
        json(400, { error: { code: ErrorCode.Validation, message: 'callback_url: wajib https' } }),
      () => apiErr(503, ErrorCode.Unavailable),
      () => json(201, { data: created }),
    ]
    api.routes['/api/merchant/payments'] = (req) =>
      req.method === 'POST' ? outcomes.shift()!() : getPayments(req)
    renderApp('/merchant')
    await fillAndSubmit()
    expect(await screen.findByText('Wajib https')).toBeInTheDocument()
    // Error server menempel di field yang tepat, bukan alert umum.
    expect(screen.getByLabelText('Callback URL khusus (opsional)')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Buat invoice' })) // 503
    expect(await screen.findByText(/Server sedang sibuk/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Buat invoice' }))
    await screen.findByLabelText('Tautan bayar')
    const [a, b, c] = keys()
    expect(b).not.toBe(a) // 400 = hasil final → key baru
    expect(c).toBe(b) // 503 = belum pasti → key sama
  })

  it('field opsional kosong tidak dikirim (callback default merchant, tanpa deskripsi)', async () => {
    const getPayments = api.routes['/api/merchant/payments']!
    api.routes['/api/merchant/payments'] = (req) =>
      req.method === 'POST' ? json(201, { data: created }) : getPayments(req)
    renderApp('/merchant')
    await userEvent.type(await screen.findByLabelText('Nominal (Rp)'), '1000')
    await userEvent.click(screen.getByRole('button', { name: 'Buat invoice' }))
    await screen.findByLabelText('Tautan bayar')
    expect(await posts()[0]!.clone().json()).toEqual({ amount: '1000.00', expires_in: 86400 })
  })

  it('Zod menolak sebelum request', async () => {
    renderApp('/merchant')
    await fillAndSubmit('0')
    expect(await screen.findByText(/lebih dari 0/)).toBeInTheDocument()
    expect(posts()).toHaveLength(0)
  })
})
