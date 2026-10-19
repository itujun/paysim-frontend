// @vitest-environment jsdom
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Topup } from '@/features/wallet/types'
import { ErrorCode } from '@/lib/api-error'
import { redirectTo } from '@/lib/browser'
import { apiErr, json, sessionBody, setupFakeApi } from '@/test/fake-api'
import { renderApp } from '@/test/render-app'

vi.mock('@/lib/browser', () => ({ redirectTo: vi.fn() }))

const api = setupFakeApi()
const WALLET = '01a15321-5808-7802-8ed7-207e694fcc7b'
const TOPUP_ID = '01a15999-0000-7000-8000-0000000000aa'
const SNAP_URL = 'https://app.sandbox.midtrans.com/snap/v4/redirection/tok-1'

let simulatedEnabled = true

function topup(over: Partial<Topup> = {}): Topup {
  return {
    topup_id: TOPUP_ID,
    amount: '50000.00',
    status: 'pending',
    source: 'midtrans',
    expires_at: new Date(Date.now() + 60 * 60_000).toISOString(),
    settled_at: null,
    currency: 'IDR',
    ...over,
  }
}

const sent = (path: string) => api.callsTo(path)
const keys = (path: string) => sent(path).map((r) => r.headers.get('Idempotency-Key'))
const bodies = (path: string) => Promise.all(sent(path).map((r) => r.clone().json()))

