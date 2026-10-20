// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AdminAccount, AdminTransaction, AdminWebhook } from '@/features/admin/types'
import { ErrorCode } from '@/lib/api-error'
import { apiErr, json, sessionBody, setupFakeApi } from '@/test/fake-api'
import { renderApp } from '@/test/render-app'

const api = setupFakeApi()
const WALLET = '01a15321-5808-7802-8ed7-207e694fcc7b'
const MERCHANT = '01a155b8-9356-7897-b36b-59224318ee25'

const list = (data: unknown[], next: string | null = null) =>
  json(200, { data, meta: { next_cursor: next } })
const query = (r: Request) => new URL(r.url).searchParams

function tx(over: Partial<AdminTransaction> = {}): AdminTransaction {
  return {
    id: crypto.randomUUID(),
    type: 'payment_out',
    direction: 'debit',
    amount: '25000.50',
    balance_after: '74999.50',
    reference_id: null,
    payment_id: '01a1561d-1b49-776c-a7a1-64f33b7d9ea0',
    owner: { kind: 'wallet', id: WALLET, email: 'budi@mail.com' },
    created_at: '2026-10-20T03:00:00Z',
    ...over,
  }
}

function hook(over: Partial<AdminWebhook> = {}): AdminWebhook {
  return {
    id: '01a1561d-3497-72f4-a10c-948a10dab3e2',
    merchant_id: MERCHANT,
    merchant_name: 'Toko Kopi',
    payment_id: null,
    event_type: 'payment.succeeded',
    target_url: 'https://toko.test/hook',
    status: 'failed',
    attempt_count: 5,
    next_retry_at: null,
    last_attempted_at: '2026-10-20T03:00:00Z',
    response_status_code: 500,
    last_error: 'HTTP 500',
    delivered_at: null,
    created_at: '2026-10-20T02:00:00Z',
    ...over,
  }
}

function account(over: Partial<AdminAccount> = {}): AdminAccount {
  return {
    id: crypto.randomUUID(),
    email: 'budi@mail.com',
    role: 'user',
    is_active: true,
    created_at: '2026-10-19T00:00:00Z',
    wallet: { id: WALLET, balance: '12345.67' },
    merchant: null,
    ...over,
  }
}

beforeEach(() => {
  vi.spyOn(toast, 'success')
  vi.spyOn(toast, 'error')
  api.routes['/api/auth/refresh'] = () => json(200, sessionBody('tok', { role: 'admin' }))
})

afterEach(() => {
  vi.restoreAllMocks()
})

const plain = (s: string | null) => (s ?? '').replace(/\u00a0/g, ' ')

describe('transaksi /admin', () => {
  it('ledger lintas pemilik; klik email → filter pemilik; kategori → tipe berulang', async () => {
    api.routes['/api/admin/transactions'] = (r) =>
      list(
        query(r).get('wallet_id') === WALLET
          ? [tx()]
          : [
              tx(),
              tx({
                type: 'payment_in',
                direction: 'credit',
                owner: { kind: 'merchant', id: MERCHANT, email: 'toko@mail.com' },
              }),
            ],
      )
    const { router } = renderApp('/admin')
    const rows = await screen.findByRole('list', { name: 'Daftar transaksi' })
    expect(within(rows).getAllByRole('listitem')).toHaveLength(2)
    expect(within(rows).getByText('Pembayaran diterima')).toBeInTheDocument()
    expect(plain(within(rows).getByText(/^\+Rp/).textContent)).toBe('+Rp 25.000,50')

    await userEvent.click(within(rows).getByRole('button', { name: 'budi@mail.com' }))
    await waitFor(() => {
      expect(
        within(screen.getByRole('list', { name: 'Daftar transaksi' })).getAllByRole('listitem'),
      ).toHaveLength(1)
    })
    expect(router.state.location.search).toBe(`?wallet_id=${WALLET}`)
    expect(screen.getByRole('button', { name: 'Hapus filter wallet' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: 'Pembayaran' }))
    await waitFor(() => {
      expect(query(api.callsTo('/api/admin/transactions').at(-1)!).getAll('type')).toEqual([
        'payment_in',
        'payment_out',
      ])
    })
    expect(query(api.callsTo('/api/admin/transactions').at(-1)!).get('wallet_id')).toBe(WALLET)
  })

  it('wallet_id bukan UUID di URL diabaikan; rentang tanggal terbalik → tanpa request', async () => {
    api.routes['/api/admin/transactions'] = () => list([])
    renderApp('/admin?wallet_id=abc&from=2026-10-05&to=2026-10-01')
    expect(
      await screen.findByText('Tanggal awal tidak boleh setelah tanggal akhir.'),
    ).toBeInTheDocument()
    expect(api.callsTo('/api/admin/transactions')).toHaveLength(0)
  })
})

