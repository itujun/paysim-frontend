// Kode error dari backend (`internal/handler/http/response`). Bukan union tertutup:
// kode baru dari backend tetap diterima sebagai string, kode yang dikenal tetap ter-autocomplete.
export const ErrorCode = {
  BadRequest: 'BAD_REQUEST',
  Validation: 'VALIDATION_ERROR',
  Unauthorized: 'UNAUTHORIZED',
  Forbidden: 'FORBIDDEN',
  NotFound: 'NOT_FOUND',
  Conflict: 'CONFLICT',
  Internal: 'INTERNAL_ERROR',
  Unavailable: 'SERVICE_UNAVAILABLE',

  EmailAlreadyExists: 'EMAIL_ALREADY_EXISTS',
  InvalidCredentials: 'INVALID_CREDENTIALS',
  AccountInactive: 'ACCOUNT_INACTIVE',
  TokenInvalid: 'TOKEN_INVALID',
  TokenExpired: 'TOKEN_EXPIRED',
  TokenReused: 'TOKEN_REUSED',
  AccessTokenExpired: 'ACCESS_TOKEN_EXPIRED',

  RecipientNotFound: 'RECIPIENT_NOT_FOUND',
  SelfTransfer: 'SELF_TRANSFER',
  InsufficientBalance: 'INSUFFICIENT_BALANCE',
  BalanceLimitExceeded: 'BALANCE_LIMIT_EXCEEDED',
  IdempotencyInProgress: 'IDEMPOTENCY_IN_PROGRESS',
  IdempotencyKeyReused: 'IDEMPOTENCY_KEY_REUSED',
  RateLimited: 'RATE_LIMITED',
  PaymentGatewayError: 'PAYMENT_GATEWAY_ERROR',
  TopupNotFound: 'TOPUP_NOT_FOUND',
  PaymentNotFound: 'PAYMENT_NOT_FOUND',
  PaymentAlreadyPaid: 'PAYMENT_ALREADY_PAID',
  PaymentExpired: 'PAYMENT_EXPIRED',
  MerchantInactive: 'MERCHANT_INACTIVE',
  PaymentAlreadyRefunded: 'PAYMENT_ALREADY_REFUNDED',
  PaymentNotRefundable: 'PAYMENT_NOT_REFUNDABLE',

  UserNotFound: 'USER_NOT_FOUND',
  AdminAccountProtected: 'ADMIN_ACCOUNT_PROTECTED',
  WebhookNotFound: 'WEBHOOK_NOT_FOUND',
  WebhookNotRetryable: 'WEBHOOK_NOT_RETRYABLE',

  // Khusus client: request tidak pernah mendapat respons HTTP.
  Network: 'NETWORK_ERROR',
} as const

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode] | (string & {})

export class ApiError extends Error {
  override readonly name = 'ApiError'
  /** Status HTTP; 0 = gagal jaringan (tanpa respons). */
  readonly status: number
  readonly code: ErrorCode
  /** Detik dari header `Retry-After` (429/503), `null` bila tidak ada. */
  readonly retryAfter: number | null

  constructor(status: number, code: ErrorCode, message: string, retryAfter: number | null = null) {
    super(message)
    this.status = status
    this.code = code
    this.retryAfter = retryAfter
  }

  /** Aman diulang dengan request (dan Idempotency-Key) yang sama. */
  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status === 503
  }
}

export function isApiError(err: unknown, code?: ErrorCode): err is ApiError {
  return err instanceof ApiError && (code === undefined || err.code === code)
}

interface ErrorEnvelope {
  error: { code: string; message: string }
}

function isErrorEnvelope(body: unknown): body is ErrorEnvelope {
  if (typeof body !== 'object' || body === null || !('error' in body)) return false
  const { error } = body
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    'message' in error &&
    typeof error.message === 'string'
  )
}

function parseRetryAfter(res: Response): number | null {
  const raw = res.headers.get('Retry-After')
  if (raw === null) return null
  const seconds = Number(raw)
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null
}

/** Ubah respons non-2xx menjadi ApiError. Body bukan format error backend (mis. 502 dari proxy) tetap tertangani. */
export async function toApiError(res: Response): Promise<ApiError> {
  const body: unknown = await res.json().catch(() => null)
  const retryAfter = parseRetryAfter(res)
  if (isErrorEnvelope(body)) {
    return new ApiError(res.status, body.error.code, body.error.message, retryAfter)
  }
  const code = res.status >= 500 ? ErrorCode.Unavailable : ErrorCode.BadRequest
  return new ApiError(res.status, code, `Server membalas HTTP ${res.status}`, retryAfter)
}

export function networkError(cause: unknown): ApiError {
  const err = new ApiError(0, ErrorCode.Network, 'Tidak dapat terhubung ke server')
  err.cause = cause
  return err
}
