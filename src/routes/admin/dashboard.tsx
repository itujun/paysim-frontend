import { PageHeader } from '@/components/page-header'
import { AdminTransactionList } from '@/features/admin/components/admin-transaction-list'

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Transaksi"
        description="Seluruh ledger PaySim — wallet pengguna dan saldo merchant, terbaru dulu."
      />
      <AdminTransactionList />
    </>
  )
}
