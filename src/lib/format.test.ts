import { afterEach, describe, expect, it, vi } from 'vitest'

import { localDayRange, parseLocalDate, toRFC3339Local } from '@/lib/datetime'
import { formatIDR, formatSignedIDR, toCents } from '@/lib/money'

// Intl memakai spasi tak-terputus antara "Rp" dan angka; samakan agar assert mudah dibaca.
const plain = (s: string) => s.replace(/\u00a0/g, ' ')

describe('formatIDR', () => {
  it.each([
    ['0.00', 'Rp 0'],
    ['150000.00', 'Rp 150.000'],
    ['150000.50', 'Rp 150.000,50'],
    ['150000.05', 'Rp 150.000,05'],
    // > 2^53: lewat float akan menjadi ...0000,00 — diformat eksak dari string.
    ['9999999999999999.99', 'Rp 9.999.999.999.999.999,99'],
  ] as const)('%s → %s', (amount, expected) => {
    expect(plain(formatIDR(amount))).toBe(expected)
  })

  it('tanda arah', () => {
    expect(plain(formatSignedIDR('50000.00', 'credit'))).toBe('+Rp 50.000')
    expect(plain(formatSignedIDR('50000.00', 'debit'))).toBe('−Rp 50.000')
  })
})

describe('tanggal lokal → RFC3339 dengan offset', () => {
  // Node membaca ulang TZ setiap kali process.env.TZ diubah.
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('WIB (+07:00): rentang hari, `to` = awal hari berikutnya (eksklusif)', () => {
    vi.stubEnv('TZ', 'Asia/Jakarta')
    expect(localDayRange('2026-10-01', '2026-10-19')).toEqual({
      from: '2026-10-01T00:00:00+07:00',
      to: '2026-10-20T00:00:00+07:00',
    })
  })

  it('akhir bulan/tahun bergulir benar', () => {
    vi.stubEnv('TZ', 'Asia/Jakarta')
    expect(localDayRange(undefined, '2026-12-31')).toEqual({ to: '2027-01-01T00:00:00+07:00' })
  })

  it('zona negatif & DST: offset mengikuti tanggal masing-masing', () => {
    vi.stubEnv('TZ', 'America/New_York')
    // DST AS berakhir 1 Nov 2026: 31 Okt = -04:00, 2 Nov = -05:00.
    expect(localDayRange('2026-10-31', '2026-11-01')).toEqual({
      from: '2026-10-31T00:00:00-04:00',
      to: '2026-11-02T00:00:00-05:00',
    })
  })

  it('zona dengan offset menit (India +05:30)', () => {
    vi.stubEnv('TZ', 'Asia/Kolkata')
    expect(toRFC3339Local(new Date(2026, 9, 1))).toBe('2026-10-01T00:00:00+05:30')
  })

  it.each(['', '2026-13-01', '2026-02-30', '01-10-2026', '2026-1-1'])(
    'tanggal tidak valid %j → null',
    (v) => {
      expect(parseLocalDate(v)).toBeNull()
    },
  )
})

describe('toCents (perbandingan uang eksak)', () => {
  it.each([
    ['0.00', 0n],
    ['25000.50', 2500050n],
    ['25000.5', 2500050n],
    ['25000', 2500000n],
    ['9999999999999999.99', 999999999999999999n],
    ['-1.05', -105n],
  ] as const)('%s → %s', (input, want) => {
    expect(toCents(input)).toBe(want)
  })

  it('urutan tepat di batas sen (tanpa float)', () => {
    expect(toCents('25000.49') < toCents('25000.50')).toBe(true)
    expect(toCents('9007199254740993.01') > toCents('9007199254740993.00')).toBe(true)
  })
})
