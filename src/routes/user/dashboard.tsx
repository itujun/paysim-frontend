import { FlaskConicalIcon, PlusIcon } from 'lucide-react'
import { Link } from 'react-router'

import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { useSession } from '@/features/auth/use-session'
import { useSimulatedTopupEnabled } from '@/features/config/queries'
import { BalanceCard } from '@/features/wallet/components/balance-card'
import { SIMULATED_VIA } from '@/features/wallet/components/topup-form'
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
        <BalanceCard actions={<TopupActions />} />
        <TransactionHistory />
      </div>
    </>
  )
}

/** Dua jalur top-up: Midtrans (utama) + simulasi instan (cadangan demo, hanya bila aktif di backend). */
function TopupActions() {
  const simulated = useSimulatedTopupEnabled()
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild className="flex-1">
        <Link to="/user/topup">
          <PlusIcon aria-hidden />
          Top-up Saldo
        </Link>
      </Button>
      {simulated && (
        <Button asChild variant="outline" className="flex-1">
          <Link to={`/user/topup?via=${SIMULATED_VIA}`}>
            <FlaskConicalIcon aria-hidden />
            Top-up Simulasi
          </Link>
        </Button>
      )}
    </div>
  )
}
