import { useMutation } from '@tanstack/react-query'
import { LogOutIcon, WalletIcon } from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { logout } from '@/features/auth/api'
import { roleLabel } from '@/features/auth/roles'
import { useSession } from '@/features/auth/use-session'
import { cn } from '@/lib/utils'

export interface NavItem {
  to: string
  label: string
  /** Aktif hanya bila path persis sama (untuk item dashboard/indeks). */
  end?: boolean
}

/** Layout halaman ber-login: header (brand, nav role, akun, keluar) + konten. */
export function AppShell({ nav }: { nav: readonly NavItem[] }) {
  const session = useSession()
  const navigate = useNavigate()
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      void navigate('/login', { replace: true })
    },
    onError: () => {
      toast.error('Gagal keluar, coba lagi.')
    },
  })

  // Guard menjamin sesi ada; saat sesi baru saja dihapus, guard yang akan mengalihkan.
  if (session === null) return null
  const { user } = session

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="flex items-center gap-2 font-heading text-lg font-semibold">
            <WalletIcon className="size-5" aria-hidden />
            PaySim
          </span>
          <nav
            aria-label="Navigasi utama"
            className="order-last flex w-full gap-1 sm:order-none sm:w-auto"
          >
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground',
                    isActive && 'bg-muted font-medium text-foreground',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden max-w-48 truncate text-sm text-muted-foreground sm:inline">
              {user.email}
            </span>
            <Badge variant="secondary">{roleLabel[user.role]}</Badge>
            <Button
              variant="ghost"
              size="sm"
              disabled={logoutMutation.isPending}
              onClick={() => {
                logoutMutation.mutate()
              }}
            >
              <LogOutIcon data-icon="inline-start" aria-hidden />
              Keluar
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
