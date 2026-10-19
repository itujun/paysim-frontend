import { QueryClient } from '@tanstack/react-query'

import { isApiError } from '@/lib/api-error'

const MAX_QUERY_RETRIES = 2
/** Retry-After lebih lama dari ini tidak ditunggu otomatis — UI yang menampilkan hitung mundur. */
const MAX_AUTO_RETRY_AFTER_S = 10

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Hanya kegagalan sementara (jaringan/429/503) yang diulang; 4xx lain tidak akan berubah.
        retry: (failureCount, err) =>
          failureCount < MAX_QUERY_RETRIES &&
          isApiError(err) &&
          err.retryable &&
          (err.retryAfter ?? 0) <= MAX_AUTO_RETRY_AFTER_S,
        retryDelay: (attempt, err) =>
          isApiError(err) && err.retryAfter !== null
            ? err.retryAfter * 1000
            : Math.min(1000 * 2 ** attempt, 8000),
      },
      // Mutasi tidak pernah diulang otomatis: retry mutasi uang harus sadar Idempotency-Key.
      mutations: { retry: false },
    },
  })
}
