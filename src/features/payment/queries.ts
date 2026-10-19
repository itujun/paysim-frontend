import { queryOptions } from '@tanstack/react-query'

import { getCheckout } from '@/features/payment/api'

export const paymentKeys = {
  all: ['payment'] as const,
  checkout: (id: string) => [...paymentKeys.all, 'checkout', id] as const,
}

export const checkoutQuery = (id: string) =>
  queryOptions({
    queryKey: paymentKeys.checkout(id),
    queryFn: ({ signal }) => getCheckout(id, signal),
  })
