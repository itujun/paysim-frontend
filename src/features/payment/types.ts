import type { Money } from '@/lib/money'

export type PaymentStatus = 'pending' | 'paid' | 'expired' | 'refunded'

/** `GET /api/payments/:id` — halaman bayar (tanpa detail integrasi merchant). */
export interface CheckoutView {
  payment_id: string
  merchant_name: string
  amount: Money
  currency: 'IDR'
  description: string | null
  /** Efektif: pending yang lewat batas sudah dikirim backend sebagai `expired`. */
  status: PaymentStatus
  expires_at: string
  paid_at: string | null
  paid_by_me: boolean
}

/** `POST /api/payments/:id/pay` — 201, sama untuk pembayaran baru maupun retry. */
export interface CheckoutResult {
  payment_id: string
  status: 'paid'
  amount: Money
  currency: 'IDR'
  paid_at: string
  reference_id: string
  wallet_id: string
  balance_after: Money
}
