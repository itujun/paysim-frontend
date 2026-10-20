import type { RefundStatus, WebhookEventType, WebhookStatus } from '@/features/merchant/types'
import type { Direction } from '@/features/wallet/types'
import type { Role } from '@/lib/auth'
import type { Money } from '@/lib/money'

/** Item `GET /api/admin/users`: user + pasangan 1:1 (wallet untuk user, merchant untuk merchant). */
export interface AdminAccount {
  id: string
  email: string
  role: Role
  is_active: boolean
  created_at: string
  wallet: { id: string; balance: Money } | null
  merchant: { id: string; business_name: string; balance: Money } | null
}

/** Semua tipe ledger (wallet + merchant). */
export type TransactionType =
  | 'topup'
  | 'topup_simulated'
  | 'transfer_in'
  | 'transfer_out'
  | 'payment_in'
  | 'payment_out'
  | 'refund_in'
  | 'refund_out'

/** Item `GET /api/admin/transactions`. */
export interface AdminTransaction {
  id: string
  type: TransactionType
  direction: Direction
  amount: Money
  balance_after: Money
  reference_id: string | null
  payment_id: string | null
  owner: { kind: 'wallet' | 'merchant'; id: string; email: string }
  created_at: string
}

export interface AdminTransactionFilters {
  types: TransactionType[]
  wallet_id?: string
  merchant_id?: string
  from?: string
  to?: string
}

/** Item `GET /api/admin/webhooks` (tanpa payload). */
export interface AdminWebhook {
  id: string
  merchant_id: string
  merchant_name?: string
  payment_id: string | null
  event_type: WebhookEventType
  target_url: string
  status: WebhookStatus
  attempt_count: number
  next_retry_at: string | null
  last_attempted_at: string | null
  response_status_code: number | null
  last_error: string | null
  delivered_at: string | null
  created_at: string
}

export interface AdminWebhookFilters {
  status?: WebhookStatus
  merchant_id?: string
}

export interface AdminAccountFilters {
  role?: Role
  q?: string
}

export interface AdminRefundFilters {
  status?: RefundStatus
  merchant_id?: string
}
