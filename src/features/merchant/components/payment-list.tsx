import { useInfiniteQuery } from '@tanstack/react-query'
import { ReceiptTextIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { CopyButton } from '@/components/copy-button'
import { QueryError } from '@/components/query-error'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { merchantPaymentsQuery } from '@/features/merchant/queries'
import type { MerchantPayment, WebhookStatus } from '@/features/merchant/types'
import type { PaymentStatus } from '@/features/payment/types'
import { formatDateTime } from '@/lib/datetime'
import { formatIDR } from '@/lib/money'

const statusBadge: Record<
  PaymentStatus,
  { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }
> = {
  pending: { label: 'Menunggu', variant: 'outline' },
  paid: { label: 'Dibayar', variant: 'default' },
  expired: { label: 'Kedaluwarsa', variant: 'secondary' },
  refunded: { label: 'Di-refund', variant: 'secondary' },
}

const webhookLabel: Record<WebhookStatus, string> = {
  pending: 'mengirim',
  delivered: 'terkirim',
  retrying: 'dicoba ulang',
  failed: 'gagal',
}

/** Daftar invoice merchant, terbaru dulu. `actions` = aksi per invoice (mis. refund, T3.9). */
export function PaymentList({ actions }: { actions?: (p: MerchantPayment) => ReactNode }) {
  const { data, error, isPending, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useInfiniteQuery(merchantPaymentsQuery())

  return (
    <Card>
      <CardHeader>
        <CardTitle>Payment request</CardTitle>
        <CardDescription>
          Invoice terbaru dulu, beserta status webhook ke server kamu.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <QueryError
            title="Daftar invoice gagal dimuat"
            error={error}
            onRetry={() => {
              void refetch()
            }}
          />
        ) : isPending ? (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : data.pages[0]?.data.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ReceiptTextIcon />
              </EmptyMedia>
              <EmptyTitle>Belum ada invoice</EmptyTitle>
              <EmptyDescription>
                Buat payment request lewat dashboard atau Payment API.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y" aria-label="Daftar invoice">
            {data.pages.flatMap((page) =>
              page.data.map((p) => (
                <li key={p.payment_id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="font-medium tabular-nums">{formatIDR(p.amount)}</span>
                        <Badge variant={statusBadge[p.status].variant}>
                          {statusBadge[p.status].label}
                        </Badge>
                        {p.webhook !== null && (
                          <Badge
                            variant={p.webhook.status === 'failed' ? 'destructive' : 'outline'}
                          >
                            {p.webhook.event_type} · {webhookLabel[p.webhook.status]}
                            {p.webhook.attempt_count > 1 && ` (${p.webhook.attempt_count}×)`}
                          </Badge>
                        )}
                      </p>
                      <p className="truncate text-sm text-muted-foreground">
                        {p.description ?? 'Tanpa deskripsi'} · {formatDateTime(p.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {p.checkout_url !== null && p.status === 'pending' && (
                        <CopyButton
                          value={p.checkout_url}
                          label="Salin tautan bayar"
                          successMessage="Tautan bayar disalin"
                        />
                      )}
                    </div>
                  </div>
                  {actions?.(p)}
                </li>
              )),
            )}
          </ul>
        )}
        {hasNextPage && (
          <Button
            variant="outline"
            className="mt-3 w-full"
            disabled={isFetchingNextPage}
            onClick={() => {
              void fetchNextPage()
            }}
          >
            {isFetchingNextPage ? 'Memuat…' : 'Muat lebih banyak'}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
