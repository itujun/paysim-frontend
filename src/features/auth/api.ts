import { authPost } from '@/lib/api-client'
import { ApiError } from '@/lib/api-error'
import { clearSession, getSession, refreshSession } from '@/lib/auth'
import type { Session } from '@/lib/auth'

/**
 * Pulihkan sesi saat aplikasi dimuat (reload/tab baru): access token hanya di memori,
 * jadi satu-satunya jalan adalah refresh memakai cookie HttpOnly.
 * `null` = tidak ada sesi (401/403); kegagalan sementara dilempar agar UI menawarkan coba lagi
 * — bukan mengusir user ke halaman login padahal cookie-nya masih sah.
 */
export async function restoreSession(): Promise<Session | null> {
  const current = getSession()
  if (current !== null) return current
  try {
    return await refreshSession()
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) return null
    throw err
  }
}

/**
 * Cabut sesi di server lalu hapus sesi lokal. Gagal (500/503/jaringan) → sesi lokal
 * TIDAK dihapus: server belum mencabut, cookie tetap ada, user bisa mengulang.
 */
export async function logout(): Promise<void> {
  await authPost('/api/auth/logout')
  clearSession()
}
