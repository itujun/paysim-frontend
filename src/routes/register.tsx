import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { login } from '@/features/auth/api'
import type { MerchantRegistration } from '@/features/auth/api'
import { ApiKeyReveal } from '@/features/auth/components/api-key-reveal'
import { AuthCard } from '@/features/auth/components/auth-card'
import { RegisterMerchantForm, RegisterUserForm } from '@/features/auth/components/register-forms'
import type { Credentials } from '@/features/auth/components/register-forms'
import type { LoginRedirectState } from '@/routes/guards'

type AccountKind = 'user' | 'merchant'

/**
 * Register → login otomatis (redirect oleh guard `PublicOnly`). Merchant melihat API key dulu:
 * login ditunda sampai user menyatakan sudah menyimpan, karena begitu sesi ada guard langsung
 * mengalihkan dan key tidak bisa ditampilkan lagi. Login otomatis gagal (mis. 429) → ke /login
 * dengan email terisi; akun tetap sudah dibuat.
 */
export default function RegisterPage() {
  const [params, setParams] = useSearchParams()
  const kind: AccountKind = params.get('as') === 'merchant' ? 'merchant' : 'user'
  const navigate = useNavigate()
  // Halaman asal (mis. /pay/:id) dari /login — dipertahankan sampai redirect pasca-login guard.
  const { from } = (useLocation().state ?? {}) as LoginRedirectState
  const [reveal, setReveal] = useState<{
    registration: MerchantRegistration
    credentials: Credentials
  } | null>(null)

  const autoLogin = useMutation({
    mutationFn: login,
    onSuccess: () => {
      toast.success('Akun berhasil dibuat')
    },
    onError: (_err, credentials) => {
      toast.success('Akun berhasil dibuat. Silakan masuk.')
      const state: LoginRedirectState = { email: credentials.email, from }
      void navigate('/login', { replace: true, state })
    },
  })

  if (reveal !== null) {
    return (
      <AuthCard title="Akun merchant dibuat" description={reveal.registration.user.email}>
        <ApiKeyReveal
          registration={reveal.registration}
          continuing={autoLogin.isPending}
          onContinue={() => {
            autoLogin.mutate(reveal.credentials)
          }}
        />
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title="Daftar akun PaySim"
      description="Pengguna untuk dompet digital, merchant untuk menerima pembayaran."
      footer={
        <>
          Sudah punya akun?{' '}
          <Link
            to="/login"
            state={{ from } satisfies LoginRedirectState}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Masuk
          </Link>
        </>
      }
    >
      <Tabs
        value={kind}
        onValueChange={(value) => {
          // state dipertahankan: halaman asal (from) tidak hilang saat berganti tab.
          setParams(value === 'merchant' ? { as: 'merchant' } : {}, {
            replace: true,
            state: { from },
          })
        }}
      >
        <TabsList className="mb-4 w-full">
          <TabsTrigger value="user">Pengguna</TabsTrigger>
          <TabsTrigger value="merchant">Merchant</TabsTrigger>
        </TabsList>
        <TabsContent value="user">
          <RegisterUserForm
            onRegistered={(credentials) => {
              autoLogin.mutate(credentials)
            }}
          />
        </TabsContent>
        <TabsContent value="merchant">
          <RegisterMerchantForm
            onRegistered={(registration, credentials) => {
              setReveal({ registration, credentials })
            }}
          />
        </TabsContent>
      </Tabs>
    </AuthCard>
  )
}
