import type { CreatePaymentValues } from '@/features/merchant/schemas'
import type {
  CreatedPayment,
  MerchantPayment,
  MerchantProfile,
  Refund,
} from '@/features/merchant/types'
import { apiGet, apiList, apiMutate, apiPost } from '@/lib/api-client'
import type { ListResult, MutationResult } from '@/lib/api-client'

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

/** Buat invoice dari dashboard (JWT). Idempotency-Key wajib — scope sama dengan Payment API. */
export function createPayment(
  v: CreatePaymentValues,
  idempotencyKey: string,
): Promise<MutationResult<CreatedPayment>> {
  return apiMutate<CreatedPayment>(
    '/api/merchant/payments',
    {
      amount: v.amount,
      ...(v.description !== '' && { description: v.description }),
      ...(v.callbackUrl !== '' && { callback_url: v.callbackUrl }),
      expires_in: Number(v.expiresIn),
    },
    idempotencyKey,
  )
}

/**
 * Refund penuh (sinkron). 201 = refund tercatat — cek `status`: `failed` + `failure_code` adalah
 * hasil, bukan error. Prasyarat gagal → ApiError (404/409/422).
 */
export function refundPayment(
  paymentId: string,
  reason: string,
  idempotencyKey: string,
): Promise<MutationResult<Refund>> {
  return apiMutate<Refund>(
    `/api/merchant/payments/${encodeURIComponent(paymentId)}/refund`,
    reason === '' ? {} : { reason },
    idempotencyKey,
  )
}
