import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query'
import { Undo2Icon } from 'lucide-react'

import { InfiniteList } from '@/components/infinite-list'
import { Badge } from '@/components/ui/badge'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { refundFailureMessage } from '@/features/merchant/format'
import type { RefundListItem, RefundStatus } from '@/features/merchant/types'
import type { ListResult } from '@/lib/api-client'
import { formatDateTime } from '@/lib/datetime'
import { formatIDR } from '@/lib/money'

const statusFilters = [
  { value: 'all', label: 'Semua' },
  { value: 'succeeded', label: 'Berhasil' },
  { value: 'failed', label: 'Gagal' },
] as const

interface RefundHistoryProps {
  query: UseInfiniteQueryResult<InfiniteData<ListResult<RefundListItem>>>
  status: RefundStatus | undefined
  onStatusChange: (status: RefundStatus | undefined) => void
  /** Panel admin: tampilkan merchant per baris; klik → filter merchant itu. */
  onMerchantClick?: (refund: RefundListItem) => void
}

/** Riwayat refund (US5.4) — termasuk yang gagal beserta alasannya. Dipakai merchant & admin. */
export function RefundHistory({
  query,
  status,
  onStatusChange,
  onMerchantClick,
}: RefundHistoryProps) {
  return (
    <div className="space-y-3">
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        aria-label="Status refund"
        value={status ?? 'all'}
        onValueChange={(value: string) => {
          onStatusChange(value === 'succeeded' || value === 'failed' ? value : undefined)
        }}
      >
        {statusFilters.map((f) => (
          <ToggleGroupItem key={f.value} value={f.value}>
            {f.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <InfiniteList
        query={query}
        label="Daftar refund"
        errorTitle="Riwayat refund gagal dimuat"
        empty={
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Undo2Icon />
              </EmptyMedia>
              <EmptyTitle>Belum ada refund</EmptyTitle>
              <EmptyDescription>
                {status === 'failed'
                  ? 'Tidak ada refund yang gagal.'
                  : 'Refund atas invoice yang sudah dibayar muncul di sini.'}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        }
      >
        {(r) => (
          <li key={r.refund_id} className="space-y-1 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium tabular-nums">{formatIDR(r.amount)}</span>
                {r.status === 'succeeded' ? (
                  <Badge variant="secondary">Berhasil</Badge>
                ) : (
                  <Badge variant="destructive">Gagal</Badge>
                )}
                {onMerchantClick && (
                  <button
                    type="button"
                    className="text-muted-foreground underline-offset-2 hover:underline"
                    title="Tampilkan refund merchant ini saja"
                    onClick={() => {
                      onMerchantClick(r)
                    }}
                  >
                    {r.merchant_name}
                  </button>
                )}
              </p>
              <time className="text-xs text-muted-foreground" dateTime={r.processed_at}>
                {formatDateTime(r.processed_at)}
              </time>
            </div>
            <p className="text-xs text-muted-foreground">
              {r.payment_description ?? 'Invoice tanpa deskripsi'}
              {r.reason !== null && <> · Alasan: {r.reason}</>}
            </p>
            {r.failure_code !== null && (
              <p className="text-xs text-destructive">{refundFailureMessage[r.failure_code]}</p>
            )}
          </li>
        )}
      </InfiniteList>
    </div>
  )
}
