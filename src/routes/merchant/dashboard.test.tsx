// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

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
