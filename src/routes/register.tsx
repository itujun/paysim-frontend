import { Link } from 'react-router'

import { PageHeader } from '@/components/page-header'

// Form register user & merchant dibangun di T3.2.
export default function RegisterPage() {
  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center px-4">
      <PageHeader title="Daftar akun PaySim" description="Form pendaftaran segera hadir." />
      <Link to="/login" className="text-sm underline underline-offset-4">
        Sudah punya akun? Masuk
      </Link>
    </main>
  )
}
