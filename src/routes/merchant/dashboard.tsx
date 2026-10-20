import { PageHeader } from '@/components/page-header'
import { useSession } from '@/features/auth/use-session'
import { CreatePaymentCard } from '@/features/merchant/components/create-payment-form'
import { MerchantProfileCard } from '@/features/merchant/components/merchant-profile-card'
import { MerchantRefundsCard } from '@/features/merchant/components/merchant-refunds-card'
import { PaymentList } from '@/features/merchant/components/payment-list'
import { RefundAction } from '@/features/merchant/components/refund-action'

export default function DashboardPage() {
  const session = useSession()

  return (
    <>
      <PageHeader
        title="Dashboard Merchant"
        description={session ? `Halo, ${session.user.email}` : undefined}
      />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-8">
          <MerchantProfileCard />
          <CreatePaymentCard />
        </div>
        <div className="space-y-8">
          <PaymentList actions={(p) => <RefundAction payment={p} />} />
          <MerchantRefundsCard />
        </div>
      </div>
    </>
  )
}
