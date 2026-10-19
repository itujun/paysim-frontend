import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { getBalance, listTransactions } from '@/features/wallet/api'
import type { TransactionFilters } from '@/features/wallet/types'

/** Invalidate `walletKeys.all` setelah mutasi saldo (top-up, transfer) — saldo selalu dari server. */
export const walletKeys = {
  all: ['wallet'] as const,
  balance: () => [...walletKeys.all, 'balance'] as const,
  transactions: (filters: TransactionFilters) =>
    [...walletKeys.all, 'transactions', filters] as const,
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
