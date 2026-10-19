/**
 * Uang dari backend = string desimal 2 digit (`"150000.05"`). Diformat langsung dari string:
 * `Intl.NumberFormat.format` memperlakukan string numerik sebagai desimal eksak, jadi nilai
 * > 2^53 atau sen tidak pernah lewat float. Jangan `parseFloat` untuk aritmetika.
 */
export type Money = `${number}`

const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 2,
  trailingZeroDisplay: 'stripIfInteger',
})

/** `"150000.50"` → `"Rp 150.000,50"`, `"150000.00"` → `"Rp 150.000"`. */
export function formatIDR(amount: Money): string {
  return idr.format(amount)
}

/** Dengan tanda arah untuk riwayat: `+Rp 50.000` / `−Rp 50.000`. */
export function formatSignedIDR(amount: Money, direction: 'credit' | 'debit'): string {
  return `${direction === 'credit' ? '+' : '−'}${formatIDR(amount)}`
}

/** Nominal rupiah utuh dari konstanta number (batas/preset) — bukan untuk data dari server. */
export function formatRupiah(rupiah: number): string {
  return idr.format(rupiah)
}
