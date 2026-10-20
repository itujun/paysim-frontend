import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { ReceiptTextIcon } from 'lucide-react'
import { DateRangeFields, InvalidRangeMessage } from '@/components/date-range-fields'
import { InfiniteList } from '@/components/infinite-list'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { TransactionItem } from '@/features/wallet/components/transaction-item'
import { transactionsQuery } from '@/features/wallet/queries'
import type { TransactionFilters, WalletTransactionType } from '@/features/wallet/types'
import { useUrlFilters, urlDay } from '@/hooks/use-url-filters'
import { isInvalidRange, localDayRange } from '@/lib/datetime'

const categories = [
  { value: 'all', label: 'Semua', types: [] },
  { value: 'topup', label: 'Top-up', types: ['topup', 'topup_simulated'] },
  { value: 'transfer_in', label: 'Transfer masuk', types: ['transfer_in'] },
  { value: 'transfer_out', label: 'Transfer keluar', types: ['transfer_out'] },
  { value: 'payment', label: 'Pembayaran', types: ['payment_out'] },
  { value: 'refund', label: 'Refund', types: ['refund_in'] },
] as const satisfies readonly {
  value: string
  label: string
  types: readonly WalletTransactionType[]
}[]

type Category = (typeof categories)[number]['value']

/** Filter di URL (`?type=topup&from=2026-10-01&to=2026-10-19`). */
function useHistoryFilters() {
  const { get, update } = useUrlFilters<'type' | 'from' | 'to'>()
  const category = categories.find((c) => c.value === get('type')) ?? categories[0]
  const fromDay = urlDay(get('from'))
  const toDay = urlDay(get('to'))

  const filters: TransactionFilters = {
    types: [...category.types],
    ...localDayRange(fromDay || undefined, toDay || undefined),
  }
  const active = category.value !== 'all' || fromDay !== '' || toDay !== ''
  return { category: category.value, fromDay, toDay, filters, active, update }
}

export function TransactionHistory() {
  const { category, fromDay, toDay, filters, active, update } = useHistoryFilters()
  const invalidRange = isInvalidRange(fromDay, toDay)
  const query = useInfiniteQuery({
    ...transactionsQuery(filters),
    enabled: !invalidRange,
    // Saat filter berganti, daftar lama tetap tampil (redup) sampai hasil baru datang.
    placeholderData: keepPreviousData,
  })
  const reset = () => {
    update({ type: '', from: '', to: '' })
  }

  return (
    <section aria-labelledby="history-title" className="space-y-4">
      <h2 id="history-title" className="font-heading text-lg font-semibold">
        Riwayat transaksi
      </h2>

      <div className="space-y-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-label="Jenis transaksi"
          className="flex-wrap justify-start"
          value={category}
          onValueChange={(value: Category | '') => {
            // Klik ulang item aktif mengirim '' → anggap "Semua".
            update({ type: value === 'all' ? '' : value })
          }}
        >
          {categories.map((c) => (
            <ToggleGroupItem key={c.value} value={c.value}>
              {c.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <div className="flex flex-wrap items-end gap-3">
          <DateRangeFields from={fromDay} to={toDay} onChange={update} />
          {active && (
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
          errorTitle="Riwayat gagal dimuat"
          skeleton={
            <ul aria-label="Memuat riwayat" className="divide-y">
              {Array.from({ length: 4 }, (_, i) => (
                <li key={i} className="flex items-center gap-3 py-3">
                  <Skeleton className="size-9 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-4 w-24" />
                </li>
              ))}
            </ul>
          }
          empty={
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ReceiptTextIcon />
                </EmptyMedia>
                <EmptyTitle>{active ? 'Tidak ada transaksi' : 'Belum ada transaksi'}</EmptyTitle>
                <EmptyDescription>
                  {active
                    ? 'Tidak ada transaksi yang cocok dengan filter ini.'
                    : 'Transaksi top-up dan transfer akan muncul di sini.'}
                </EmptyDescription>
              </EmptyHeader>
              {active && (
                <EmptyContent>
                  <Button variant="outline" size="sm" onClick={reset}>
                    Reset filter
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          }
        >
          {(tx) => <TransactionItem key={tx.id} tx={tx} />}
        </InfiniteList>
      )}
    </section>
  )
}
