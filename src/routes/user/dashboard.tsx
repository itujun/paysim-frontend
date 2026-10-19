import { PageHeader } from '@/components/page-header'
import { useSession } from '@/features/auth/use-session'
import { BalanceCard } from '@/features/wallet/components/balance-card'
import { TransactionHistory } from '@/features/wallet/components/transaction-history'

export default function DashboardPage() {
  const session = useSession()

  return (
    <>
      <PageHeader
        title="Dashboard Pengguna"
        description={session ? `Halo, ${session.user.email}` : undefined}
      />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        <BalanceCard />
        <TransactionHistory />
      </div>
    </>
  )
}
