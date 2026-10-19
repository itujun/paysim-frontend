import { Button } from '@/components/ui/button'

export default function App() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6">
      <h1 className="font-heading text-3xl font-semibold">PaySim</h1>
      <p className="text-muted-foreground">Simulasi Payment Gateway &amp; E-Wallet</p>
      <Button>Mulai</Button>
    </main>
  )
}
