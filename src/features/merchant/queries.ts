import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { getMerchantProfile, listMerchantPayments } from '@/features/merchant/api'

/** Invalidate `merchantKeys.all` setelah mutasi merchant (buat invoice, refund, rotate secret). */
export const merchantKeys = {
  all: ['merchant'] as const,
  profile: () => [...merchantKeys.all, 'profile'] as const,
  payments: () => [...merchantKeys.all, 'payments'] as const,
}

export const merchantProfileQuery = () =>
  queryOptions({
    queryKey: merchantKeys.profile(),
    queryFn: ({ signal }) => getMerchantProfile(signal),
  })

export const merchantPaymentsQuery = () =>
  infiniteQueryOptions({
    queryKey: merchantKeys.payments(),
    queryFn: ({ pageParam, signal }) => listMerchantPayments(pageParam, signal),
    initialPageParam: undefined as string | undefined,
    // Cursor opaque dari backend; null = halaman terakhir.
    getNextPageParam: (page) => page.meta.next_cursor ?? undefined,
  })
