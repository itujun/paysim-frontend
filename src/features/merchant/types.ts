import type { PaymentStatus } from '@/features/payment/types'
import type { Money } from '@/lib/money'

/** `GET /api/merchant/profile`. */
export interface MerchantProfile {
  merchant_id: string
  business_name: string
  callback_url: string
  balance: Money
  currency: 'IDR'
  /** false = merchant lama tanpa secret → webhook gagal sampai secret di-rotate. */
  webhook_secret_configured: boolean
  updated_at: string
}

export type WebhookEventType = 'payment.succeeded' | 'refund.succeeded' | 'refund.failed'
export type WebhookStatus = 'pending' | 'delivered' | 'retrying' | 'failed'

/** Item `GET /api/merchant/payments`. */
export interface MerchantPayment {
  payment_id: string
  amount: Money
  currency: 'IDR'
  description: string | null
  /** Efektif: pending yang lewat batas sudah `expired`. */
  status: PaymentStatus
  created_at: string
  expires_at: string
  paid_at: string | null
  checkout_url: string | null
  /** Event webhook terbaru invoice ini; null = belum ada (belum dibayar). */
  webhook: { event_type: WebhookEventType; status: WebhookStatus; attempt_count: number } | null
}

export type RefundFailureCode = 'insufficient_merchant_balance' | 'wallet_balance_limit'

/** `POST /api/merchant/payments/:id/refund` — 201 untuk setiap refund yang TERCATAT (bisa failed). */
export interface Refund {
  refund_id: string
  payment_id: string
  amount: Money
  currency: 'IDR'
  status: 'succeeded' | 'failed'
  failure_code: RefundFailureCode | null
  reason: string | null
  reference_id: string
  processed_at: string
}

/** `POST /api/merchant/payments` — 201. */
export interface CreatedPayment {
  payment_id: string
  merchant_id: string
  amount: Money
  currency: 'IDR'
  description: string | null
  callback_url: string
  status: 'pending'
  expires_at: string
  created_at: string
  /** null bila PUBLIC_APP_URL backend kosong. */
  checkout_url: string | null
}

export type RefundStatus = Refund['status']

/** Item `GET /api/merchant/refunds` & `GET /api/admin/refunds`: refund + konteks tampilan. */
export interface RefundListItem extends Refund {
  merchant_id: string
  merchant_name: string
  payment_description: string | null
}
