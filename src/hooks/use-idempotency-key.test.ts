import { describe, expect, it } from 'vitest'

import { isFinalOutcome } from '@/hooks/use-idempotency-key'
import { ApiError, ErrorCode } from '@/lib/api-error'

describe('isFinalOutcome — kapan Idempotency-Key dibuang setelah error', () => {
  it.each([
    [400, ErrorCode.Validation, true],
    [403, ErrorCode.AccountInactive, true],
    [404, ErrorCode.RecipientNotFound, true],
    [422, ErrorCode.InsufficientBalance, true],
    [409, ErrorCode.IdempotencyInProgress, false],
    [429, ErrorCode.RateLimited, false],
    [500, ErrorCode.Internal, false],
    [503, ErrorCode.Unavailable, false],
    [0, ErrorCode.Network, false],
  ])('%i %s → %s', (status, code, want) => {
    expect(isFinalOutcome(new ApiError(status, code, code))).toBe(want)
  })

  it('error non-API (bug client) → key dipertahankan', () => {
    expect(isFinalOutcome(new Error('x'))).toBe(false)
  })
})
