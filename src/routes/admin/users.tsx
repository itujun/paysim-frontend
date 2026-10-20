import { PageHeader } from '@/components/page-header'
import { AccountList } from '@/features/admin/components/account-list'

export default function UsersPage() {
  return (
    <>
      <PageHeader
        title="Akun"
        description="Pengguna, merchant, dan admin. Akun yang dinonaktifkan langsung kehilangan sesinya."
      />
      <AccountList />
    </>
  )
}