beforeEach(() => {
  simulatedEnabled = true
  vi.mocked(redirectTo).mockReset()
  // State toast sonner global antar test → cek lewat spy, bukan DOM.
  vi.spyOn(toast, 'success')
  api.routes['/api/auth/refresh'] = () => json(200, sessionBody('tok', { role: 'user' }))
  api.routes['/api/config'] = () =>
    json(200, { data: { features: { simulated_topup: simulatedEnabled } } })
  api.routes['/api/wallet/balance'] = () =>
    json(200, {
      data: {
        wallet_id: WALLET,
        balance: '0.00',
        currency: 'IDR',
        updated_at: '2026-10-19T03:00:00Z',
      },
    })
  api.routes['/api/wallet/transactions'] = () =>
    json(200, { data: [], meta: { next_cursor: null } })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function typeAmount(value: string) {
  const input = await screen.findByLabelText('Nominal (Rp)')
  await userEvent.clear(input)
  await userEvent.type(input, value)
}

describe('tombol top-up di dashboard', () => {
  it('dua jalur bila simulasi aktif', async () => {
    renderApp('/user')
    expect(await screen.findByRole('link', { name: 'Top-up Simulasi' })).toHaveAttribute(
      'href',
      '/user/topup?via=simulasi',
    )
    expect(screen.getByRole('link', { name: 'Top-up Saldo' })).toHaveAttribute(
      'href',
      '/user/topup',
    )
  })

  it('simulasi mati → hanya Midtrans', async () => {
    simulatedEnabled = false
    renderApp('/user')
    await screen.findByRole('link', { name: 'Top-up Saldo' })
    await waitFor(() => {
      expect(sent('/api/config')).toHaveLength(1)
    })
    expect(screen.queryByRole('link', { name: 'Top-up Simulasi' })).not.toBeInTheDocument()
  })
})

describe('top-up Midtrans', () => {
  it('nominal dinormalisasi, tanpa Idempotency-Key, lalu diarahkan ke redirect_url', async () => {
    api.routes['/api/wallet/topup'] = () =>
      json(201, {
        data: { ...topup(), order_id: TOPUP_ID, snap_token: 'tok-1', redirect_url: SNAP_URL },
      })
    renderApp('/user/topup')

    await typeAmount('50.000')
    await userEvent.click(screen.getByRole('button', { name: 'Lanjut ke pembayaran' }))

    await waitFor(() => {
      expect(redirectTo).toHaveBeenCalledWith(SNAP_URL)
    })
    expect(await bodies('/api/wallet/topup')).toEqual([{ amount: '50000' }])
    expect(keys('/api/wallet/topup')).toEqual([null])
    // Tetap ditahan sampai browser berpindah halaman — tidak bisa membuat top-up kedua.
    expect(screen.getByRole('button', { name: 'Memproses…' })).toBeDisabled()
  })

  it('nominal di luar batas → error di field, tanpa request', async () => {
    renderApp('/user/topup')
    await typeAmount('9.999')
    await userEvent.click(screen.getByRole('button', { name: 'Lanjut ke pembayaran' }))

    expect(await screen.findByText(/minimal Rp 10\.000/)).toBeInTheDocument()
    expect(sent('/api/wallet/topup')).toHaveLength(0)
  })

  it('nominal preset mengisi field', async () => {
    api.routes['/api/wallet/topup'] = () =>
      json(201, { data: { ...topup(), redirect_url: SNAP_URL } })
    renderApp('/user/topup')
    const presets = await screen.findByRole('group', { name: 'Nominal cepat' })
    await userEvent.click(within(presets).getByRole('button', { name: /250\.000/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Lanjut ke pembayaran' }))

    await waitFor(() => {
      expect(redirectTo).toHaveBeenCalled()
    })
    expect(await bodies('/api/wallet/topup')).toEqual([{ amount: '250000' }])
  })

  it('VALIDATION_ERROR dari server → ditempel ke field nominal', async () => {
    api.routes['/api/wallet/topup'] = () =>
      json(400, { error: { code: 'VALIDATION_ERROR', message: 'amount: harus rupiah utuh' } })
    renderApp('/user/topup')
    await typeAmount('50000')
    await userEvent.click(screen.getByRole('button', { name: 'Lanjut ke pembayaran' }))

    expect(await screen.findByText('Harus rupiah utuh')).toBeInTheDocument()
    expect(screen.getByLabelText('Nominal (Rp)')).toHaveAttribute('aria-invalid', 'true')
  })

  it('502 PAYMENT_GATEWAY_ERROR → tawarkan simulasi, nominal dipertahankan', async () => {
    api.routes['/api/wallet/topup'] = () => apiErr(502, ErrorCode.PaymentGatewayError)
    api.routes['/api/wallet/topup/simulated'] = () =>
      json(201, { data: topup({ status: 'success', source: 'simulated' }) })
    api.routes[`/api/wallet/topups/${TOPUP_ID}`] = () =>
      json(200, { data: topup({ status: 'success', source: 'simulated' }) })
    renderApp('/user/topup')

    await typeAmount('75000')
    await userEvent.click(screen.getByRole('button', { name: 'Lanjut ke pembayaran' }))
    expect(await screen.findByText('Midtrans sedang tidak dapat dihubungi')).toBeInTheDocument()
    expect(redirectTo).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Pakai simulasi' }))
    expect(screen.getByRole('radio', { name: 'Simulasi Instan' })).toBeChecked()
    expect(screen.getByLabelText('Nominal (Rp)')).toHaveValue('75000')
    await userEvent.click(screen.getByRole('button', { name: 'Top-up Simulasi Instan' }))

    expect(await screen.findByText('Top-up berhasil')).toBeInTheDocument()
    expect(await bodies('/api/wallet/topup/simulated')).toEqual([{ amount: '75000' }])
  })

  it('502 tanpa simulasi → hanya pesan coba lagi', async () => {
    simulatedEnabled = false
    api.routes['/api/wallet/topup'] = () => apiErr(502, ErrorCode.PaymentGatewayError)
    renderApp('/user/topup')

    await typeAmount('75000')
    await userEvent.click(screen.getByRole('button', { name: 'Lanjut ke pembayaran' }))

    expect(await screen.findByText('Coba lagi beberapa saat lagi.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pakai simulasi' })).not.toBeInTheDocument()
  })

  it('429 → hitung mundur, tombol ditahan', async () => {
    api.routes['/api/wallet/topup'] = () =>
      apiErr(429, ErrorCode.RateLimited, { 'Retry-After': '30' })
    renderApp('/user/topup')
    await typeAmount('50000')
    await userEvent.click(screen.getByRole('button', { name: 'Lanjut ke pembayaran' }))

    expect(await screen.findByText(/Coba lagi dalam 30 detik/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lanjut ke pembayaran' })).toBeDisabled()
  })
})

describe('top-up simulasi', () => {
  beforeEach(() => {
    api.routes[`/api/wallet/topups/${TOPUP_ID}`] = () =>
      json(200, { data: topup({ status: 'success', source: 'simulated' }) })
  })

  it('?via=simulasi diabaikan bila flag mati (tidak ada pilihan metode)', async () => {
    simulatedEnabled = false
    renderApp('/user/topup?via=simulasi')

    expect(await screen.findByRole('button', { name: 'Lanjut ke pembayaran' })).toBeInTheDocument()
    await waitFor(() => {
      expect(sent('/api/config')).toHaveLength(1)
    })
    expect(screen.queryByRole('radio', { name: 'Simulasi Instan' })).not.toBeInTheDocument()
  })

  it('key sama untuk retry nominal sama, key baru bila nominal berubah, key dibuang setelah sukses', async () => {
    const outcomes = [
      () => apiErr(503, ErrorCode.Unavailable),
      () => apiErr(503, ErrorCode.Unavailable),
      () => apiErr(503, ErrorCode.Unavailable),
      () =>
        json(201, { data: topup({ amount: '60000.00', status: 'success', source: 'simulated' }) }),
    ]
    api.routes['/api/wallet/topup/simulated'] = () => outcomes.shift()!()
    const { router } = renderApp('/user/topup?via=simulasi')
    const submit = async () => {
      await userEvent.click(await screen.findByRole('button', { name: 'Top-up Simulasi Instan' }))
    }

    await typeAmount('50000')
    await submit()
    expect(await screen.findByText(/Server sedang sibuk/)).toBeInTheDocument()
    await submit() // retry: nominal sama
    await waitFor(() => {
      expect(sent('/api/wallet/topup/simulated')).toHaveLength(2)
    })
    await typeAmount('60.000') // aksi baru
    await submit()
    await waitFor(() => {
      expect(sent('/api/wallet/topup/simulated')).toHaveLength(3)
    })
    await submit()
    expect(await screen.findByText('Top-up berhasil')).toBeInTheDocument()

    const [k1, k2, k3, k4] = keys('/api/wallet/topup/simulated')
    expect(k1).toMatch(/^[0-9a-f-]{36}$/)
    expect(k2).toBe(k1)
    expect(k3).not.toBe(k1)
    expect(k4).toBe(k3)
    expect(await bodies('/api/wallet/topup/simulated')).toEqual([
      { amount: '50000' },
      { amount: '50000' },
      { amount: '60000' },
      { amount: '60000' },
    ])
    expect(router.state.location.pathname).toBe(`/user/topups/${TOPUP_ID}`)
    expect(toast.success).toHaveBeenCalledTimes(1)
    expect(vi.mocked(toast.success).mock.calls[0]?.[0]).toMatch(
      /^Top-up simulasi Rp\s60\.000 berhasil$/,
    )
  })

  it('hasil final (422) → coba lagi dengan nominal sama memakai key baru', async () => {
    const outcomes = [
      () => apiErr(422, ErrorCode.BalanceLimitExceeded),
      () => json(201, { data: topup({ status: 'success', source: 'simulated' }) }),
    ]
    api.routes['/api/wallet/topup/simulated'] = () => outcomes.shift()!()
    renderApp('/user/topup?via=simulasi')
    await typeAmount('50000')
    await userEvent.click(await screen.findByRole('button', { name: 'Top-up Simulasi Instan' }))
    await screen.findByText(ErrorCode.BalanceLimitExceeded)
    await userEvent.click(screen.getByRole('button', { name: 'Top-up Simulasi Instan' }))
    await waitFor(() => {
      expect(keys('/api/wallet/topup/simulated')).toHaveLength(2)
    })
    const [first, second] = keys('/api/wallet/topup/simulated')
    expect(second).not.toBe(first)
  })

  it('sukses → saldo diambil ulang dari server', async () => {
    api.routes['/api/wallet/topup/simulated'] = () =>
      json(201, { data: topup({ status: 'success', source: 'simulated' }) })
    renderApp('/user/topup?via=simulasi')
    await screen.findByText(/^Rp\s0$/)
    const before = sent('/api/wallet/balance').length

    await typeAmount('50000')
    await userEvent.click(screen.getByRole('button', { name: 'Top-up Simulasi Instan' }))
    await screen.findByText('Top-up berhasil')

    await waitFor(() => {
      expect(sent('/api/wallet/balance').length).toBeGreaterThan(before)
    })
  })

  it('Idempotent-Replayed → tanpa toast sukses ganda, tetap ke halaman status', async () => {
    api.routes['/api/wallet/topup/simulated'] = () =>
      json(
        201,
        { data: topup({ status: 'success', source: 'simulated' }) },
        {
          'Idempotent-Replayed': 'true',
        },
      )
    renderApp('/user/topup?via=simulasi')
    await typeAmount('50000')
    await userEvent.click(await screen.findByRole('button', { name: 'Top-up Simulasi Instan' }))

    expect(await screen.findByText('Top-up berhasil')).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('404 (flag dimatikan setelah halaman dimuat) → pesan + kembali ke Midtrans saja', async () => {
    api.routes['/api/wallet/topup/simulated'] = () => {
      simulatedEnabled = false
      return apiErr(404, ErrorCode.NotFound)
    }
    renderApp('/user/topup?via=simulasi')
    await typeAmount('50000')
    await userEvent.click(await screen.findByRole('button', { name: 'Top-up Simulasi Instan' }))

    expect(await screen.findByText(/Top-up simulasi sedang tidak tersedia/)).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('radio', { name: 'Simulasi Instan' })).not.toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: 'Lanjut ke pembayaran' })).toBeInTheDocument()
  })
})

describe('halaman status top-up', () => {
  it('pending dipantau berkala sampai success, lalu saldo & riwayat diambil ulang', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let status: Topup['status'] = 'pending'
    api.routes[`/api/wallet/topups/${TOPUP_ID}`] = () =>
      json(200, {
        data: topup({ status, settled_at: status === 'success' ? '2026-10-19T03:05:00Z' : null }),
      })
    renderApp(`/user/topups/${TOPUP_ID}`)

    expect(await screen.findByText('Menunggu pembayaran')).toBeInTheDocument()
    expect(screen.getByText('Midtrans Sandbox')).toBeInTheDocument()
    expect(sent('/api/wallet/balance')).toHaveLength(0)

    await act(() => vi.advanceTimersByTimeAsync(3000))
    expect(sent(`/api/wallet/topups/${TOPUP_ID}`)).toHaveLength(2)

    status = 'success'
    await act(() => vi.advanceTimersByTimeAsync(3000))
    expect(await screen.findByText('Top-up berhasil')).toBeInTheDocument()
    expect(screen.getByText('Dikonfirmasi')).toBeInTheDocument()

    const calls = sent(`/api/wallet/topups/${TOPUP_ID}`).length
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(sent(`/api/wallet/topups/${TOPUP_ID}`)).toHaveLength(calls) // polling berhenti
  })

  it('saldo & riwayat di cache ditandai basi hanya setelah status final', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let status: Topup['status'] = 'pending'
    api.routes[`/api/wallet/topups/${TOPUP_ID}`] = () => json(200, { data: topup({ status }) })
    const { queryClient } = renderApp(`/user/topups/${TOPUP_ID}`)
    queryClient.setQueryData(['wallet', 'balance'], { balance: '0.00' })
    queryClient.setQueryData(['wallet', 'transactions', { types: [] }], { pages: [] })
    const stale = (key: unknown[]) => queryClient.getQueryState(key)?.isInvalidated

    await screen.findByText('Menunggu pembayaran')
    expect(stale(['wallet', 'balance'])).toBe(false)

    status = 'success'
    await act(() => vi.advanceTimersByTimeAsync(3000))
    await screen.findByText('Top-up berhasil')
    expect(stale(['wallet', 'balance'])).toBe(true)
    expect(stale(['wallet', 'transactions', { types: [] }])).toBe(true)
  })

  it('simulasi → label Mode Simulasi (demo)', async () => {
    api.routes[`/api/wallet/topups/${TOPUP_ID}`] = () =>
      json(200, { data: topup({ status: 'success', source: 'simulated' }) })
    renderApp(`/user/topups/${TOPUP_ID}`)
    expect(await screen.findByText('Mode Simulasi (demo)')).toBeInTheDocument()
  })

  it('pending jauh lewat batas bayar → berhenti memantau, tombol periksa lagi', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    api.routes[`/api/wallet/topups/${TOPUP_ID}`] = () =>
      json(200, { data: topup({ expires_at: new Date(Date.now() - 60 * 60_000).toISOString() }) })
    renderApp(`/user/topups/${TOPUP_ID}`)

    expect(await screen.findByText(/belum ada konfirmasi dari Midtrans/)).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(sent(`/api/wallet/topups/${TOPUP_ID}`)).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Periksa lagi' }))
    await waitFor(() => {
      expect(sent(`/api/wallet/topups/${TOPUP_ID}`)).toHaveLength(2)
    })
  })

  it('404 (tidak ada / milik user lain) → tidak ditemukan', async () => {
    api.routes[`/api/wallet/topups/${TOPUP_ID}`] = () => apiErr(404, ErrorCode.TopupNotFound)
    renderApp(`/user/topups/${TOPUP_ID}`)
    expect(await screen.findByText('Top-up tidak ditemukan')).toBeInTheDocument()
  })

  it('id bukan UUID → tidak ditemukan tanpa request', async () => {
    renderApp('/user/topups/bukan-uuid')
    expect(await screen.findByText('Top-up tidak ditemukan')).toBeInTheDocument()
    expect(api.calls.filter((r) => r.url.includes('/api/wallet/topups/'))).toHaveLength(0)
  })

  it('error sementara → pesan + coba lagi', async () => {
    let fail = true
    api.routes[`/api/wallet/topups/${TOPUP_ID}`] = () =>
      fail ? apiErr(500, ErrorCode.Internal) : json(200, { data: topup({ status: 'success' }) })
    renderApp(`/user/topups/${TOPUP_ID}`)

    expect(await screen.findByText('Status top-up gagal dimuat')).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByText('Top-up berhasil')).toBeInTheDocument()
  })
})

describe('kembali dari Midtrans (callbacks.finish)', () => {
  it('order_id → halaman status top-up itu, status dari query string diabaikan', async () => {
    api.routes[`/api/wallet/topups/${TOPUP_ID}`] = () => json(200, { data: topup() })
    const { router } = renderApp(
      `/user/topups/finish?order_id=${TOPUP_ID}&status_code=200&transaction_status=settlement`,
    )

    expect(await screen.findByText('Menunggu pembayaran')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`/user/topups/${TOPUP_ID}`)
  })

  it('tanpa order_id → dashboard', async () => {
    const { router } = renderApp('/user/topups/finish')
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/user')
    })
  })

  it('belum login → login dulu, lalu kembali ke tujuan finish', async () => {
    api.routes['/api/auth/refresh'] = () => apiErr(401, ErrorCode.TokenInvalid)
    const { router } = renderApp(`/user/topups/finish?order_id=${TOPUP_ID}`)
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.state).toMatchObject({
      from: { pathname: '/user/topups/finish', search: `?order_id=${TOPUP_ID}` },
    })
  })
})
