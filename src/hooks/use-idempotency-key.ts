import { useCallback, useRef } from 'react'

/**
 * Idempotency-Key per aksi user. `keyFor(payload)` mengembalikan key yang sama selama payload
 * sama (retry setelah 409/429/503/jaringan putus) dan key baru begitu payload berubah — key lama +
 * payload beda ditolak backend (`422 IDEMPOTENCY_KEY_REUSED`). `reset()` setelah sukses: aksi
 * berikutnya dengan payload identik adalah aksi baru.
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

  return { keyFor, reset }
}
