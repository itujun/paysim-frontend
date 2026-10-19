import { PageHeader } from '@/components/page-header'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { BalanceCard } from '@/features/wallet/components/balance-card'
import { TopupForm } from '@/features/wallet/components/topup-form'

export default function TopupPage() {
  return (
    <>
      <PageHeader title="Top-up Saldo" description="Isi saldo wallet kamu." />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle>Nominal top-up</CardTitle>
            <CardDescription>Pilih metode lalu masukkan nominal.</CardDescription>
          </CardHeader>
          <CardContent>
            <TopupForm />
          </CardContent>
        </Card>
        <BalanceCard />
      </div>
    </>
  )
}
