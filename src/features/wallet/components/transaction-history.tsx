import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { ReceiptTextIcon } from 'lucide-react'
import { useId } from 'react'
import { useSearchParams } from 'react-router'

import { QueryError } from '@/components/query-error'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { TransactionItem } from '@/features/wallet/components/transaction-item'
import { transactionsQuery } from '@/features/wallet/queries'
import type { TransactionFilters, WalletTransactionType } from '@/features/wallet/types'
import { localDayRange, parseLocalDate } from '@/lib/datetime'
import { cn } from '@/lib/utils'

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

/** Filter tersimpan di URL (`?type=topup&from=2026-10-01&to=2026-10-19`): bisa dibagikan & tombol back bekerja. */
function useHistoryFilters() {
  const [params, setParams] = useSearchParams()
  const category = categories.find((c) => c.value === params.get('type')) ?? categories[0]
  // Tanggal tidak valid di URL (diketik manual) diabaikan.
  const fromDay = parseLocalDate(params.get('from') ?? '') ? (params.get('from') ?? '') : ''
  const toDay = parseLocalDate(params.get('to') ?? '') ? (params.get('to') ?? '') : ''
  const invalidRange = fromDay !== '' && toDay !== '' && fromDay > toDay

  const filters: TransactionFilters = {
    types: [...category.types],
    ...localDayRange(fromDay || undefined, toDay || undefined),
  }

  function update(patch: Partial<Record<'type' | 'from' | 'to', string>>) {
    // Ganti filter = query baru dari halaman pertama (cursor lama tidak berlaku).
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [key, value] of Object.entries(patch)) {
          if (value === '' || (key === 'type' && value === 'all')) next.delete(key)
          else next.set(key, value)
        }
        return next
      },
      { replace: true },
    )
  }

  const active = category.value !== 'all' || fromDay !== '' || toDay !== ''
  return { category: category.value, fromDay, toDay, invalidRange, filters, active, update }
}

export function TransactionHistory() {
  const { category, fromDay, toDay, invalidRange, filters, active, update } = useHistoryFilters()
  const query = useInfiniteQuery({
    ...transactionsQuery(filters),
    enabled: !invalidRange,
    // Saat filter berganti, daftar lama tetap tampil (redup) sampai hasil baru datang.
    placeholderData: keepPreviousData,
  })
  const items = query.data?.pages.flatMap((p) => p.data) ?? []
  const fromId = useId()
  const toId = useId()
  const reset = () => {
    update({ type: 'all', from: '', to: '' })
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
            update({ type: value === '' ? 'all' : value })
          }}
        >
          {categories.map((c) => (
            <ToggleGroupItem key={c.value} value={c.value}>
              {c.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <div className="flex flex-wrap items-end gap-3">
          <Field className="w-auto" data-invalid={invalidRange}>
            <FieldLabel htmlFor={fromId}>Dari tanggal</FieldLabel>
            <Input
              id={fromId}
              type="date"
              value={fromDay}
              aria-invalid={invalidRange}
              onChange={(e) => {
                update({ from: e.target.value })
              }}
            />
          </Field>
          <Field className="w-auto" data-invalid={invalidRange}>
            <FieldLabel htmlFor={toId}>Sampai tanggal</FieldLabel>
            <Input
              id={toId}
              type="date"
              value={toDay}
              aria-invalid={invalidRange}
              onChange={(e) => {
                update({ to: e.target.value })
              }}
            />
          </Field>
          {active && (
            <Button variant="ghost" size="sm" onClick={reset}>
              Reset filter
            </Button>
          )}
        </div>
        {invalidRange && <FieldError>Tanggal awal tidak boleh setelah tanggal akhir.</FieldError>}
      </div>

      {invalidRange ? null : query.isPending ? (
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
      ) : query.isError && items.length === 0 ? (
        <QueryError
          title="Riwayat gagal dimuat"
          error={query.error}
          onRetry={() => {
            void query.refetch()
          }}
        />
      ) : items.length === 0 ? (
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
      ) : (
        <div className="space-y-3">
          <ul
            aria-label="Daftar transaksi"
            aria-busy={query.isPlaceholderData}
            className={cn('divide-y', query.isPlaceholderData && 'opacity-60')}
          >
            {items.map((tx) => (
              <TransactionItem key={tx.id} tx={tx} />
            ))}
          </ul>
          {query.isFetchNextPageError && (
            <QueryError
              title="Halaman berikutnya gagal dimuat"
              error={query.error}
              onRetry={() => {
                void query.fetchNextPage()
              }}
            />
          )}
          {query.hasNextPage && !query.isFetchNextPageError && (
            <Button
              variant="outline"
              className="w-full"
              disabled={query.isFetchingNextPage}
              onClick={() => {
                void query.fetchNextPage()
              }}
            >
              {query.isFetchingNextPage ? 'Memuat…' : 'Muat lebih banyak'}
            </Button>
          )}
        </div>
      )}
    </section>
  )
}
