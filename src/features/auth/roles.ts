import type { Role } from '@/lib/auth'

/** Halaman awal tiap role — tujuan setelah login dan dari `/`. */
export const roleHome: Record<Role, string> = {
  user: '/user',
  merchant: '/merchant',
  admin: '/admin',
}

export const roleLabel: Record<Role, string> = {
  user: 'Pengguna',
  merchant: 'Merchant',
  admin: 'Admin',
}
