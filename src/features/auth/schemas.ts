import { z } from 'zod'

// Cermin aturan backend `internal/usecase/auth/validation.go` — ubah keduanya bersamaan.
// Panjang dihitung per code point (setara utf8.RuneCountInString di Go), bukan .length UTF-16.
export const MAX_EMAIL_LEN = 254
export const MIN_PASSWORD_LEN = 8
export const MAX_PASSWORD_LEN = 128
export const MAX_BUSINESS_NAME_LEN = 100
export const MAX_CALLBACK_URL_LEN = 2048

// Sengaja per code point (bukan grapheme): harus sama dengan hitungan rune di backend Go.
// eslint-disable-next-line @typescript-eslint/no-misused-spread
export const runeCount = (s: string) => [...s].length

/** Dinormalisasi seperti `domain.NormalizeEmail` (trim + lowercase). */
const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Email wajib diisi')
  .max(MAX_EMAIL_LEN, 'Email terlalu panjang')
  .pipe(z.email('Format email tidak valid'))

/** Password baru: 8–128 karakter, minimal satu huruf dan satu angka (unicode.IsLetter / IsDigit). */
const newPasswordSchema = z
  .string()
  .min(1, { message: 'Password wajib diisi', abort: true })
  .refine(
    (s) => runeCount(s) >= MIN_PASSWORD_LEN && runeCount(s) <= MAX_PASSWORD_LEN,
    `Password harus ${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter`,
  )
  .refine((s) => /\p{L}/u.test(s) && /\p{Nd}/u.test(s), 'Password harus mengandung huruf dan angka')

/** URL absolut http/https dengan host, tanpa user:password (di production backend mewajibkan https). */
export function isHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    return (
      (u.protocol === 'http:' || u.protocol === 'https:') &&
      u.hostname !== '' &&
      u.username === '' &&
      u.password === ''
    )
  } catch {
    return false
  }
}

/** Callback URL webhook merchant (wajib) — register & ubah callback di dashboard. */
export const callbackUrlSchema = z
  .string()
  .trim()
  .min(1, 'Callback URL wajib diisi')
  .max(MAX_CALLBACK_URL_LEN, 'Callback URL terlalu panjang')
  .refine(isHttpUrl, 'Harus URL http(s) lengkap, mis. https://tokoku.id/webhooks/paysim')

export const loginSchema = z.object({
  email: emailSchema,
  // Login tidak membocorkan aturan password: cukup wajib diisi (backend sama).
  password: z.string().min(1, 'Password wajib diisi'),
})

const accountFields = {
  email: emailSchema,
  password: newPasswordSchema,
  confirmPassword: z.string(),
}

const passwordsMatch = {
  check: (v: { password: string; confirmPassword: string }) => v.password === v.confirmPassword,
  params: { message: 'Konfirmasi password tidak sama', path: ['confirmPassword'] },
}

export const registerUserSchema = z
  .object(accountFields)
  .refine(passwordsMatch.check, passwordsMatch.params)

export const registerMerchantSchema = z
  .object({
    ...accountFields,
    businessName: z
      .string()
      .trim()
      .min(1, 'Nama bisnis wajib diisi')
      .refine(
        (s) => runeCount(s) <= MAX_BUSINESS_NAME_LEN,
        `Nama bisnis maksimal ${MAX_BUSINESS_NAME_LEN} karakter`,
      ),
    callbackUrl: callbackUrlSchema,
  })
  .refine(passwordsMatch.check, passwordsMatch.params)

export type LoginValues = z.output<typeof loginSchema>
export type RegisterUserValues = z.output<typeof registerUserSchema>
export type RegisterMerchantValues = z.output<typeof registerMerchantSchema>
