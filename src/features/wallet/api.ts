import type { Balance, TransactionFilters, WalletTransaction } from '@/features/wallet/types'
import { apiGet, apiList } from '@/lib/api-client'
import type { ListResult } from '@/lib/api-client'

export const HISTORY_PAGE_SIZE = 20

export function getBalance(signal?: AbortSignal): Promise<Balance> {
  return apiGet<Balance>('/api/wallet/balance', { signal })
}

export function listTransactions(
  filters: TransactionFilters,
  cursor: string | undefined,
  signal?: AbortSignal,
): Promise<ListResult<WalletTransaction>> {
  return apiList<WalletTransaction>('/api/wallet/transactions', {
    signal,
    query: {
      limit: HISTORY_PAGE_SIZE,
      cursor,
      type: filters.types,
      from: filters.from,
      to: filters.to,
    },
  })
}
