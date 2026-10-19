import { PageHeader } from '@/components/page-header'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { BalanceCard } from '@/features/wallet/components/balance-card'
import { TransferForm } from '@/features/wallet/components/transfer-form'

export default function TransferPage() {
  return (
    <>
      <PageHeader title="Transfer" description="Kirim saldo ke wallet pengguna lain." />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle>Transfer ke wallet</CardTitle>
            <CardDescription>Masukkan nomor wallet tujuan dan nominal.</CardDescription>
          </CardHeader>
          <CardContent>
            <TransferForm />
          </CardContent>
        </Card>
        <BalanceCard />
      </div>
    </>
  )
}
