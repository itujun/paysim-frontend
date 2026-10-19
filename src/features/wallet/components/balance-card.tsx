import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { CopyButton } from '@/components/copy-button'
import { QueryError } from '@/components/query-error'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { balanceQuery } from '@/features/wallet/queries'
import { formatDateTime } from '@/lib/datetime'
import { formatIDR } from '@/lib/money'

/** Saldo (selalu dari server, tanpa optimistic update) + nomor wallet untuk menerima transfer. */
export function BalanceCard({ actions }: { actions?: ReactNode }) {
  const { data, error, isPending, refetch } = useQuery(balanceQuery())

  if (error) {
    return (
      <QueryError
        title="Saldo gagal dimuat"
        error={error}
        onRetry={() => {
          void refetch()
        }}
      />
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardDescription>Saldo</CardDescription>
        <CardTitle>
          {isPending ? (
            <Skeleton className="h-9 w-48" aria-label="Memuat saldo" />
          ) : (
            <p className="font-heading text-3xl font-semibold tabular-nums" aria-live="polite">
              {formatIDR(data.balance)}
            </p>
          )}
        </CardTitle>
        {!isPending && (
          <CardDescription className="text-xs">
            Diperbarui {formatDateTime(data.updated_at)}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <p className="text-sm font-medium" id="wallet-id-label">
            Nomor wallet
          </p>
          <div className="flex items-center gap-2">
            {isPending ? (
              <Skeleton className="h-9 flex-1" />
            ) : (
              <>
                <code
                  aria-labelledby="wallet-id-label"
                  className="min-w-0 flex-1 rounded-md border bg-muted px-3 py-2 font-mono text-sm break-all"
                >
                  {data.wallet_id}
                </code>
                <CopyButton
                  value={data.wallet_id}
                  label="Salin nomor wallet"
                  successMessage="Nomor wallet disalin"
                />
              </>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Bagikan ke pengirim agar bisa menerima transfer — seperti nomor rekening.
          </p>
        </div>
        {actions}
      </CardContent>
    </Card>
  )
}
