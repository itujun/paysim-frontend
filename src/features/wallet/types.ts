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

export type TopupStatus = 'pending' | 'success' | 'failed' | 'expired'
export type TopupSource = 'midtrans' | 'simulated'

/** `POST /api/wallet/topup` — saldo belum berubah; credit baru terjadi setelah webhook Midtrans. */
export interface CreatedTopup {
  topup_id: string
  order_id: string
  amount: Money
  status: 'pending'
  snap_token: string
  redirect_url: string
  expires_at: string
  currency: 'IDR'
}

/** `GET /api/wallet/topups/:id` dan respons top-up simulasi (tanpa sesi pembayaran Snap). */
export interface Topup {
  topup_id: string
  amount: Money
  status: TopupStatus
  source: TopupSource
  expires_at: string
  settled_at: string | null
  currency: 'IDR'
}

/** `POST /api/wallet/transfer` — `balance_after` = saldo pengirim (saldo penerima tidak dikirim). */
export interface TransferResult {
  reference_id: string
  from_wallet_id: string
  to_wallet_id: string
  amount: Money
  balance_after: Money
  currency: 'IDR'
}
