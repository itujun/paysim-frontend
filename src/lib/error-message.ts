import { ErrorCode, isApiError } from '@/lib/api-error'

// Pesan untuk user. Backend sudah berbahasa Indonesia; yang dipetakan di sini hanya kode yang
// pesannya perlu lebih ramah / ditindaklanjuti, sisanya memakai pesan backend.
const friendly: Partial<Record<string, string>> = {
  [ErrorCode.InvalidCredentials]: 'Email atau password salah.',
  [ErrorCode.AccountInactive]: 'Akun ini dinonaktifkan. Hubungi admin.',
  [ErrorCode.EmailAlreadyExists]: 'Email sudah terdaftar.',
  [ErrorCode.RateLimited]: 'Terlalu banyak percobaan. Coba lagi sebentar lagi.',
  [ErrorCode.Network]: 'Tidak dapat terhubung ke server. Periksa koneksi kamu.',
  [ErrorCode.Unavailable]: 'Server sedang sibuk. Coba lagi sebentar lagi.',
  [ErrorCode.Internal]: 'Terjadi kesalahan pada server. Coba lagi nanti.',
  [ErrorCode.PaymentGatewayError]: 'Midtrans sedang tidak dapat dihubungi. Coba lagi nanti.',
  [ErrorCode.IdempotencyInProgress]: 'Permintaan sebelumnya masih diproses. Coba lagi sebentar.',
}

export interface FieldIssue {
  /** Nama field versi backend (snake_case), mis. `business_name`. */
  field: string
  message: string
}

/** `400 VALIDATION_ERROR` dari backend berformat `"field: pesan"`. */
export function validationIssue(err: unknown): FieldIssue | null {
  if (!isApiError(err, ErrorCode.Validation)) return null
  const sep = err.message.indexOf(': ')
  if (sep <= 0) return null
  const message = err.message.slice(sep + 2)
  return {
    field: err.message.slice(0, sep),
    message: message.charAt(0).toUpperCase() + message.slice(1),
  }
}

export function errorMessage(err: unknown): string {
  if (!isApiError(err)) return 'Terjadi kesalahan tak terduga.'
  const issue = validationIssue(err)
  if (issue) return issue.message
  return friendly[err.code] ?? err.message
}
