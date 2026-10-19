// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { TransferResult } from '@/features/wallet/types'
import { ErrorCode } from '@/lib/api-error'
import { apiErr, json, sessionBody, setupFakeApi } from '@/test/fake-api'
import { renderApp } from '@/test/render-app'

const api = setupFakeApi()
const WALLET = '01a15321-5808-7802-8ed7-207e694fcc7b'
const TO = '01a15400-0000-7000-8000-00000000beef'
const REF = '6f1c0f6e-2b55-5d3a-9d55-0d3b7c1f0001'
const PATH = '/api/wallet/transfer'

function result(over: Partial<TransferResult> = {}): TransferResult {
  return {
    reference_id: REF,
    from_wallet_id: WALLET,
    to_wallet_id: TO,
    amount: '25000.50',
    balance_after: '74999.50',
    currency: 'IDR',
    ...over,
  }
}

const sent = () => api.callsTo(PATH)
const keys = () => sent().map((r) => r.headers.get('Idempotency-Key'))
const plain = (el: HTMLElement) => el.textContent.replace(/\u00a0/g, ' ')

beforeEach(() => {
  vi.spyOn(toast, 'success')
  api.routes['/api/auth/refresh'] = () => json(200, sessionBody('tok', { role: 'user' }))
  api.routes['/api/config'] = () => json(200, { data: { features: { simulated_topup: false } } })
  api.routes['/api/wallet/balance'] = () =>
    json(200, {
      data: {
        wallet_id: WALLET,
        balance: '100000.00',
        currency: 'IDR',
        updated_at: '2026-10-19T03:00:00Z',
      },
    })
  api.routes['/api/wallet/transactions'] = () =>
    json(200, { data: [], meta: { next_cursor: null } })
})

afterEach(() => {
  vi.restoreAllMocks()
})

async function fill(to: string, amount: string) {
  const toInput = await screen.findByLabelText('Nomor wallet tujuan')
  const amountInput = screen.getByLabelText('Nominal (Rp)')
  await userEvent.clear(toInput)
  await userEvent.type(toInput, to)
  await userEvent.clear(amountInput)
  await userEvent.type(amountInput, amount)
}

const next = () => userEvent.click(screen.getByRole('button', { name: 'Lanjut' }))
const confirm = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Kirim sekarang' }))
}

/** Isi form, lanjut ke konfirmasi, lalu kirim. */
async function sendTransfer(to = TO, amount = '25.000,50') {
  await fill(to, amount)
  await next()
  await confirm()
}

describe('akses halaman transfer', () => {
  it('tombol Transfer di dashboard & item nav', async () => {
    renderApp('/user')
    const links = await screen.findAllByRole('link', { name: /Transfer/ })
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/user/transfer', '/user/transfer'])
  })
})

