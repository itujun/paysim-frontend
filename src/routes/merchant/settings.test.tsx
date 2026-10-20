// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RefundListItem } from '@/features/merchant/types'
import { ErrorCode } from '@/lib/api-error'
import { apiErr, json, sessionBody, setupFakeApi, stubMerchantDashboard } from '@/test/fake-api'
import { renderApp } from '@/test/render-app'

const api = setupFakeApi()
const CALLBACK = '/api/merchant/callback-url'
const ROTATE_KEY = '/api/merchant/api-key/rotate'
const REFUNDS = '/api/merchant/refunds'

function refundItem(over: Partial<RefundListItem> = {}): RefundListItem {
  return {
    refund_id: crypto.randomUUID(),
    payment_id: crypto.randomUUID(),
    amount: '25000.50',
    currency: 'IDR',
    status: 'succeeded',
    failure_code: null,
    reason: null,
    reference_id: crypto.randomUUID(),
    processed_at: '2026-10-20T03:00:00Z',
    merchant_id: 'm1',
    merchant_name: 'Toko',
    payment_description: 'Kopi susu',
    ...over,
  }
}

beforeEach(() => {
  vi.spyOn(toast, 'success')
  api.routes['/api/auth/refresh'] = () => json(200, sessionBody('tok', { role: 'merchant' }))
  stubMerchantDashboard(api)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('callback URL', () => {
  it('ubah → PATCH ter-trim → toast + profil diambil ulang; URL tidak valid ditolak tanpa request', async () => {
    let sent: unknown
    api.routes[CALLBACK] = async (r) => {
      sent = await r.json()
      return json(200, { data: { callback_url: (sent as { callback_url: string }).callback_url } })
    }
    renderApp('/merchant')
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah callback URL' }))
    const input = screen.getByLabelText('Callback URL (webhook)')
    expect(input).toHaveValue('https://toko.test/hook')
    expect(screen.getByText(/Berlaku untuk invoice baru/)).toBeInTheDocument()

    await userEvent.clear(input)
    await userEvent.type(input, 'ftp://salah')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText(/Harus URL http\(s\) lengkap/)).toBeInTheDocument()
    expect(api.callsTo(CALLBACK)).toHaveLength(0)

    const profileCalls = api.callsTo('/api/merchant/profile').length
    await userEvent.clear(input)
    await userEvent.type(input, '  https://baru.test/hook ')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Callback URL diperbarui')
    })
    const req = api.callsTo(CALLBACK)[0]!
    expect(req.method).toBe('PATCH')
    expect(sent).toEqual({ callback_url: 'https://baru.test/hook' })
    await waitFor(() => {
      expect(api.callsTo('/api/merchant/profile').length).toBeGreaterThan(profileCalls)
    })
    expect(screen.queryByRole('button', { name: 'Simpan' })).not.toBeInTheDocument()
  })

  it('error validasi server → di field; Batal tanpa request', async () => {
    api.routes[CALLBACK] = () =>
      json(400, { error: { code: ErrorCode.Validation, message: 'callback_url: wajib https' } })
    renderApp('/merchant')
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah callback URL' }))
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Wajib https')).toBeInTheDocument()
    expect(screen.getByLabelText('Callback URL (webhook)')).toHaveAttribute('aria-invalid', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Batal' }))
    expect(screen.getByRole('button', { name: 'Ubah callback URL' })).toBeInTheDocument()
  })
})

describe('API key', () => {
  it('konfirmasi dulu → key baru tampil sekali → disembunyikan', async () => {
    api.routes[ROTATE_KEY] = () => json(200, { data: { api_key: 'psk_sb_baru' } })
    renderApp('/merchant')
    await userEvent.click(await screen.findByRole('button', { name: /Buat API key baru/ }))
    expect(screen.getByText(/langsung ditolak/)).toBeInTheDocument()
    expect(api.callsTo(ROTATE_KEY)).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Ya, buat API key baru' }))
    expect(await screen.findByLabelText('API key')).toHaveTextContent('psk_sb_baru')
    expect(screen.getByText('API key baru — simpan sekarang')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sudah saya simpan' }))
    expect(screen.queryByText('psk_sb_baru')).not.toBeInTheDocument()
    expect(api.callsTo(ROTATE_KEY)).toHaveLength(1)
  })

  it('429 → hitung mundur, tombol ditahan', async () => {
    api.routes[ROTATE_KEY] = () => apiErr(429, ErrorCode.RateLimited, { 'Retry-After': '300' })
    renderApp('/merchant')
    await userEvent.click(await screen.findByRole('button', { name: /Buat API key baru/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Ya, buat API key baru' }))
    expect(await screen.findByText(/Coba lagi dalam 300 detik/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ya, buat API key baru' })).toBeDisabled()
  })
})

describe('riwayat refund', () => {
  it('berhasil & gagal (dengan alasan kegagalan); filter Gagal → status=failed', async () => {
    api.routes[REFUNDS] = (r) => {
      const failed = refundItem({
        status: 'failed',
        failure_code: 'insufficient_merchant_balance',
        reason: 'Barang rusak',
      })
      const status = new URL(r.url).searchParams.get('status')
      return json(200, {
        data: status === 'failed' ? [failed] : [refundItem(), failed],
        meta: { next_cursor: null },
      })
    }
    renderApp('/merchant')
    const list = await screen.findByRole('list', { name: 'Daftar refund' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(
      within(list).getByText('Saldo merchant tidak cukup untuk mengembalikan dana.'),
    ).toBeInTheDocument()
    expect(within(list).getByText(/Alasan: Barang rusak/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: 'Gagal' }))
    await waitFor(() => {
      expect(new URL(api.callsTo(REFUNDS).at(-1)!.url).searchParams.get('status')).toBe('failed')
    })
    await waitFor(() => {
      expect(
        within(screen.getByRole('list', { name: 'Daftar refund' })).getAllByRole('listitem'),
      ).toHaveLength(1)
    })
  })

  it('kosong → pesan', async () => {
    renderApp('/merchant')
    expect(await screen.findByText('Belum ada refund')).toBeInTheDocument()
  })
})
