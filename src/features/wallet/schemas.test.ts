import { describe, expect, it } from 'vitest'

import { topupSchema, transferSchema } from '@/features/wallet/schemas'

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

const WALLET = '01a15321-5808-7802-8ed7-207e694fcc7b'
const parseTransfer = (amount: string, to = WALLET) =>
  transferSchema.safeParse({ to_wallet_id: to, amount })

describe('transferSchema amount (cermin validateTransfer + domain.ParseMoney backend)', () => {
  it.each([
    ['25000', '25000.00'],
    ['25.000', '25000.00'],
    ['25000,5', '25000.50'],
    ['25.000,50', '25000.50'],
    [' 0,01 ', '0.01'],
    ['007', '7.00'],
    ['1.000.000', '1000000.00'],
    ['9999999999999999,99', '9999999999999999.99'],
  ])('%j → %j', (input, want) => {
    const res = parseTransfer(input)
    expect(res.success).toBe(true)
    expect(res.data?.amount).toBe(want)
  })

  it.each([
    ['', 'Nominal wajib diisi'],
    ['0', 'lebih dari 0'],
    ['0,00', 'lebih dari 0'],
    ['000', 'lebih dari 0'],
    ['10000000000000000', 'batas maksimum'],
    ['25000.50', 'Format nominal'],
    ['25000,505', 'Format nominal'],
    ['25000,', 'Format nominal'],
    [',50', 'Format nominal'],
    ['25.00', 'Format nominal'],
    ['-25000', 'Format nominal'],
    ['1e5', 'Format nominal'],
    ['Rp25000', 'Format nominal'],
    ['２５０００', 'Format nominal'],
  ])('%j ditolak (%s)', (input, msg) => {
    const res = parseTransfer(input)
    expect(res.success).toBe(false)
    expect(res.error?.issues).toHaveLength(1)
    expect(res.error?.issues[0]?.message).toContain(msg)
  })
})

describe('transferSchema to_wallet_id', () => {
  it('trim + lowercase', () => {
    const res = parseTransfer('1', `  ${WALLET.toUpperCase()}\n`)
    expect(res.data?.to_wallet_id).toBe(WALLET)
  })

  it.each([
    ['', 'wajib diisi'],
    ['01a15321', 'tidak valid'],
    [`${WALLET}x`, 'tidak valid'],
    ['01a15321-5808-7802-8ed7-207e694fcc7g', 'tidak valid'],
    ['user@paysim.test', 'tidak valid'],
  ])('%j ditolak (%s)', (input, msg) => {
    const res = parseTransfer('1', input)
    expect(res.success).toBe(false)
    expect(res.error?.issues[0]?.message).toContain(msg)
  })
})
