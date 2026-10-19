import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { getBalance, getTopup, listTransactions } from '@/features/wallet/api'
import type { TransactionFilters } from '@/features/wallet/types'

/** Invalidate `walletKeys.all` setelah mutasi saldo (top-up, transfer) — saldo selalu dari server. */
export const walletKeys = {
  all: ['wallet'] as const,
  balance: () => [...walletKeys.all, 'balance'] as const,
  history: () => [...walletKeys.all, 'transactions'] as const,
  transactions: (filters: TransactionFilters) => [...walletKeys.history(), filters] as const,
  topup: (id: string) => [...walletKeys.all, 'topups', id] as const,
}

export const balanceQuery = () =>
  queryOptions({
    queryKey: walletKeys.balance(),
    queryFn: ({ signal }) => getBalance(signal),
  })

export const transactionsQuery = (filters: TransactionFilters) =>
  infiniteQueryOptions({
    queryKey: walletKeys.transactions(filters),
    queryFn: ({ pageParam, signal }) => listTransactions(filters, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    // Cursor opaque dari backend; `null` = halaman terakhir.
    getNextPageParam: (page) => page.meta.next_cursor ?? undefined,
  })

/** Selama `pending` status dipantau tiap 3 dtk (webhook Midtrans yang mengubahnya). */
export const TOPUP_POLL_INTERVAL_MS = 3000
/**
 * Pemantauan berhenti sekian lama setelah batas bayar: notifikasi `expire` Midtrans bisa tidak
 * pernah sampai (top-up tetap `pending` di server), jadi polling tidak boleh berjalan selamanya.
 */
export const TOPUP_POLL_GRACE_MS = 10 * 60_000

export function isTopupPollingOver(expiresAt: string, now = Date.now()): boolean {
  return now > new Date(expiresAt).getTime() + TOPUP_POLL_GRACE_MS
}

export const topupQuery = (id: string) =>
  queryOptions({
    queryKey: walletKeys.topup(id),
    queryFn: ({ signal }) => getTopup(id, signal),
    refetchInterval: (query) => {
      const data = query.state.data
      return data?.status === 'pending' && !isTopupPollingOver(data.expires_at)
        ? TOPUP_POLL_INTERVAL_MS
        : false
    },
  })
