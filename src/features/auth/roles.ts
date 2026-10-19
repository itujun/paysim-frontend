import type { Role } from '@/lib/auth'

/** Halaman awal tiap role — tujuan setelah login dan dari `/`. */
export const roleHome: Record<Role, string> = {
  user: '/user',
  merchant: '/merchant',
  admin: '/admin',
}

/**
 * Area halaman tiap role: tujuan "kembali ke halaman asal" setelah login hanya diizinkan di sini.
 * `/pay/:id` = halaman bayar invoice (tujuan `checkout_url` dari merchant), milik role user.
 */
export const roleAreas: Record<Role, readonly string[]> = {
  user: ['/user', '/pay'],
  merchant: ['/merchant'],
  admin: ['/admin'],
}

export const roleLabel: Record<Role, string> = {
  user: 'Pengguna',
  merchant: 'Merchant',
  admin: 'Admin',
}
