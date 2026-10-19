import { describe, expect, it } from 'vitest'

import { loginSchema, registerMerchantSchema, registerUserSchema } from '@/features/auth/schemas'

// Kasus batas yang sama dengan backend `internal/usecase/auth/validation.go`.

const valid = { email: 'budi@paysim.id', password: 'rahasia123', confirmPassword: 'rahasia123' }
const merchant = { ...valid, businessName: 'Toko Budi', callbackUrl: 'https://toko.id/hook' }

function firstIssue(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.success ? null : (result.error?.issues[0]?.message ?? null)
}

describe('registerUserSchema', () => {
  it('menormalisasi email seperti domain.NormalizeEmail', () => {
    const out = registerUserSchema.parse({ ...valid, email: '  Budi@PaySim.ID ' })
    expect(out.email).toBe('budi@paysim.id')
  })

  it.each([
    ['7 karakter', 'abcdef1', false],
    ['8 karakter', 'abcdefg1', true],
    ['128 karakter', `${'a'.repeat(127)}1`, true],
    ['129 karakter', `${'a'.repeat(128)}1`, false],
    // 8 rune / 16 code unit UTF-16 — panjang dihitung per rune seperti Go.
    ['huruf beraksen multi-byte', 'éééééé1é', true],
    ['emoji dihitung 1 rune', `${'😀'.repeat(126)}a1`, true],
    ['tanpa angka', 'abcdefgh', false],
    ['tanpa huruf', '12345678', false],
    ['digit unicode (Nd) dihitung angka', 'abcdefg٣', true],
  ])('password %s → valid=%s', (_, password, ok) => {
    const result = registerUserSchema.safeParse({ ...valid, password, confirmPassword: password })
    expect(result.success).toBe(ok)
  })

  it('password kosong → satu pesan "wajib diisi" saja', () => {
    const result = registerUserSchema.safeParse({ ...valid, password: '', confirmPassword: '' })
    expect(result.error?.issues.map((i) => i.message)).toEqual(['Password wajib diisi'])
  })

  it('password tidak di-trim (spasi bagian dari password)', () => {
    const out = registerUserSchema.parse({
      ...valid,
      password: ' abcdef1 ',
      confirmPassword: ' abcdef1 ',
    })
    expect(out.password).toBe(' abcdef1 ')
  })

  it('konfirmasi beda → error di confirmPassword', () => {
    const result = registerUserSchema.safeParse({ ...valid, confirmPassword: 'lain12345' })
    expect(result.error?.issues[0]?.path).toEqual(['confirmPassword'])
  })

  it.each([
    ['', 'Email wajib diisi'],
    ['bukan-email', 'Format email tidak valid'],
    [`${'a'.repeat(250)}@x.id`, 'Email terlalu panjang'],
  ])('email %j → %s', (email, message) => {
    expect(firstIssue(registerUserSchema.safeParse({ ...valid, email }))).toBe(message)
  })
})

describe('registerMerchantSchema', () => {
  it.each([
    ['https', 'https://toko.id/hook', true],
    ['http (production ditolak backend)', 'http://localhost:9000/hook', true],
    ['spasi di tepi di-trim', '  https://toko.id/hook  ', true],
    ['ftp', 'ftp://toko.id/hook', false],
    ['relatif', '/hook', false],
    ['dengan user:password', 'https://a:b@toko.id/hook', false],
    ['dengan username saja', 'https://a@toko.id/hook', false],
    ['kosong', '', false],
  ])('callback %s → valid=%s', (_, callbackUrl, ok) => {
    expect(registerMerchantSchema.safeParse({ ...merchant, callbackUrl }).success).toBe(ok)
  })

  it.each([
    ['100 karakter', 'a'.repeat(100), true],
    ['101 karakter', 'a'.repeat(101), false],
    ['100 emoji (100 rune, 200 code unit)', '🏪'.repeat(100), true],
    ['hanya spasi', '   ', false],
  ])('nama bisnis %s → valid=%s', (_, businessName, ok) => {
    expect(registerMerchantSchema.safeParse({ ...merchant, businessName }).success).toBe(ok)
  })
})

describe('loginSchema', () => {
  it('tidak memeriksa aturan password (tidak membocorkan aturan)', () => {
    expect(loginSchema.safeParse({ email: valid.email, password: 'x' }).success).toBe(true)
    expect(firstIssue(loginSchema.safeParse({ email: valid.email, password: '' }))).toBe(
      'Password wajib diisi',
    )
  })
})
