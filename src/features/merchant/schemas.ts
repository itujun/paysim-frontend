import { z } from 'zod'

import {
  callbackUrlSchema,
  isHttpUrl,
  MAX_CALLBACK_URL_LEN,
  runeCount,
} from '@/features/auth/schemas'
import { transferAmountSchema } from '@/features/wallet/schemas'

// Cermin `validateCreate` di backend `internal/usecase/payment/service.go` (+ `domain.MaxPaymentDescriptionLen`,
// `MinPaymentTTL`/`MaxPaymentTTL`) — ubah keduanya bersamaan.
export const MAX_DESCRIPTION_LEN = 255

/** Pilihan masa berlaku invoice (detik). Rentang backend: 300–604800, default 24 jam. */
export const EXPIRY_OPTIONS = [
  { value: '900', label: '15 menit' },
  { value: '3600', label: '1 jam' },
  { value: '86400', label: '24 jam' },
  { value: '259200', label: '3 hari' },
  { value: '604800', label: '7 hari' },
] as const

export const DEFAULT_EXPIRY = '86400'

export const createPaymentSchema = z.object({
  // Aturan nominal sama dengan transfer: > 0, maks. 2 digit sen, gaya Indonesia (25.000,50).
  amount: transferAmountSchema,
  description: z
    .string()
    .trim()
    .refine(
      (s) => runeCount(s) <= MAX_DESCRIPTION_LEN,
      `Deskripsi maksimal ${MAX_DESCRIPTION_LEN} karakter`,
    ),
  // Kosong = callback default merchant. Aturan isi = register merchant (paket callbackurl backend).
  callbackUrl: z
    .string()
    .trim()
    .refine(
      (s) => s === '' || (s.length <= MAX_CALLBACK_URL_LEN && isHttpUrl(s)),
      'Harus URL http(s) lengkap, atau kosongkan untuk memakai callback default',
    ),
  // Tetap string di form (nilai ToggleGroup); dikonversi ke detik (number) di api.ts.
  expiresIn: z.enum(EXPIRY_OPTIONS.map((o) => o.value) as [string, ...string[]]),
})

/** Ubah callback default (dashboard) — aturan sama dengan register merchant. */
export const callbackUrlFormSchema = z.object({ callbackUrl: callbackUrlSchema })

export type CallbackUrlValues = z.output<typeof callbackUrlFormSchema>

export type CreatePaymentInput = z.input<typeof createPaymentSchema>
export type CreatePaymentValues = z.output<typeof createPaymentSchema>
