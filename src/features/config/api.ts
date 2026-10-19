import { apiGet } from '@/lib/api-client'

/** `GET /api/config` — sinyal fitur publik dari backend (nilai sama dengan pendaftaran route). */
export interface AppConfig {
  features: { simulated_topup: boolean }
}

export function getAppConfig(signal?: AbortSignal): Promise<AppConfig> {
  return apiGet<AppConfig>('/api/config', { signal })
}
