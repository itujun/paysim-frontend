import type {
  LoginValues,
  RegisterMerchantValues,
  RegisterUserValues,
} from '@/features/auth/schemas'
import { authPost } from '@/lib/api-client'
import { ApiError } from '@/lib/api-error'
import { applySessionResponse, clearSession, getSession, refreshSession } from '@/lib/auth'
import type { Session, SessionResponse, User } from '@/lib/auth'

export interface MerchantRegistration {
  user: User
  merchant: { id: string; business_name: string; callback_url: string; balance: string }
  /** Plaintext, hanya muncul sekali di respons register (server menyimpan hash-nya). */
  api_key: string
  /** Kunci HMAC verifikasi webhook (`PaySim-Signature`); sekali tampil, bisa di-rotate di dashboard. */
  webhook_secret: string
}

/** Login → sesi tersimpan; redirect ditangani guard `PublicOnly`. */
export async function login({ email, password }: LoginValues): Promise<Session> {
  const body = await authPost<SessionResponse>('/api/auth/login', { email, password })
  return applySessionResponse(body)
}

export function registerUser({ email, password }: RegisterUserValues): Promise<User> {
  return authPost<User>('/api/auth/register', { email, password })
}

export function registerMerchant(v: RegisterMerchantValues): Promise<MerchantRegistration> {
  return authPost<MerchantRegistration>('/api/auth/register/merchant', {
    email: v.email,
    password: v.password,
    business_name: v.businessName,
    callback_url: v.callbackUrl,
  })
}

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
