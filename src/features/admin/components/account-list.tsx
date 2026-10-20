import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { SearchIcon, UsersIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { CopyButton } from '@/components/copy-button'
import { InfiniteList } from '@/components/infinite-list'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { setAccountActive } from '@/features/admin/api'
import { accountsQuery, adminKeys } from '@/features/admin/queries'
import type { AdminAccount } from '@/features/admin/types'
import { roleLabel } from '@/features/auth/roles'
import { shortWalletId } from '@/features/wallet/format'
import { useUrlFilters } from '@/hooks/use-url-filters'
import type { Role } from '@/lib/auth'
import { formatDateTime } from '@/lib/datetime'
import { errorMessage } from '@/lib/error-message'
import { formatIDR } from '@/lib/money'

const roles = ['user', 'merchant', 'admin'] as const satisfies readonly Role[]

export function AccountList() {
  const { get, update } = useUrlFilters<'role' | 'q'>()
  const role = roles.find((r) => r === get('role'))
  const q = get('q').trim()
  const [search, setSearch] = useState(q)
  const query = useInfiniteQuery({
    ...accountsQuery({ role, q: q || undefined }),
    placeholderData: keepPreviousData,
  })

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-label="Role akun"
          value={role ?? 'all'}
          onValueChange={(value: string) => {
            update({ role: value === 'all' ? '' : value })
          }}
        >
          <ToggleGroupItem value="all">Semua</ToggleGroupItem>
          {roles.map((r) => (
            <ToggleGroupItem key={r} value={r}>
              {roleLabel[r]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <form
          role="search"
          className="flex min-w-0 flex-1 basis-64 gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            update({ q: search.trim() })
          }}
        >
          <Input
            type="search"
            aria-label="Cari email"
            placeholder="Cari email…"
            maxLength={254}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
            }}
          />
          <Button type="submit" variant="outline">
            <SearchIcon aria-hidden />
            Cari
          </Button>
        </form>
      </div>

      <InfiniteList
        query={query}
        label="Daftar akun"
        errorTitle="Daftar akun gagal dimuat"
        empty={
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <UsersIcon />
              </EmptyMedia>
              <EmptyTitle>Tidak ada akun</EmptyTitle>
              <EmptyDescription>Tidak ada akun yang cocok dengan filter ini.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        }
      >
        {(a) => <AccountItem key={a.id} account={a} />}
      </InfiniteList>
    </section>
  )
}

function AccountItem({ account: a }: { account: AdminAccount }) {
  const owner = a.wallet
    ? { param: 'wallet_id', id: a.wallet.id, balance: a.wallet.balance, label: 'Wallet' }
    : a.merchant
      ? { param: 'merchant_id', id: a.merchant.id, balance: a.merchant.balance, label: 'Merchant' }
      : null

  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            <span className="break-all">{a.email}</span>
            <Badge variant="outline">{roleLabel[a.role]}</Badge>
            {a.is_active ? (
              <Badge variant="secondary">Aktif</Badge>
            ) : (
              <Badge variant="destructive">Nonaktif</Badge>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {a.merchant && <>{a.merchant.business_name} · </>}
            Terdaftar <time dateTime={a.created_at}>{formatDateTime(a.created_at)}</time>
          </p>
          {owner && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="flex items-center gap-1 text-muted-foreground">
                {owner.label}{' '}
                <span className="font-mono" title={owner.id}>
                  {shortWalletId(owner.id)}
                </span>
                <CopyButton
                  value={owner.id}
                  label={`Salin ID ${owner.label.toLowerCase()}`}
                  successMessage="ID disalin"
                />
              </span>
              <span className="tabular-nums">Saldo {formatIDR(owner.balance)}</span>
              <Link
                className="underline-offset-2 hover:underline"
                to={`/admin?${owner.param}=${owner.id}`}
              >
                Transaksi
              </Link>
              {a.merchant && (
                <Link
                  className="underline-offset-2 hover:underline"
                  to={`/admin/webhooks?merchant_id=${a.merchant.id}`}
                >
                  Webhook
                </Link>
              )}
              {a.merchant && (
                <Link
                  className="underline-offset-2 hover:underline"
                  to={`/admin/refunds?merchant_id=${a.merchant.id}`}
                >
                  Refund
                </Link>
              )}
            </p>
          )}
        </div>
        <AccountStatusAction account={a} />
      </div>
    </li>
  )
}

/** Aktif/nonaktif dengan konfirmasi; akun admin dilindungi backend (tanpa tombol). */
function AccountStatusAction({ account: a }: { account: AdminAccount }) {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const mutation = useMutation({
    mutationFn: (active: boolean) => setAccountActive(a.id, active),
    onSuccess: (u) => {
      setConfirming(false)
      toast.success(u.is_active ? `${u.email} diaktifkan` : `${u.email} dinonaktifkan`)
    },
    onError: (err) => {
      toast.error(errorMessage(err))
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.accounts() })
    },
  })

  if (a.role === 'admin') {
    return <span className="text-xs text-muted-foreground">Dilindungi</span>
  }
  if (!a.is_active) {
    return (
      <Button
        size="sm"
        variant="outline"
        disabled={mutation.isPending}
        onClick={() => {
          mutation.mutate(true)
        }}
      >
        {mutation.isPending ? 'Memproses…' : 'Aktifkan'}
      </Button>
    )
  }
  if (!confirming) {
    return (
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setConfirming(true)
        }}
      >
        Nonaktifkan
      </Button>
    )
  }
  return (
    <div
      role="group"
      aria-label={`Konfirmasi nonaktifkan ${a.email}`}
      className="flex basis-full flex-wrap items-center gap-2 rounded-md border border-destructive/40 p-2 text-xs sm:basis-auto"
    >
      <span>Semua sesinya dicabut dan transaksinya ditolak.</span>
      <Button
        size="sm"
        variant="destructive"
        disabled={mutation.isPending}
        onClick={() => {
          mutation.mutate(false)
        }}
      >
        {mutation.isPending ? 'Memproses…' : 'Ya, nonaktifkan'}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={mutation.isPending}
        onClick={() => {
          setConfirming(false)
        }}
      >
        Batal
      </Button>
    </div>
  )
}
