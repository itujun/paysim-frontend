import { Loader2Icon } from 'lucide-react'
import type { ReactNode } from 'react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router'

import { Button } from '@/components/ui/button'

function Screen({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-heading text-2xl font-semibold">{title}</h1>
      {children}
    </main>
  )
}

export function FullPageLoader() {
  return (
    <main className="flex min-h-svh items-center justify-center" aria-busy="true">
      <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden />
      <span className="sr-only">Memuat…</span>
    </main>
  )
}

export function ConnectionError({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen title="Tidak dapat terhubung ke server">
      <p className="text-muted-foreground">Periksa koneksi internet kamu, lalu coba lagi.</p>
      <Button onClick={onRetry}>Coba lagi</Button>
    </Screen>
  )
}

export function Forbidden({ home }: { home: string }) {
  return (
    <Screen title="Akses ditolak">
      <p className="text-muted-foreground">Halaman ini tidak tersedia untuk peran akun kamu.</p>
      <Button asChild>
        <Link to={home}>Kembali ke dashboard</Link>
      </Button>
    </Screen>
  )
}

export function NotFound() {
  return (
    <Screen title="Halaman tidak ditemukan">
      <Button asChild variant="outline">
        <Link to="/">Ke beranda</Link>
      </Button>
    </Screen>
  )
}

/** `errorElement` root: error render / gagal memuat chunk halaman (mis. setelah deploy baru). */
export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />
  return (
    <Screen title="Terjadi kesalahan">
      <p className="text-muted-foreground">Muat ulang halaman untuk mencoba lagi.</p>
      <Button
        onClick={() => {
          window.location.reload()
        }}
      >
        Muat ulang
      </Button>
    </Screen>
  )
}
