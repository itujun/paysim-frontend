/**
 * Pindah ke halaman di luar SPA (mis. halaman pembayaran Midtrans). Hanya https — URL berasal
 * dari backend, tetapi skema lain (`javascript:`) tidak boleh pernah dijalankan.
 */
export function redirectTo(url: string): void {
  const target = new URL(url)
  if (target.protocol !== 'https:') throw new Error(`redirect ditolak: skema ${target.protocol}`)
  window.location.assign(target.href)
}
