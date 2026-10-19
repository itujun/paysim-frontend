import { useQuery } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

import { restoreSession } from '@/features/auth/api'
import { getSession, subscribeSession } from '@/lib/auth'
import type { Session } from '@/lib/auth'

/** Prefix key query auth — tidak ikut dibersihkan saat sesi berganti (lihat `bindSessionToCache`). */
export const authQueryKey = ['auth'] as const

/** Sesi saat ini (re-render saat login/refresh/logout/sesi mati). */
export function useSession(): Session | null {
  return useSyncExternalStore(subscribeSession, getSession)
}

/**
 * Pemulihan sesi sekali per muat aplikasi. Semua guard berbagi query yang sama, dan refresh
 * single-flight menjaga StrictMode (efek ganda) tidak memicu dua refresh.
 */
export function useSessionRestore() {
  return useQuery({
    queryKey: [...authQueryKey, 'restore'],
    queryFn: restoreSession,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
