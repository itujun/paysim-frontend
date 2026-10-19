import type {
  Balance,
  CreatedTopup,
  Topup,
  TransactionFilters,
  TransferResult,
  WalletTransaction,
} from '@/features/wallet/types'
import { apiGet, apiList, apiMutate, apiPost } from '@/lib/api-client'
import type { ListResult, MutationResult } from '@/lib/api-client'
import type { Money } from '@/lib/money'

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

/** Top-up Midtrans: tanpa Idempotency-Key — retry hanya membuat top-up pending baru (tanpa uang berpindah). */
export function createTopup(amount: string): Promise<CreatedTopup> {
  return apiPost<CreatedTopup>('/api/wallet/topup', { amount })
}

/** Top-up simulasi instan: menambah saldo langsung, wajib Idempotency-Key. */
export function simulateTopup(
  amount: string,
  idempotencyKey: string,
): Promise<MutationResult<Topup>> {
  return apiMutate<Topup>('/api/wallet/topup/simulated', { amount }, idempotencyKey)
}

export function getTopup(id: string, signal?: AbortSignal): Promise<Topup> {
  return apiGet<Topup>(`/api/wallet/topups/${encodeURIComponent(id)}`, { signal })
}

/** Transfer P2P ke wallet ID: wajib Idempotency-Key (retry dengan key sama tidak mendebit dua kali). */
export function transfer(
  input: { to_wallet_id: string; amount: Money },
  idempotencyKey: string,
): Promise<MutationResult<TransferResult>> {
  return apiMutate<TransferResult>('/api/wallet/transfer', input, idempotencyKey)
}
