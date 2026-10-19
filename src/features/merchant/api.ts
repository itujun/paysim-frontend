import type { MerchantPayment, MerchantProfile } from '@/features/merchant/types'
import { apiGet, apiList, apiPost } from '@/lib/api-client'
import type { ListResult } from '@/lib/api-client'

export const PAYMENTS_PAGE_SIZE = 20

export function getMerchantProfile(signal?: AbortSignal): Promise<MerchantProfile> {
  return apiGet<MerchantProfile>('/api/merchant/profile', { signal })
}

export function listMerchantPayments(
  cursor: string | undefined,
  signal?: AbortSignal,
): Promise<ListResult<MerchantPayment>> {
  return apiList<MerchantPayment>('/api/merchant/payments', {
    signal,
    query: { limit: PAYMENTS_PAGE_SIZE, cursor },
  })
}

/** Secret baru tampil sekali; secret lama langsung tidak berlaku. */
export function rotateWebhookSecret(): Promise<{ webhook_secret: string }> {
  return apiPost<{ webhook_secret: string }>('/api/merchant/webhook-secret/rotate')
}
