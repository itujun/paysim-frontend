import type { Money } from '@/lib/money'

export interface Balance {
  wallet_id: string
  balance: Money
  currency: 'IDR'
  updated_at: string
}

/** Tipe ledger milik wallet (tipe merchant `payment_in`/`refund_out` ditolak backend). */
export type WalletTransactionType =
  'topup' | 'topup_simulated' | 'transfer_in' | 'transfer_out' | 'payment_out' | 'refund_in'

export type Direction = 'credit' | 'debit'

export interface WalletTransaction {
  id: string
  type: WalletTransactionType
  direction: Direction
  amount: Money
  balance_after: Money
  /** Transfer: sama di kedua sisi; top-up: id top-up. */
  reference_id: string | null
  /** Hanya transfer: wallet lawan transaksi. */
  counterparty_wallet_id: string | null
  created_at: string
}

export interface TransactionFilters {
  types: WalletTransactionType[]
  /** RFC3339 dengan offset; `from` inklusif, `to` eksklusif. */
  from?: string
  to?: string
}
