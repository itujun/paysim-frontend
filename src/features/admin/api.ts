import type {
  AdminAccount,
  AdminAccountFilters,
  AdminRefundFilters,
  AdminTransaction,
  AdminTransactionFilters,
  AdminWebhook,
  AdminWebhookFilters,
} from '@/features/admin/types'
import type { RefundListItem } from '@/features/merchant/types'
import { apiList, apiPatch, apiPost } from '@/lib/api-client'
import type { ListResult } from '@/lib/api-client'

export const ADMIN_PAGE_SIZE = 20

export function listAccounts(
  f: AdminAccountFilters,
  cursor: string | undefined,
  signal?: AbortSignal,
): Promise<ListResult<AdminAccount>> {
  return apiList<AdminAccount>('/api/admin/users', {
    signal,
    query: { limit: ADMIN_PAGE_SIZE, cursor, role: f.role, q: f.q },
  })
}

/** Menonaktifkan mencabut semua sesi akun itu; akun admin ditolak (422). */
export function setAccountActive(
  id: string,
  isActive: boolean,
): Promise<Pick<AdminAccount, 'id' | 'email' | 'role' | 'is_active'>> {
  return apiPatch(`/api/admin/users/${encodeURIComponent(id)}/status`, { is_active: isActive })
}

export function listAdminTransactions(
  f: AdminTransactionFilters,
  cursor: string | undefined,
  signal?: AbortSignal,
): Promise<ListResult<AdminTransaction>> {
  return apiList<AdminTransaction>('/api/admin/transactions', {
    signal,
    query: {
      limit: ADMIN_PAGE_SIZE,
      cursor,
      type: f.types,
      wallet_id: f.wallet_id,
      merchant_id: f.merchant_id,
      from: f.from,
      to: f.to,
    },
  })
}

export function listWebhooks(
  f: AdminWebhookFilters,
  cursor: string | undefined,
  signal?: AbortSignal,
): Promise<ListResult<AdminWebhook>> {
  return apiList<AdminWebhook>('/api/admin/webhooks', {
    signal,
    query: { limit: ADMIN_PAGE_SIZE, cursor, status: f.status, merchant_id: f.merchant_id },
  })
}

export function listAdminRefunds(
  f: AdminRefundFilters,
  cursor: string | undefined,
  signal?: AbortSignal,
): Promise<ListResult<RefundListItem>> {
  return apiList<RefundListItem>('/api/admin/refunds', {
    signal,
    query: { limit: ADMIN_PAGE_SIZE, cursor, status: f.status, merchant_id: f.merchant_id },
  })
}

/** Event `failed` → satu percobaan tambahan lewat worker. Selain failed → 409. */
export function retryWebhook(id: string): Promise<AdminWebhook> {
  return apiPost<AdminWebhook>(`/api/admin/webhooks/${encodeURIComponent(id)}/retry`)
}
