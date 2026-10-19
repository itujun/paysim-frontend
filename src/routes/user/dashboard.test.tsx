// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import type { WalletTransaction } from '@/features/wallet/types'
import { ErrorCode } from '@/lib/api-error'
import { apiErr, json, sessionBody, setupFakeApi } from '@/test/fake-api'
import { renderApp } from '@/test/render-app'

const api = setupFakeApi()
const WALLET = '01a15321-5808-7802-8ed7-207e694fcc7b'
const OTHER = '01a15400-0000-7000-8000-00000000beef'

function tx(over: Partial<WalletTransaction> & Pick<WalletTransaction, 'id'>): WalletTransaction {
  return {
    type: 'topup_simulated',
    direction: 'credit',
    amount: '50000.00',
    balance_after: '50000.00',
    reference_id: null,
    counterparty_wallet_id: null,
    created_at: '2026-10-19T03:00:00Z',
    ...over,
  }
}

const historyCalls = () =>
  api.callsTo('/api/wallet/transactions').map((r) => new URL(r.url).searchParams)
const plain = (el: HTMLElement) => el.textContent.replace(/\u00a0/g, ' ')

beforeEach(() => {
  api.routes['/api/auth/refresh'] = () => json(200, sessionBody('tok', { role: 'user' }))
  api.routes['/api/wallet/balance'] = () =>
    json(200, {
      data: {
        wallet_id: WALLET,
        balance: '9999999999999999.99',
        currency: 'IDR',
        updated_at: '2026-10-19T03:00:00Z',
      },
    })
  api.routes['/api/wallet/transactions'] = () =>
    json(200, { data: [], meta: { next_cursor: null } })
  api.routes['/api/config'] = () => json(200, { data: { features: { simulated_topup: true } } })
})

describe('kartu saldo', () => {
  it('saldo diformat eksak dari string + nomor wallet bisa disalin', async () => {
    renderApp('/user')

    const amount = await screen.findByText(/9\.999\.999\.999\.999\.999,99/)
    expect(plain(amount)).toBe('Rp 9.999.999.999.999.999,99')
    expect(screen.getByLabelText('Nomor wallet')).toHaveTextContent(WALLET)

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Salin nomor wallet' }))
    expect(await navigator.clipboard.readText()).toBe(WALLET)
  })

  it('gagal dimuat → pesan + coba lagi', async () => {
    let fail = true
    api.routes['/api/wallet/balance'] = () =>
      fail
        ? apiErr(500, ErrorCode.Internal)
        : json(200, {
            data: {
              wallet_id: WALLET,
              balance: '10.00',
              currency: 'IDR',
              updated_at: '2026-10-19T03:00:00Z',
            },
          })
    renderApp('/user')

    expect(await screen.findByText('Saldo gagal dimuat')).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getAllByRole('button', { name: 'Coba lagi' })[0]!)
    expect(await screen.findByText(/^Rp\s10$/)).toBeInTheDocument()
  })
})

describe('riwayat transaksi', () => {
  it('label per tipe, arah +/−, badge simulasi, wallet lawan dipersingkat', async () => {
    api.routes['/api/wallet/transactions'] = () =>
      json(200, {
        data: [
          tx({
            id: 't3',
            type: 'transfer_out',
            direction: 'debit',
            amount: '25000.50',
            counterparty_wallet_id: OTHER,
          }),
          tx({ id: 't2', type: 'transfer_in', counterparty_wallet_id: OTHER }),
          tx({ id: 't1', type: 'topup_simulated' }),
        ],
        meta: { next_cursor: null },
      })
    renderApp('/user')

    const list = await screen.findByRole('list', { name: 'Daftar transaksi' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('Transfer ke 01a1…0000beef')
    expect(plain(rows[0]!)).toContain('−Rp 25.000,50')
    expect(rows[1]).toHaveTextContent('Transfer dari 01a1…0000beef')
    expect(plain(rows[1]!)).toContain('+Rp 50.000')
    expect(within(rows[2]!).getByText('Simulasi')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Muat lebih banyak' })).not.toBeInTheDocument()
  })

  it('muat lebih banyak memakai next_cursor dan menambahkan ke daftar', async () => {
    api.routes['/api/wallet/transactions'] = (req) => {
      const cursor = new URL(req.url).searchParams.get('cursor')
      return cursor === 'c-2'
        ? json(200, { data: [tx({ id: 'b' })], meta: { next_cursor: null } })
        : json(200, { data: [tx({ id: 'a' })], meta: { next_cursor: 'c-2' } })
    }
    renderApp('/user')

    const more = await screen.findByRole('button', { name: 'Muat lebih banyak' })
    await userEvent.click(more)

    await waitFor(() => {
      const list = screen.getByRole('list', { name: 'Daftar transaksi' })
      expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    })
    expect(historyCalls().map((p) => p.get('cursor'))).toEqual([null, 'c-2'])
    expect(historyCalls()[0]!.get('limit')).toBe('20')
    expect(screen.queryByRole('button', { name: 'Muat lebih banyak' })).not.toBeInTheDocument()
  })

  it('filter jenis → query type berulang, tersimpan di URL, cursor direset', async () => {
    const { router } = renderApp('/user')
    await screen.findByText('Belum ada transaksi')

    await userEvent.click(screen.getByRole('radio', { name: 'Top-up' }))

    await waitFor(() => {
      expect(historyCalls().at(-1)?.getAll('type')).toEqual(['topup', 'topup_simulated'])
    })
    expect(historyCalls().at(-1)?.get('cursor')).toBeNull()
    expect(router.state.location.search).toBe('?type=topup')
    expect(await screen.findByText('Tidak ada transaksi')).toBeInTheDocument()
  })

  it('filter tanggal dari URL → RFC3339 dengan offset, `to` eksklusif hari berikutnya', async () => {
    renderApp('/user?from=2026-10-01&to=2026-10-19')
    await screen.findByText('Tidak ada transaksi')

    const params = historyCalls().at(-1)!
    const offset = /[+-]\d{2}:\d{2}$/
    expect(params.get('from')).toMatch(/^2026-10-01T00:00:00/)
    expect(params.get('from')).toMatch(offset)
    expect(params.get('to')).toMatch(/^2026-10-20T00:00:00/)
    expect(params.get('to')).toMatch(offset)
  })

  it('tanggal tidak valid di URL diabaikan (bukan filter aktif)', async () => {
    renderApp('/user?from=2026-02-30')

    expect(await screen.findByText('Belum ada transaksi')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reset filter' })).not.toBeInTheDocument()
    expect(historyCalls().at(-1)?.get('from')).toBeNull()
  })

  it('rentang terbalik → pesan, tanpa request', async () => {
    renderApp('/user?from=2026-10-19&to=2026-10-01')

    expect(
      await screen.findByText('Tanggal awal tidak boleh setelah tanggal akhir.'),
    ).toBeInTheDocument()
    expect(historyCalls()).toHaveLength(0)
  })

  it('reset filter mengembalikan semua transaksi', async () => {
    const { router } = renderApp('/user?type=refund')
    await screen.findByText('Tidak ada transaksi')

    await userEvent.click(screen.getAllByRole('button', { name: 'Reset filter' })[0]!)

    expect(await screen.findByText('Belum ada transaksi')).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
    expect(historyCalls().at(-1)?.getAll('type')).toEqual([])
  })
})
