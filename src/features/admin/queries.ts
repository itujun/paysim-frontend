import { infiniteQueryOptions } from '@tanstack/react-query'

import {
  listAccounts,
  listAdminRefunds,
  listAdminTransactions,
  listWebhooks,
} from '@/features/admin/api'
import type {
  AdminAccountFilters,
  AdminRefundFilters,
  AdminTransactionFilters,
  AdminWebhook,
  AdminWebhookFilters,
} from '@/features/admin/types'
import type { ListResult } from '@/lib/api-client'

export const adminKeys = {
  all: ['admin'] as const,
  accounts: () => [...adminKeys.all, 'accounts'] as const,
  transactions: () => [...adminKeys.all, 'transactions'] as const,
  webhooks: () => [...adminKeys.all, 'webhooks'] as const,
  refunds: () => [...adminKeys.all, 'refunds'] as const,
}

const page = { initialPageParam: undefined as string | undefined }
const nextCursor = (p: ListResult<unknown>) => p.meta.next_cursor ?? undefined

export const accountsQuery = (f: AdminAccountFilters) =>
  infiniteQueryOptions({
    ...page,
    queryKey: [...adminKeys.accounts(), f],
    queryFn: ({ pageParam, signal }) => listAccounts(f, pageParam, signal),
    getNextPageParam: nextCursor,
  })

export const adminTransactionsQuery = (f: AdminTransactionFilters) =>
  infiniteQueryOptions({
    ...page,
    queryKey: [...adminKeys.transactions(), f],
    queryFn: ({ pageParam, signal }) => listAdminTransactions(f, pageParam, signal),
    getNextPageParam: nextCursor,
  })

/** Selama ada event yang masih dikirim/dijadwalkan, daftar dipantau berkala (status bergerak sendiri). */
export const WEBHOOK_POLL_MS = 5000

export const webhooksQuery = (f: AdminWebhookFilters) =>
  infiniteQueryOptions({
    ...page,
    queryKey: [...adminKeys.webhooks(), f],
    queryFn: ({ pageParam, signal }) => listWebhooks(f, pageParam, signal),
    getNextPageParam: nextCursor,
    refetchInterval: (q) =>
      q.state.data?.pages.some((p) => p.data.some(inFlight)) ? WEBHOOK_POLL_MS : false,
  })

export function inFlight(w: AdminWebhook): boolean {
  return w.status === 'pending' || w.status === 'retrying'
}

export const adminRefundsQuery = (f: AdminRefundFilters) =>
  infiniteQueryOptions({
    ...page,
    queryKey: [...adminKeys.refunds(), f],
    queryFn: ({ pageParam, signal }) => listAdminRefunds(f, pageParam, signal),
    getNextPageParam: nextCursor,
  })
