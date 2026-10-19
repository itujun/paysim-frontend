import type { QueryClient } from '@tanstack/react-query'

import { authQueryKey } from '@/features/auth/use-session'
import { getSession, subscribeSession } from '@/lib/auth'

/**
 * Data server milik user lama tidak boleh terlihat oleh user berikutnya di browser yang sama:
 * cache TanStack Query dibuang setiap kali sesi berakhir atau berganti user.
 * Rotasi token (user sama) tidak membuang cache.
 */
export function bindSessionToCache(queryClient: QueryClient): () => void {
  let userId = getSession()?.user.id ?? null
  return subscribeSession(() => {
    const next = getSession()?.user.id ?? null
    if (next === userId) return
    const hadUser = userId !== null
    userId = next
    if (hadUser) {
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== authQueryKey[0] })
    }
  })
}
