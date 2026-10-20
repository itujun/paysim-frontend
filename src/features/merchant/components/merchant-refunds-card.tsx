import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { RefundHistory } from '@/features/merchant/components/refund-history'
import { merchantRefundsQuery } from '@/features/merchant/queries'
import type { RefundStatus } from '@/features/merchant/types'

export function MerchantRefundsCard() {
  const [status, setStatus] = useState<RefundStatus>()
  const query = useInfiniteQuery({
    ...merchantRefundsQuery(status),
    placeholderData: keepPreviousData,
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Riwayat refund</CardTitle>
        <CardDescription>Refund yang pernah kamu proses, termasuk yang gagal.</CardDescription>
      </CardHeader>
      <CardContent>
        <RefundHistory query={query} status={status} onStatusChange={setStatus} />
      </CardContent>
    </Card>
  )
}
