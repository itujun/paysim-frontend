import type { RefundFailureCode } from '@/features/merchant/types'

/** Alasan refund gagal (201 `failed`) — aksi refund & riwayat refund. */
export const refundFailureMessage: Record<RefundFailureCode, string> = {
  insufficient_merchant_balance: 'Saldo merchant tidak cukup untuk mengembalikan dana.',
  wallet_balance_limit: 'Saldo wallet pembeli sudah di batas maksimum.',
}
