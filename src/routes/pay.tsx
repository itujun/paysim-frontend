import { useParams } from 'react-router'

import { PageHeader } from '@/components/page-header'
import { CheckoutCard, CheckoutNotFound } from '@/features/payment/components/checkout-card'
import { isUUID } from '@/lib/uuid'

/** `/pay/:id` — tujuan `checkout_url` invoice merchant. */
export default function PayPage() {
  const { id = '' } = useParams()

  return (
    <>
      <PageHeader title="Pembayaran" description="Bayar invoice merchant dengan saldo PaySim." />
      <div className="max-w-xl">
        {/* Bukan UUID → tidak mungkin ada; tanpa request (backend akan membalas 400). */}
        {isUUID(id) ? <CheckoutCard key={id} id={id} /> : <CheckoutNotFound />}
      </div>
    </>
  )
}
