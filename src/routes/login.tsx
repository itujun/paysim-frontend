import { Link, useLocation } from 'react-router'

import { AuthCard } from '@/features/auth/components/auth-card'
import { LoginForm } from '@/features/auth/components/login-form'
import type { LoginRedirectState } from '@/routes/guards'

// Setelah login sukses, guard `PublicOnly` yang mengalihkan (halaman asal atau dashboard role).
export default function LoginPage() {
  const state = useLocation().state as LoginRedirectState | null

  return (
    <AuthCard
      title="Masuk ke PaySim"
      description="Masuk sebagai pengguna, merchant, atau admin."
      footer={
        <>
          Belum punya akun?{' '}
          {/* Halaman asal ikut ke register: pembeli baru kembali ke halaman bayar setelah daftar. */}
          <Link
            to="/register"
            state={{ from: state?.from } satisfies LoginRedirectState}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Daftar
          </Link>
        </>
      }
    >
      <LoginForm defaultEmail={state?.email} />
    </AuthCard>
  )
}
