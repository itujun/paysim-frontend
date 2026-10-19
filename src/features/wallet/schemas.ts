import { z } from 'zod'

import type { Money } from '@/lib/money'
import { isUUID } from '@/lib/uuid'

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

// Transfer: cermin `validateTransfer` (`internal/usecase/wallet/transfer.go`: amount > 0, tujuan
// terisi) + `domain.ParseMoney` (maks 2 digit sen, bagian bulat ≤ 16 digit = `MaxMoney`).
// Tanpa batas minimum/maksimum nominal selain itu — beda dengan top-up, sen boleh.
const MAX_MONEY_INT_DIGITS = 16

/**
 * Input nominal gaya Indonesia: `25000`, `25.000`, `25000,5`, `25.000,50`. Titik hanya pemisah
 * ribuan (`25000.50` ditolak, bukan terbaca 2,5 juta). Hasil = string desimal 2 digit untuk
 * backend (`"25000.50"`) tanpa melewati float.
 */
export const transferAmountSchema = z
  .string()
  .trim()
  .min(1, { message: 'Nominal wajib diisi', abort: true })
  .refine((s) => /^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(s), {
    message: 'Format nominal tidak valid, contoh: 25000 atau 25.000,50 (koma untuk sen)',
    abort: true,
  })
  .transform((s) => {
    const [int = '', frac = ''] = s.replaceAll('.', '').split(',')
    return { int: int.replace(/^0+(?=\d)/, ''), frac: frac.padEnd(2, '0') }
  })
  .refine((n) => n.int.length <= MAX_MONEY_INT_DIGITS, {
    message: 'Nominal melebihi batas maksimum',
    abort: true,
  })
  .refine((n) => /[1-9]/.test(n.int + n.frac), 'Nominal harus lebih dari 0')
  .transform((n) => `${n.int}.${n.frac}` as Money)

/** Wallet ID tujuan = UUID (bukan UUID → backend `400 BAD_REQUEST` saat bind JSON). */
export const walletIdSchema = z
  .string()
  .trim()
  .min(1, { message: 'Nomor wallet tujuan wajib diisi', abort: true })
  .toLowerCase()
  .refine(isUUID, 'Nomor wallet tidak valid — salin dari dashboard penerima')

export const transferSchema = z.object({
  to_wallet_id: walletIdSchema,
  amount: transferAmountSchema,
})

export type TransferInput = z.input<typeof transferSchema>
export type TransferValues = z.output<typeof transferSchema>
