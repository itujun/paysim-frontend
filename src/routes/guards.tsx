import { Navigate, Outlet, useLocation } from 'react-router'
import type { Location } from 'react-router'

import { ConnectionError, Forbidden, FullPageLoader } from '@/components/status-screens'
import { roleAreas, roleHome } from '@/features/auth/roles'
import { useSession, useSessionRestore } from '@/features/auth/use-session'
import type { Role } from '@/lib/auth'

// RBAC di frontend hanya untuk UX (menu & halaman yang relevan). Penegakan sebenarnya
// tetap di backend (`RequireRole` per route) — URL yang diketik manual tetap dijaga server.

/** State navigasi ke /login: halaman asal untuk dikembalikan setelah login. */
export interface LoginRedirectState {
  from?: Pick<Location, 'pathname' | 'search' | 'hash'>
  /** Prefill email (mis. setelah register, saat login otomatis gagal). */
  email?: string
}

/** Halaman yang wajib login dengan salah satu role. */
export function RequireAuth({ roles }: { roles: readonly Role[] }) {
  const session = useSession()
  const restore = useSessionRestore()
  const location = useLocation()

  if (session === null) {
    if (restore.isPending) return <FullPageLoader />
    if (restore.isError) {
      return (
        <ConnectionError
          onRetry={() => {
            void restore.refetch()
          }}
        />
      )
    }
    const state: LoginRedirectState = { from: location }
    return <Navigate to="/login" replace state={state} />
  }
  if (!roles.includes(session.user.role)) return <Forbidden home={roleHome[session.user.role]} />
  return <Outlet />
}

/**
 * Halaman tamu (login/register). Sudah login → ke halaman asal (bila ada) atau dashboard role.
 * Satu-satunya tempat redirect pasca-login, jadi halaman login cukup menyimpan sesi.
 */
export function PublicOnly() {
  const session = useSession()
  const restore = useSessionRestore()
  const location = useLocation()

  if (session !== null) {
    const home = roleHome[session.user.role]
    const { from } = (location.state ?? {}) as LoginRedirectState
    // Halaman asal milik role lain (mis. sesi user A habis, lalu merchant B login) → dashboard sendiri.
    const backToFrom =
      from !== undefined &&
      roleAreas[session.user.role].some((base) => isWithin(from.pathname, base))
    return <Navigate to={backToFrom ? from : home} replace />
  }
  // Pemulihan gagal sementara → tetap tampilkan form: user bisa login ulang.
  if (restore.isPending) return <FullPageLoader />
  return <Outlet />
}

function isWithin(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`)
}

/** `/` → dashboard role, atau login. */
export function HomeRedirect() {
  const session = useSession()
  const restore = useSessionRestore()

  if (session !== null) return <Navigate to={roleHome[session.user.role]} replace />
  if (restore.isPending) return <FullPageLoader />
  return <Navigate to="/login" replace />
}
