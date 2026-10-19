import { describe, expect, it } from 'vitest'

import { topupSchema } from '@/features/wallet/schemas'

const parse = (amount: string) => topupSchema.safeParse({ amount })

describe('topupSchema (cermin validateTopupAmount backend)', () => {
  it.each([
    ['10000', '10000'],
    ['10.000', '10000'],
    ['  250.000 ', '250000'],
    ['10000000', '10000000'],
    ['10.000.000', '10000000'],
    ['0050000', '50000'],
  ])('%j → %j', (input, want) => {
    const res = parse(input)
    expect(res.success).toBe(true)
    expect(res.data?.amount).toBe(want)
  })

  it.each([
    ['', 'Nominal wajib diisi'],
    ['9999', 'minimal'],
    ['9.999', 'minimal'],
    ['10000001', 'maksimal'],
    ['99999999999999999999', 'maksimal'],
    ['0', 'minimal'],
    ['50000,50', 'rupiah utuh'],
    ['50000.50', 'Format nominal'],
    ['50000.00', 'Format nominal'],
    ['5.0000', 'Format nominal'],
    ['50.00.000', 'Format nominal'],
    ['-50000', 'Format nominal'],
    ['1e5', 'Format nominal'],
    ['５００００', 'Format nominal'],
    ['Rp50000', 'Format nominal'],
  ])('%j ditolak (%s)', (input, msg) => {
    const res = parse(input)
    expect(res.success).toBe(false)
    expect(res.error?.issues).toHaveLength(1)
    expect(res.error?.issues[0]?.message).toContain(msg)
  })
})
