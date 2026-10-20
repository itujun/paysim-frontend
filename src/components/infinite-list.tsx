import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { QueryError } from '@/components/query-error'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { ListResult } from '@/lib/api-client'
import { cn } from '@/lib/utils'

interface InfiniteListProps<T> {
  query: UseInfiniteQueryResult<InfiniteData<ListResult<T>>>
  /** aria-label daftar (mis. "Daftar akun"). */
  label: string
  errorTitle: string
  /** Tampilan saat kosong (komponen Empty). */
  empty: ReactNode
  /** Satu `<li>` per item. */
  children: (item: T) => ReactNode
  skeleton?: ReactNode
}

/**
 * Daftar keyset (cursor) dengan status lengkap: memuat, gagal (dengan coba lagi), kosong, isi,
 * halaman berikutnya gagal, dan "Muat lebih banyak". Data lama (placeholder saat filter berganti)
 * ditampilkan redup sampai hasil baru datang.
 */
export function InfiniteList<T>({
  query,
  label,
  errorTitle,
  empty,
  children,
  skeleton,
}: InfiniteListProps<T>) {
  const items = query.data?.pages.flatMap((p) => p.data) ?? []

  if (query.isPending) {
    return (
      skeleton ?? (
        <div className="space-y-3" aria-busy="true" aria-label={`Memuat ${label.toLowerCase()}`}>
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      )
    )
  }
  if (query.isError && items.length === 0) {
    return (
      <QueryError
        title={errorTitle}
        error={query.error}
        onRetry={() => {
          void query.refetch()
        }}
      />
    )
  }
  if (items.length === 0) return empty

  return (
    <div className="space-y-3">
      <ul
        aria-label={label}
        aria-busy={query.isPlaceholderData}
        className={cn('divide-y', query.isPlaceholderData && 'opacity-60')}
      >
        {items.map(children)}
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
  )
}
