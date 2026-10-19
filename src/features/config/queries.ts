import { queryOptions, useQuery } from '@tanstack/react-query'

import { getAppConfig } from '@/features/config/api'

export const configKeys = { all: ['config'] as const }

/** Konfigurasi tidak berubah selama sesi (berubah hanya saat deploy) → cukup sekali dimuat. */
export const appConfigQuery = () =>
  queryOptions({
    queryKey: configKeys.all,
    queryFn: ({ signal }) => getAppConfig(signal),
    staleTime: Infinity,
  })

/** `true` hanya bila backend memastikan route simulasi aktif; gagal/memuat = disembunyikan. */
export function useSimulatedTopupEnabled(): boolean {
  const { data } = useQuery(appConfigQuery())
  return data?.features.simulated_topup === true
}
