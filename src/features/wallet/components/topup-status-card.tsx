import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CircleCheckIcon,
  CircleXIcon,
  ClockAlertIcon,
  FileQuestionIcon,
  Loader2Icon,
} from 'lucide-react'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { CopyButton } from '@/components/copy-button'
import { QueryError } from '@/components/query-error'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { isTopupPollingOver, topupQuery, walletKeys } from '@/features/wallet/queries'
import type { Topup, TopupStatus } from '@/features/wallet/types'
import { ErrorCode, isApiError } from '@/lib/api-error'
import { formatDateTime } from '@/lib/datetime'
import { formatIDR } from '@/lib/money'
import { cn } from '@/lib/utils'

const statusView: Record<
  TopupStatus,
  { title: string; icon: typeof CircleCheckIcon; tone: string; spin?: boolean }
> = {
  pending: {
    title: 'Menunggu pembayaran',
    icon: Loader2Icon,
    tone: 'text-muted-foreground',
    spin: true,
  },
  success: {
    title: 'Top-up berhasil',
    icon: CircleCheckIcon,
    tone: 'text-emerald-700 dark:text-emerald-400',
  },
  failed: { title: 'Top-up gagal', icon: CircleXIcon, tone: 'text-destructive' },
  expired: { title: 'Top-up kedaluwarsa', icon: ClockAlertIcon, tone: 'text-muted-foreground' },
}

function statusDescription(t: Topup): string {
  switch (t.status) {
    case 'pending':
      return isTopupPollingOver(t.expires_at)
        ? 'Batas pembayaran sudah lewat dan belum ada konfirmasi dari Midtrans. Periksa lagi nanti.'
        : 'Selesaikan pembayaran di halaman Midtrans. Halaman ini diperbarui otomatis.'
    case 'success':
      return `Saldo kamu bertambah ${formatIDR(t.amount)}.`
    case 'failed':
      return 'Pembayaran dibatalkan atau ditolak. Saldo tidak berubah.'
    case 'expired':
      return 'Batas waktu pembayaran habis. Saldo tidak berubah.'
  }
}

/** Status satu top-up; selama `pending` dipantau berkala sampai webhook Midtrans memutuskan. */
export function TopupStatusCard({ id }: { id: string }) {
  const { data, error, isPending, refetch, isFetching } = useQuery(topupQuery(id))
  const queryClient = useQueryClient()
  const status = data?.status

  // Status final → saldo & riwayat diambil ulang dari server (tanpa optimistic update).
  useEffect(() => {
    if (status === undefined || status === 'pending') return
    void queryClient.invalidateQueries({ queryKey: walletKeys.balance() })
    void queryClient.invalidateQueries({ queryKey: walletKeys.history() })
  }, [status, queryClient])

  if (error) {
    // 404 = tidak ada atau milik user lain (backend tidak membedakan), 400 = id tidak valid.
    if (isApiError(error, ErrorCode.TopupNotFound) || isApiError(error, ErrorCode.Validation)) {
      return <TopupNotFound />
    }
    return (
      <QueryError
        title="Status top-up gagal dimuat"
        error={error}
        onRetry={() => {
          void refetch()
        }}
      />
    )
  }

  if (isPending) {
    return (
      <Card aria-busy="true">
        <CardHeader>
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-72" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    )
  }

  const view = statusView[data.status]
  const Icon = view.icon
  const pollingStopped = data.status === 'pending' && isTopupPollingOver(data.expires_at)

  return (
    <Card>
      <CardHeader>
        <div aria-live="polite" className="space-y-1.5">
          <CardTitle className={cn('flex items-center gap-2 text-xl', view.tone)}>
            <Icon className={cn('size-6', view.spin && 'animate-spin')} aria-hidden />
            {view.title}
          </CardTitle>
          <CardDescription>{statusDescription(data)}</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3 text-sm">
          <Row label="Nominal">
            <span className="font-heading text-lg font-semibold tabular-nums">
              {formatIDR(data.amount)}
            </span>
          </Row>
          <Row label="Metode">
            {data.source === 'simulated' ? (
              <span className="flex flex-wrap items-center gap-2">
                Top-up Simulasi Instan <Badge variant="outline">Mode Simulasi (demo)</Badge>
              </span>
            ) : (
              'Midtrans Sandbox'
            )}
          </Row>
          {data.status === 'pending' && (
            <Row label="Batas bayar">
              <time dateTime={data.expires_at}>{formatDateTime(data.expires_at)}</time>
            </Row>
          )}
          {data.settled_at !== null && (
            <Row label="Dikonfirmasi">
              <time dateTime={data.settled_at}>{formatDateTime(data.settled_at)}</time>
            </Row>
          )}
          <Row label="ID top-up">
            <span className="flex items-center gap-1">
              <code className="min-w-0 font-mono text-xs break-all">{data.topup_id}</code>
              <CopyButton
                value={data.topup_id}
                label="Salin ID top-up"
                successMessage="ID disalin"
              />
            </span>
          </Row>
        </dl>
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        <Button asChild>
          <Link to="/user">Ke dashboard</Link>
        </Button>
        {data.status === 'pending' ? (
          pollingStopped && (
            <Button
              variant="outline"
              disabled={isFetching}
              onClick={() => {
                void refetch()
              }}
            >
              Periksa lagi
            </Button>
          )
        ) : (
          <Button asChild variant="outline">
            <Link to="/user/topup">Top-up lagi</Link>
          </Button>
        )}
      </CardFooter>
    </Card>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  )
}

export function TopupNotFound() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileQuestionIcon aria-hidden />
        </EmptyMedia>
        <EmptyTitle>Top-up tidak ditemukan</EmptyTitle>
        <EmptyDescription>Top-up ini tidak ada atau bukan milik akun kamu.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline">
          <Link to="/user">Ke dashboard</Link>
        </Button>
      </EmptyContent>
    </Empty>
  )
}