describe('transfer P2P', () => {
  it('konfirmasi dulu tanpa request; kirim → body ternormalisasi + Idempotency-Key → ringkasan', async () => {
    api.routes[PATH] = () => json(201, { data: result() })
    const { queryClient } = renderApp('/user/transfer')
    const balanceCalls = () => api.callsTo('/api/wallet/balance').length

    await fill(TO.toUpperCase(), '25.000,50')
    await next()
    const dialog = await screen.findByRole('alert')
    expect(plain(dialog)).toContain('Kirim Rp 25.000,50 ke wallet 01a1…0000beef')
    expect(sent()).toHaveLength(0)
    // Isian dikunci selama konfirmasi.
    expect(screen.getByLabelText('Nominal (Rp)')).toBeDisabled()

    await waitFor(() => {
      expect(balanceCalls()).toBe(1)
    })
    await confirm()

    expect(await screen.findByText('Transfer berhasil')).toBeInTheDocument()
    expect(await sent()[0]!.clone().json()).toEqual({ to_wallet_id: TO, amount: '25000.50' })
    expect(keys()[0]).toMatch(/^[0-9a-f-]{36}$/)
    expect(screen.getByText(REF)).toBeInTheDocument()
    expect(plain(screen.getByText('Saldo kamu sekarang').nextElementSibling as HTMLElement)).toBe(
      'Rp 74.999,50',
    )
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringMatching(/^Transfer Rp\s25\.000,50 berhasil$/),
    )
    // Saldo diambil ulang dari server, bukan dihitung client.
    await waitFor(() => {
      expect(balanceCalls()).toBe(2)
    })
    expect(queryClient.getQueryState(['wallet', 'balance'])?.isInvalidated).toBe(false)
  })

  it('Ubah → kembali ke form tanpa request, isian bisa diedit', async () => {
    renderApp('/user/transfer')
    await fill(TO, '1000')
    await next()
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah' }))
    expect(screen.getByLabelText('Nominal (Rp)')).toBeEnabled()
    // className dari pemanggil diteruskan TextField (nomor wallet monospace).
    expect(screen.getByLabelText('Nomor wallet tujuan')).toHaveClass('font-mono')
    expect(screen.getByRole('button', { name: 'Lanjut' })).toBeInTheDocument()
    expect(sent()).toHaveLength(0)
  })

  it('wallet sendiri → error di field tujuan tanpa request', async () => {
    renderApp('/user/transfer')
    await screen.findByText(WALLET) // saldo (dan wallet ID) sudah termuat
    await fill(WALLET.toUpperCase(), '1000')
    await next()
    expect(await screen.findByText('Tidak bisa transfer ke wallet sendiri')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Kirim sekarang' })).not.toBeInTheDocument()
    expect(sent()).toHaveLength(0)
  })

  it('bukan UUID / nominal salah → error Zod per field tanpa request', async () => {
    renderApp('/user/transfer')
    await fill('user@paysim.test', '25000.50')
    await next()
    expect(await screen.findByText(/Nomor wallet tidak valid/)).toBeInTheDocument()
    expect(screen.getByText(/Format nominal tidak valid/)).toBeInTheDocument()
    expect(sent()).toHaveLength(0)
  })

  it.each([
    [404, ErrorCode.RecipientNotFound, 'Nomor wallet tujuan'],
    [422, ErrorCode.SelfTransfer, 'Nomor wallet tujuan'],
    [422, ErrorCode.InsufficientBalance, 'Nominal (Rp)'],
    [422, ErrorCode.BalanceLimitExceeded, 'Nominal (Rp)'],
  ])('%i %s → kembali ke form, error di field "%s"', async (status, code, label) => {
    api.routes[PATH] = () => apiErr(status, code)
    renderApp('/user/transfer')
    await sendTransfer()
    const input = screen.getByLabelText(label)
    await waitFor(() => {
      expect(input).toHaveAttribute('aria-invalid', 'true')
    })
    expect(within(input.closest('[data-slot="field"]')!).getByText(code)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lanjut' })).toBeInTheDocument()
  })

  it('hasil final (422) → aksi ulang dengan isian sama memakai key baru', async () => {
    const outcomes = [
      () => apiErr(422, ErrorCode.InsufficientBalance),
      () => json(201, { data: result() }),
    ]
    api.routes[PATH] = () => outcomes.shift()!()
    renderApp('/user/transfer')
    await sendTransfer()
    await screen.findByText(ErrorCode.InsufficientBalance)
    // User mengisi saldo di tempat lain, lalu mencoba lagi dengan isian sama.
    await next()
    await confirm()
    await screen.findByText('Transfer berhasil')
    expect(keys()).toHaveLength(2)
    expect(keys()[1]).not.toBe(keys()[0])
  })

  it('503 → tetap di konfirmasi, kirim ulang memakai key sama', async () => {
    const outcomes = [() => apiErr(503, ErrorCode.Unavailable), () => json(201, { data: result() })]
    api.routes[PATH] = () => outcomes.shift()!()
    renderApp('/user/transfer')
    await sendTransfer()
    expect(await screen.findByText(/Server sedang sibuk/)).toBeInTheDocument()
    await confirm()
    await screen.findByText('Transfer berhasil')
    expect(keys()).toHaveLength(2)
    expect(keys()[1]).toBe(keys()[0])
  })

  it('429 → hitung mundur, tombol kirim ditahan, tetap di konfirmasi', async () => {
    api.routes[PATH] = () => apiErr(429, ErrorCode.RateLimited, { 'Retry-After': '30' })
    renderApp('/user/transfer')
    await sendTransfer()
    expect(await screen.findByText(/Coba lagi dalam 30 detik/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Kirim sekarang' })).toBeDisabled()
  })

  it('403 ACCOUNT_INACTIVE → pesan level form', async () => {
    api.routes[PATH] = () => apiErr(403, ErrorCode.AccountInactive)
    renderApp('/user/transfer')
    await sendTransfer()
    expect(await screen.findByText('Akun ini dinonaktifkan. Hubungi admin.')).toBeInTheDocument()
  })

  it('Idempotent-Replayed → ringkasan tanpa toast sukses ganda', async () => {
    api.routes[PATH] = () => json(201, { data: result() }, { 'Idempotent-Replayed': 'true' })
    renderApp('/user/transfer')
    await sendTransfer()
    expect(await screen.findByText('Transfer berhasil')).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('Transfer lagi → form kosong, aksi baru = key baru', async () => {
    api.routes[PATH] = () => json(201, { data: result() })
    renderApp('/user/transfer')
    await sendTransfer()
    await userEvent.click(await screen.findByRole('button', { name: 'Transfer lagi' }))
    expect(screen.getByLabelText('Nominal (Rp)')).toHaveValue('')
    await sendTransfer()
    await waitFor(() => {
      expect(keys()).toHaveLength(2)
    })
    expect(keys()[1]).not.toBe(keys()[0])
  })
})
