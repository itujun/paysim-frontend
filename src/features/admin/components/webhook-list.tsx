import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { RotateCwIcon, WebhookIcon } from 'lucide-react'
import { toast } from 'sonner'

import { InfiniteList } from '@/components/infinite-list'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { retryWebhook } from '@/features/admin/api'
import { OwnerFilterChip } from '@/features/admin/components/owner-filter'
import { adminKeys, webhooksQuery } from '@/features/admin/queries'
import type { AdminWebhook } from '@/features/admin/types'
import type { WebhookStatus } from '@/features/merchant/types'
import { useUrlFilters } from '@/hooks/use-url-filters'
import { ErrorCode, isApiError } from '@/lib/api-error'
import { formatDateTime } from '@/lib/datetime'
import { errorMessage } from '@/lib/error-message'
import { isUUID } from '@/lib/uuid'

const statusInfo: Record<
  WebhookStatus,
  { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }
> = {
  pending: { label: 'Mengirim', variant: 'outline' },
  retrying: { label: 'Dicoba ulang', variant: 'secondary' },
  delivered: { label: 'Terkirim', variant: 'default' },
  failed: { label: 'Gagal', variant: 'destructive' },
}

const statusFilters = ['failed', 'retrying', 'pending', 'delivered'] as const

export function WebhookList() {
  const { get, update } = useUrlFilters<'status' | 'merchant_id'>()
  const status = statusFilters.find((s) => s === get('status'))
  const merchantId = isUUID(get('merchant_id')) ? get('merchant_id') : ''
  const query = useInfiniteQuery({
    ...webhooksQuery({ status, ...(merchantId !== '' && { merchant_id: merchantId }) }),
    placeholderData: keepPreviousData,
  })

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-label="Status webhook"
          className="flex-wrap justify-start"
          value={status ?? 'all'}
          onValueChange={(value: string) => {
            update({ status: value === 'all' ? '' : value })
          }}
        >
          <ToggleGroupItem value="all">Semua</ToggleGroupItem>
          {statusFilters.map((s) => (
            <ToggleGroupItem key={s} value={s}>
              {statusInfo[s].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {merchantId !== '' && (
          <OwnerFilterChip
            kind="merchant"
            id={merchantId}
            onClear={() => {
              update({ merchant_id: '' })
            }}
          />
        )}
      </div>

      <InfiniteList
        query={query}
        label="Daftar webhook"
        errorTitle="Log webhook gagal dimuat"
        empty={
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <WebhookIcon />
              </EmptyMedia>
              <EmptyTitle>Tidak ada webhook</EmptyTitle>
              <EmptyDescription>
                {status === 'failed'
                  ? 'Tidak ada pengiriman yang gagal.'
                  : 'Event webhook muncul setelah invoice dibayar atau di-refund.'}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        }
      >
        {(w) => <WebhookItem key={w.id} webhook={w} />}
      </InfiniteList>
    </section>
  )
}

function WebhookItem({ webhook: w }: { webhook: AdminWebhook }) {
  const queryClient = useQueryClient()
  const retry = useMutation({
    mutationFn: () => retryWebhook(w.id),
    onSuccess: () => {
      toast.success('Webhook dijadwalkan untuk dikirim ulang')
    },
    onError: (err) => {
      // 409 = status sudah berubah (mis. admin lain sudah mengirim ulang) → cukup segarkan.
      toast.error(
        isApiError(err, ErrorCode.WebhookNotRetryable)
          ? 'Webhook ini sudah tidak berstatus gagal.'
          : errorMessage(err),
      )
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.webhooks() })
    },
  })
  const info = statusInfo[w.status]

  return (
    <li className="space-y-1 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            <code className="font-mono text-xs">{w.event_type}</code>
            <Badge variant={info.variant}>{info.label}</Badge>
            <span className="text-xs text-muted-foreground">{w.attempt_count}× percobaan</span>
          </p>
          <p className="text-sm">
            {w.merchant_name ?? 'Merchant'}{' '}
            <span className="text-xs break-all text-muted-foreground">→ {w.target_url}</span>
          </p>
        </div>
        {w.status === 'failed' && (
          <Button
            size="sm"
            variant="outline"
            disabled={retry.isPending}
            onClick={() => {
              retry.mutate()
            }}
          >
            <RotateCwIcon aria-hidden />
            {retry.isPending ? 'Mengirim…' : 'Kirim ulang'}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Dibuat <time dateTime={w.created_at}>{formatDateTime(w.created_at)}</time>
        {w.delivered_at !== null && <> · terkirim {formatDateTime(w.delivered_at)}</>}
        {w.status === 'retrying' && w.next_retry_at !== null && (
          <> · percobaan berikutnya {formatDateTime(w.next_retry_at)}</>
        )}
      </p>
      {w.status !== 'delivered' && w.last_error !== null && (
        <p className="text-xs break-all text-destructive">
          {w.response_status_code !== null && <>HTTP {w.response_status_code} · </>}
          {w.last_error}
        </p>
      )}
    </li>
  )
}
