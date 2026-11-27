export const ERROR_CODES = [
  'validation',
  'not_found',
  'not_empty',
  'invalid_reference',
  'cycle',
  'unavailable',
  'forbidden',
  'internal',
  'no_api_key',
  'auth_failed',
  'network',
  'timeout',
  'rate_limited',
  'quota_exceeded',
  'model_not_found',
  'invalid_response',
  'cancelled'
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

export const ERROR_PROVIDERS = ['anthropic', 'openai'] as const
export const ERROR_SERVICES = ['scryfall', 'tcgdex'] as const

/** Optional structured context that is safe to show: never secrets or raw provider payloads. */
export interface ErrorDetails {
  provider?: (typeof ERROR_PROVIDERS)[number]
  service?: (typeof ERROR_SERVICES)[number]
  retryAfterSeconds?: number
}

export interface ApiError {
  code: ErrorCode
  message: string
  details?: ErrorDetails
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError }

export function ok<T>(data: T): Result<T> {
  return { ok: true, data }
}

export function fail(code: ErrorCode, message: string, details?: ErrorDetails): Result<never> {
  return { ok: false, error: details ? { code, message, details } : { code, message } }
}

/** Error with a stable code and a message that is safe to show to the user (Spanish). */
export class AppError extends Error {
  readonly code: ErrorCode
  readonly details: ErrorDetails | undefined

  constructor(code: ErrorCode, message: string, details?: ErrorDetails) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.details = details
  }
}
