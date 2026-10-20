// Backend mengirim waktu UTC (RFC3339) dan menerima filter RFC3339 WAJIB dengan offset — zona
// waktu ditentukan klien, backend tidak berasumsi WIB. Semua tampilan memakai zona browser.

const dateTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso))
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Waktu lokal dengan offset, mis. `2026-10-01T00:00:00+07:00`. */
export function toRFC3339Local(d: Date): string {
  const offsetMin = -d.getTimezoneOffset()
  const sign = offsetMin >= 0 ? '+' : '-'
  const abs = Math.abs(offsetMin)
  return (
    `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  )
}

/** `YYYY-MM-DD` (nilai `<input type="date">`) → awal hari itu di zona lokal; `null` bila tidak valid. */
export function parseLocalDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!m) return null
  const [, y, mo, d] = m.map(Number) as [number, number, number, number]
  const date = new Date(y, mo - 1, d)
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d
    ? date
    : null
}

/** Rentang hari (`YYYY-MM-DD`, string sebanding urutan tanggal) terbalik: awal setelah akhir. */
export function isInvalidRange(fromDay: string, toDay: string): boolean {
  return fromDay !== '' && toDay !== '' && fromDay > toDay
}

/**
 * Rentang hari lokal untuk filter riwayat: `from` = awal hari pertama (inklusif),
 * `to` = awal hari SETELAH hari terakhir (eksklusif, sesuai backend).
 */
export function localDayRange(fromDay?: string, toDay?: string): { from?: string; to?: string } {
  const from = fromDay ? parseLocalDate(fromDay) : null
  const to = toDay ? parseLocalDate(toDay) : null
  if (to) to.setDate(to.getDate() + 1)
  return {
    ...(from && { from: toRFC3339Local(from) }),
    ...(to && { to: toRFC3339Local(to) }),
  }
}
