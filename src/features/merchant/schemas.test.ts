import { describe, expect, it } from 'vitest'

import { createPaymentSchema, DEFAULT_EXPIRY } from '@/features/merchant/schemas'

const base = { amount: '25.000,50', description: '', callbackUrl: '', expiresIn: DEFAULT_EXPIRY }
const parse = (over: Partial<typeof base>) => createPaymentSchema.safeParse({ ...base, ...over })

describe('createPaymentSchema (cermin payment.validateCreate backend)', () => {
  it('normalisasi: nominal → string desimal, deskripsi & callback di-trim', () => {
    const r = parse({ description: '  Order #42  ', callbackUrl: ' https://toko.test/hook ' })
    expect(r.success).toBe(true)
    expect(r.data).toEqual({
      amount: '25000.50',
      description: 'Order #42',
      callbackUrl: 'https://toko.test/hook',
      expiresIn: '86400',
    })
  })

  it.each([
    [{ amount: '0' }, 'lebih dari 0'],
    [{ amount: '25000.50' }, 'Format nominal'],
    [{ description: 'é'.repeat(256) }, 'maksimal 255'],
    [{ callbackUrl: 'ftp://toko.test' }, 'URL http(s)'],
    [{ callbackUrl: '/hook' }, 'URL http(s)'],
    [{ callbackUrl: 'https://u:p@toko.test' }, 'URL http(s)'],
    [{ expiresIn: '60' }, ''],
  ])('%j ditolak', (over, msg) => {
    const r = parse(over)
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.message ?? '').toContain(msg)
  })

  it('deskripsi 255 karakter multi-byte diterima', () => {
    expect(parse({ description: 'é'.repeat(255) }).success).toBe(true)
  })
})
