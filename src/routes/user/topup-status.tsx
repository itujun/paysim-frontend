import { useParams } from 'react-router'

import { PageHeader } from '@/components/page-header'
import { TopupNotFound, TopupStatusCard } from '@/features/wallet/components/topup-status-card'
import { isUUID } from '@/lib/uuid'

export default function TopupStatusPage() {
  const { id = '' } = useParams()

  return (
    <>
      <PageHeader title="Status Top-up" />
      <div className="max-w-xl">
        {/* Bukan UUID → tidak mungkin ada; tanpa request (backend akan membalas 400). */}
        {isUUID(id) ? <TopupStatusCard key={id} id={id} /> : <TopupNotFound />}
      </div>
    </>
  )
}
