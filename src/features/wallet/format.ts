/**
 * Wallet ID dipersingkat untuk tampilan (versi lengkap tetap disalin/di `title`).
 * UUIDv7 diawali timestamp — wallet yang dibuat berdekatan berbagi awalan — jadi yang
 * ditonjolkan bagian akhir (acak): `01a1…0000beef`.
 */
export function shortWalletId(id: string): string {
  return `${id.slice(0, 4)}…${id.slice(-8)}`
}
