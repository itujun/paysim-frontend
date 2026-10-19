import type { CheckoutResult, CheckoutView } from '@/features/payment/types'
import { apiGet, apiMutate } from '@/lib/api-client'
import type { MutationResult } from '@/lib/api-client'

export function getCheckout(id: string, signal?: AbortSignal): Promise<CheckoutView> {
  return apiGet<CheckoutView>(`/api/payments/${encodeURIComponent(id)}`, { signal })
}

/**
 * Bayar invoice dengan saldo wallet. Idempotency-Key wajib; invoice yang sudah dibayar user yang
 * sama dijawab 201 dengan hasil yang sama walau key berbeda (aman di-retry dari tab lain).
 */
export function payInvoice(
  id: string,
  idempotencyKey: string,
): Promise<MutationResult<CheckoutResult>> {
  return apiMutate<CheckoutResult>(
    `/api/payments/${encodeURIComponent(id)}/pay`,
    {},
    idempotencyKey,
  )
}
