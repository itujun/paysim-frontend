import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { ReceiptTextIcon } from 'lucide-react'

import { DateRangeFields, InvalidRangeMessage } from '@/components/date-range-fields'
import { InfiniteList } from '@/components/infinite-list'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { OwnerFilterChip } from '@/features/admin/components/owner-filter'
import { adminTransactionsQuery } from '@/features/admin/queries'
import type {
  AdminTransaction,
  AdminTransactionFilters,
  TransactionType,
} from '@/features/admin/types'
import { useUrlFilters, urlDay } from '@/hooks/use-url-filters'
import { formatDateTime, isInvalidRange, localDayRange } from '@/lib/datetime'
import { formatIDR, formatSignedIDR } from '@/lib/money'
import { cn } from '@/lib/utils'
import { isUUID } from '@/lib/uuid'

const transactionLabel: Record<TransactionType, string> = {
  topup: 'Top-up Midtrans',
  topup_simulated: 'Top-up simulasi',
  transfer_in: 'Transfer masuk',
  transfer_out: 'Transfer keluar',
  payment_in: 'Pembayaran diterima',
  payment_out: 'Bayar invoice',
  refund_in: 'Refund diterima',
  refund_out: 'Refund dikembalikan',
}

const categories = [
  { value: 'all', label: 'Semua', types: [] },
  { value: 'topup', label: 'Top-up', types: ['topup', 'topup_simulated'] },
  { value: 'transfer', label: 'Transfer', types: ['transfer_in', 'transfer_out'] },
  { value: 'payment', label: 'Pembayaran', types: ['payment_in', 'payment_out'] },
  { value: 'refund', label: 'Refund', types: ['refund_in', 'refund_out'] },
] as const satisfies readonly { value: string; label: string; types: readonly TransactionType[] }[]

type Key = 'type' | 'wallet_id' | 'merchant_id' | 'from' | 'to'

/** Filter di URL: `?type=payment&merchant_id=…&from=2026-10-01` (tautan dari daftar akun). */
function useTransactionFilters() {
  const { get, update } = useUrlFilters<Key>()
  const category = categories.find((c) => c.value === get('type')) ?? categories[0]
  // ID tidak valid di URL diabaikan (backend akan menolak 400).
  const walletId = isUUID(get('wallet_id')) ? get('wallet_id') : ''
  const merchantId = walletId === '' && isUUID(get('merchant_id')) ? get('merchant_id') : ''
  const fromDay = urlDay(get('from'))
  const toDay = urlDay(get('to'))
  const filters: AdminTransactionFilters = {
    types: [...category.types],
    ...(walletId !== '' && { wallet_id: walletId }),
    ...(merchantId !== '' && { merchant_id: merchantId }),
    ...localDayRange(fromDay || undefined, toDay || undefined),
  }
  const active = category.value !== 'all' || walletId + merchantId + fromDay + toDay !== ''
  return { category: category.value, walletId, merchantId, fromDay, toDay, filters, active, update }
}

export function AdminTransactionList() {
  const f = useTransactionFilters()
  const invalidRange = isInvalidRange(f.fromDay, f.toDay)
  const query = useInfiniteQuery({
    ...adminTransactionsQuery(f.filters),
    enabled: !invalidRange,
    placeholderData: keepPreviousData,
  })
  const reset = () => {
    f.update({ type: '', wallet_id: '', merchant_id: '', from: '', to: '' })
  }
  const filterOwner = (tx: AdminTransaction) => {
    f.update(
      tx.owner.kind === 'wallet'
        ? { wallet_id: tx.owner.id, merchant_id: '' }
        : { merchant_id: tx.owner.id, wallet_id: '' },
    )
  }

  return (
    <section className="space-y-4">
      <div className="space-y-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-label="Jenis transaksi"
          className="flex-wrap justify-start"
          value={f.category}
          onValueChange={(value: string) => {
            f.update({ type: value === 'all' ? '' : value })
          }}
        >
          {categories.map((c) => (
            <ToggleGroupItem key={c.value} value={c.value}>
              {c.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="flex flex-wrap items-end gap-3">
          <DateRangeFields from={f.fromDay} to={f.toDay} onChange={f.update} />
          {f.walletId !== '' && (
            <OwnerFilterChip
              kind="wallet"
              id={f.walletId}
              onClear={() => {
                f.update({ wallet_id: '' })
              }}
            />
          )}
          {f.merchantId !== '' && (
            <OwnerFilterChip
              kind="merchant"
              id={f.merchantId}
              onClear={() => {
                f.update({ merchant_id: '' })
              }}
            />
          )}
          {f.active && (
            <Button variant="ghost" size="sm" onClick={reset}>
              Reset filter
            </Button>
          )}
        </div>
        {invalidRange && <InvalidRangeMessage />}
      </div>

      {!invalidRange && (
        <InfiniteList
          query={query}
          label="Daftar transaksi"
          errorTitle="Transaksi gagal dimuat"
          empty={
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ReceiptTextIcon />
                </EmptyMedia>
                <EmptyTitle>Tidak ada transaksi</EmptyTitle>
                <EmptyDescription>
                  {f.active
                    ? 'Tidak ada transaksi yang cocok dengan filter ini.'
                    : 'Ledger masih kosong.'}
                </EmptyDescription>
              </EmptyHeader>
              {f.active && (
                <EmptyContent>
                  <Button variant="outline" size="sm" onClick={reset}>
                    Reset filter
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          }
        >
          {(tx) => (
            <li key={tx.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <div className="min-w-0 flex-1 basis-56">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {transactionLabel[tx.type]}
                  <Badge variant="outline">
                    {tx.owner.kind === 'wallet' ? 'Wallet' : 'Merchant'}
                  </Badge>
                </p>
                <p className="text-xs text-muted-foreground">
                  <button
                    type="button"
                    className="break-all underline-offset-2 hover:underline"
                    title="Tampilkan transaksi pemilik ini saja"
                    onClick={() => {
                      filterOwner(tx)
                    }}
                  >
                    {tx.owner.email}
                  </button>{' '}
                  · <time dateTime={tx.created_at}>{formatDateTime(tx.created_at)}</time>
                </p>
              </div>
              <div className="text-right">
                <p
                  className={cn(
                    'text-sm font-semibold tabular-nums',
                    tx.direction === 'credit' && 'text-emerald-700 dark:text-emerald-400',
                  )}
                >
                  {formatSignedIDR(tx.amount, tx.direction)}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  Saldo {formatIDR(tx.balance_after)}
                </p>
              </div>
            </li>
          )}
        </InfiniteList>
      )}
    </section>
  )
}
