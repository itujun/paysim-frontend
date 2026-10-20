import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'

import { PageHeader } from '@/components/page-header'
import { OwnerFilterChip } from '@/features/admin/components/owner-filter'
import { adminRefundsQuery } from '@/features/admin/queries'
import { RefundHistory } from '@/features/merchant/components/refund-history'
import type { RefundStatus } from '@/features/merchant/types'
import { useUrlFilters } from '@/hooks/use-url-filters'
import { isUUID } from '@/lib/uuid'

const refundStatuses = ['succeeded', 'failed'] as const satisfies readonly RefundStatus[]

export default function RefundsPage() {
  const { get, update } = useUrlFilters<'status' | 'merchant_id'>()
  const status = refundStatuses.find((s) => s === get('status'))
  const merchantId = isUUID(get('merchant_id')) ? get('merchant_id') : ''
  const query = useInfiniteQuery({
    ...adminRefundsQuery({
      status,
      ...(merchantId !== '' && { merchant_id: merchantId }),
    }),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader
        title="Refund"
        description="Semua refund merchant, termasuk yang gagal beserta alasannya."
      />
      <div className="space-y-3">
        {merchantId !== '' && (
          <OwnerFilterChip
            kind="merchant"
            id={merchantId}
            onClear={() => {
              update({ merchant_id: '' })
            }}
          />
        )}
        <RefundHistory
          query={query}
          status={status}
          onStatusChange={(s) => {
            update({ status: s ?? '' })
          }}
          onMerchantClick={(r) => {
            update({ merchant_id: r.merchant_id })
          }}
        />
      </div>
    </>
  )
}