describe('webhook /admin/webhooks', () => {
  it('event gagal → kirim ulang → toast, daftar diambil ulang', async () => {
    let status: AdminWebhook['status'] = 'failed'
    api.routes['/api/admin/webhooks'] = () => list([hook({ status })])
    api.routes[`/api/admin/webhooks/${hook().id}/retry`] = () => {
      status = 'delivered'
      return json(200, { data: hook({ status: 'retrying' }) })
    }
    renderApp('/admin/webhooks?status=failed')
    expect(await screen.findByText('HTTP 500 · HTTP 500')).toBeInTheDocument()
    expect(query(api.callsTo('/api/admin/webhooks')[0]!).get('status')).toBe('failed')

    await userEvent.click(screen.getByRole('button', { name: 'Kirim ulang' }))
    expect(toast.success).toHaveBeenCalledWith('Webhook dijadwalkan untuk dikirim ulang')
    expect(api.callsTo(`/api/admin/webhooks/${hook().id}/retry`)[0]!.method).toBe('POST')
    expect(
      await screen.findByText('Terkirim', { selector: '[data-slot="badge"]' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Kirim ulang' })).not.toBeInTheDocument()
  })

  it('409 (sudah tidak gagal) → pesan khusus + daftar disegarkan', async () => {
    api.routes['/api/admin/webhooks'] = () => list([hook()])
    api.routes[`/api/admin/webhooks/${hook().id}/retry`] = () =>
      apiErr(409, ErrorCode.WebhookNotRetryable)
    renderApp('/admin/webhooks')
    await userEvent.click(await screen.findByRole('button', { name: 'Kirim ulang' }))
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Webhook ini sudah tidak berstatus gagal.')
    })
    await waitFor(() => {
      expect(api.callsTo('/api/admin/webhooks')).toHaveLength(2)
    })
  })

  it('event yang masih dikirim dipantau berkala; semua final → berhenti', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const states: AdminWebhook['status'][] = ['retrying', 'delivered']
      api.routes['/api/admin/webhooks'] = () =>
        list([hook({ status: states.shift() ?? 'delivered' })])
      renderApp('/admin/webhooks')
      expect(
        await screen.findByText('Dicoba ulang', { selector: '[data-slot="badge"]' }),
      ).toBeInTheDocument()
      await vi.advanceTimersByTimeAsync(5000)
      expect(
        await screen.findByText('Terkirim', { selector: '[data-slot="badge"]' }),
      ).toBeInTheDocument()
      await vi.advanceTimersByTimeAsync(15000)
      expect(api.callsTo('/api/admin/webhooks')).toHaveLength(2)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('akun /admin/users', () => {
  it('cari email (submit) + filter role; tautan transaksi & webhook pemilik', async () => {
    const merchant = account({
      email: 'toko@mail.com',
      role: 'merchant',
      wallet: null,
      merchant: { id: MERCHANT, business_name: 'Toko Kopi', balance: '500.00' },
    })
    api.routes['/api/admin/users'] = (r) =>
      list(query(r).get('role') === 'merchant' ? [merchant] : [account(), merchant])
    const { router } = renderApp('/admin/users')
    await screen.findByRole('list', { name: 'Daftar akun' })
    await userEvent.type(screen.getByRole('searchbox', { name: 'Cari email' }), '  BUDI ')
    await userEvent.click(screen.getByRole('button', { name: 'Cari' }))
    await waitFor(() => {
      expect(query(api.callsTo('/api/admin/users').at(-1)!).get('q')).toBe('BUDI')
    })
    expect(router.state.location.search).toBe('?q=BUDI') // URL bersih untuk dibagikan
    await userEvent.click(screen.getByRole('radio', { name: 'Merchant' }))
    const row = await waitFor(() => {
      const items = within(screen.getByRole('list', { name: 'Daftar akun' })).getAllByRole(
        'listitem',
      )
      expect(items).toHaveLength(1)
      return items[0]!
    })
    expect(within(row).getByRole('link', { name: 'Transaksi' })).toHaveAttribute(
      'href',
      `/admin?merchant_id=${MERCHANT}`,
    )
    expect(within(row).getByRole('link', { name: 'Webhook' })).toHaveAttribute(
      'href',
      `/admin/webhooks?merchant_id=${MERCHANT}`,
    )
  })

  it('nonaktifkan butuh konfirmasi → PATCH is_active=false → toast + daftar diambil ulang', async () => {
    let active = true
    const a = account()
    api.routes['/api/admin/users'] = () => list([{ ...a, is_active: active }])
    api.routes[`/api/admin/users/${a.id}/status`] = async (r) => {
      active = ((await r.json()) as { is_active: boolean }).is_active
      return json(200, { data: { id: a.id, email: a.email, role: 'user', is_active: active } })
    }
    renderApp('/admin/users')
    await userEvent.click(await screen.findByRole('button', { name: 'Nonaktifkan' }))
    expect(api.callsTo(`/api/admin/users/${a.id}/status`)).toHaveLength(0) // belum terkirim
    const confirm = screen.getByRole('group', { name: `Konfirmasi nonaktifkan ${a.email}` })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Ya, nonaktifkan' }))
    expect(await screen.findByText('Nonaktif')).toBeInTheDocument()
    expect(api.callsTo(`/api/admin/users/${a.id}/status`)[0]!.method).toBe('PATCH')
    expect(toast.success).toHaveBeenCalledWith('budi@mail.com dinonaktifkan')

    await userEvent.click(screen.getByRole('button', { name: 'Aktifkan' }))
    expect(await screen.findByText('Aktif')).toBeInTheDocument()
  })

  it('Batal tidak mengirim apa pun; akun admin tanpa tombol', async () => {
    api.routes['/api/admin/users'] = () =>
      list([account(), account({ email: 'ops@mail.com', role: 'admin', wallet: null })])
    renderApp('/admin/users')
    await userEvent.click(await screen.findByRole('button', { name: 'Nonaktifkan' }))
    await userEvent.click(screen.getByRole('button', { name: 'Batal' }))
    expect(screen.getAllByRole('button', { name: 'Nonaktifkan' })).toHaveLength(1)
    expect(screen.getByText('Dilindungi')).toBeInTheDocument()
    expect(api.calls.filter((r) => r.method === 'PATCH')).toHaveLength(0)
  })
})

describe('refund /admin/refunds', () => {
  it('semua merchant; klik nama merchant → filter merchant_id; filter Gagal', async () => {
    const base = {
      payment_id: 'p',
      amount: '1000.00',
      currency: 'IDR',
      reason: null,
      reference_id: 'r',
      processed_at: '2026-10-20T03:00:00Z',
      payment_description: null,
    }
    const a = {
      ...base,
      refund_id: 'a',
      status: 'succeeded',
      failure_code: null,
      merchant_id: MERCHANT,
      merchant_name: 'Toko Kopi',
    }
    const b = {
      ...base,
      refund_id: 'b',
      status: 'failed',
      failure_code: 'wallet_balance_limit',
      merchant_id: WALLET,
      merchant_name: 'Toko Teh',
    }
    api.routes['/api/admin/refunds'] = (r) => {
      const q = query(r)
      let data = [a, b]
      if (q.get('merchant_id')) data = data.filter((x) => x.merchant_id === q.get('merchant_id'))
      if (q.get('status')) data = data.filter((x) => x.status === q.get('status'))
      return list(data)
    }
    const { router } = renderApp('/admin/refunds')
    const rows = await screen.findByRole('list', { name: 'Daftar refund' })
    expect(within(rows).getAllByRole('listitem')).toHaveLength(2)
    expect(
      within(rows).getByText('Saldo wallet pembeli sudah di batas maksimum.'),
    ).toBeInTheDocument()

    await userEvent.click(within(rows).getByRole('button', { name: 'Toko Kopi' }))
    await waitFor(() => {
      expect(router.state.location.search).toBe(`?merchant_id=${MERCHANT}`)
    })
    await waitFor(() => {
      expect(
        within(screen.getByRole('list', { name: 'Daftar refund' })).getAllByRole('listitem'),
      ).toHaveLength(1)
    })
    await userEvent.click(screen.getByRole('button', { name: 'Hapus filter merchant' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Gagal' }))
    await waitFor(() => {
      expect(router.state.location.search).toBe('?status=failed')
    })
    await waitFor(() => {
      expect(query(api.callsTo('/api/admin/refunds').at(-1)!).get('status')).toBe('failed')
    })
  })

  it('merchant_id bukan UUID di URL diabaikan (tanpa chip, tanpa parameter)', async () => {
    api.routes['/api/admin/refunds'] = () => list([])
    renderApp('/admin/refunds?merchant_id=abc')
    await screen.findByText('Belum ada refund')
    expect(query(api.callsTo('/api/admin/refunds')[0]!).has('merchant_id')).toBe(false)
    expect(screen.queryByRole('button', { name: 'Hapus filter merchant' })).not.toBeInTheDocument()
  })

  it('daftar akun: merchant punya tautan Refund', async () => {
    api.routes['/api/admin/users'] = () =>
      list([
        account({
          role: 'merchant',
          wallet: null,
          merchant: { id: MERCHANT, business_name: 'Toko Kopi', balance: '0.00' },
        }),
      ])
    renderApp('/admin/users')
    const rows = await screen.findByRole('list', { name: 'Daftar akun' })
    expect(within(rows).getByRole('link', { name: 'Refund' })).toHaveAttribute(
      'href',
      `/admin/refunds?merchant_id=${MERCHANT}`,
    )
  })
})

it('user membuka /admin → Akses ditolak', async () => {
  api.routes['/api/auth/refresh'] = () => json(200, sessionBody('tok', { role: 'user' }))
  renderApp('/admin/webhooks')
  expect(await screen.findByText('Akses ditolak')).toBeInTheDocument()
  expect(api.callsTo('/api/admin/webhooks')).toHaveLength(0)
})
