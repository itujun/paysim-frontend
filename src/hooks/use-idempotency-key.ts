import { useCallback, useRef } from 'react'

import { ErrorCode, isApiError } from '@/lib/api-error'

/**
 * Error yang hasilnya pasti dan tidak berubah bila diulang dengan key sama: 4xx selain
 * `409 IDEMPOTENCY_IN_PROGRESS` (request pertama masih jalan) dan `429` (belum diproses).
 * Backend memutar ulang 422 untuk key yang sama — setelah user memperbaiki kondisinya (isi
 * saldo, ganti tujuan), aksi ulang harus memakai key baru. 5xx/jaringan: hasil belum pasti,
 * key wajib dipertahankan (backstop `reference_id` di backend mencegah debit ganda).
 */
export function isFinalOutcome(err: unknown): boolean {
  return (
    isApiError(err) &&
    err.status >= 400 &&
    err.status < 500 &&
    err.status !== 429 &&
    !isApiError(err, ErrorCode.IdempotencyInProgress)
  )
}

/**
 * Idempotency-Key per aksi user. `keyFor(payload)` mengembalikan key yang sama selama payload
 * sama (retry setelah 409/429/503/jaringan putus) dan key baru begitu payload berubah — key lama +
 * payload beda ditolak backend (`422 IDEMPOTENCY_KEY_REUSED`). `reset()` setelah sukses: aksi
 * berikutnya dengan payload identik adalah aksi baru. `settle(err)` di `onError`: buang key bila
 * error-nya hasil final (lihat `isFinalOutcome`).
 */
export function useIdempotencyKey() {
  const current = useRef<{ payload: string; key: string } | null>(null)

  const keyFor = useCallback((payload: unknown): string => {
    const serialized = JSON.stringify(payload)
    if (current.current?.payload !== serialized) {
      current.current = { payload: serialized, key: crypto.randomUUID() }
    }
    return current.current.key
  }, [])

  const reset = useCallback(() => {
    current.current = null
  }, [])

  const settle = useCallback((err: unknown) => {
    if (isFinalOutcome(err)) current.current = null
  }, [])

  return { keyFor, reset, settle }
}
