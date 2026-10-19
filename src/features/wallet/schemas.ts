import { z } from 'zod'

import type { Money } from '@/lib/money'

// Cermin `validateTopupAmount` di backend `internal/usecase/wallet/topup.go` (konstanta
// MinTopupAmount/MaxTopupAmount) — ubah keduanya bersamaan. Midtrans menolak sen untuk IDR,
// jadi top-up selalu rupiah utuh (berlaku juga untuk simulasi).
export const MIN_TOPUP_RUPIAH = 10_000
export const MAX_TOPUP_RUPIAH = 10_000_000

/** Pilihan cepat nominal di form top-up. */
export const TOPUP_PRESETS = [50_000, 100_000, 250_000, 500_000] as const

/**
 * Input nominal rupiah utuh: `50000` atau dengan titik pemisah ribuan `50.000`. Titik di posisi
 * lain ditolak (bukan diabaikan) — `50000.50` gaya desimal Inggris tidak boleh terbaca 5 juta.
 * Hasil = string desimal untuk backend (`"50000"`) tanpa melewati float.
 */
export const rupiahAmountSchema = z
  .string()
  .trim()
  .min(1, { message: 'Nominal wajib diisi', abort: true })
  .refine((s) => !s.includes(','), { message: 'Top-up harus rupiah utuh (tanpa sen)', abort: true })
  .refine((s) => /^\d+$/.test(s) || /^\d{1,3}(\.\d{3})+$/.test(s), {
    message: 'Format nominal tidak valid, contoh: 50000 atau 50.000',
    abort: true,
  })
  .transform((s) => s.replaceAll('.', '').replace(/^0+(?=\d)/, ''))
  .refine(
    // > 9 digit pasti di atas batas maksimum; dicek dulu agar Number() tetap eksak.
    (s) => s.length <= 9 && Number(s) >= MIN_TOPUP_RUPIAH && Number(s) <= MAX_TOPUP_RUPIAH,
    'Nominal minimal Rp 10.000 dan maksimal Rp 10.000.000',
  )
  .transform((s) => s as Money)

export const topupSchema = z.object({ amount: rupiahAmountSchema })

export type TopupInput = z.input<typeof topupSchema>
export type TopupValues = z.output<typeof topupSchema>
