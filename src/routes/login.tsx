import { Link } from 'react-router'

import { PageHeader } from '@/components/page-header'

// Form login dibangun di T3.2. PublicOnly sudah menangani redirect setelah sesi tersimpan.
export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center px-4">
      <PageHeader title="Masuk ke PaySim" description="Form login segera hadir." />
      <Link to="/register" className="text-sm underline underline-offset-4">
        Belum punya akun? Daftar
      </Link>
    </main>
  )
}
