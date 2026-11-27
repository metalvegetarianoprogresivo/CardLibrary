import type { ErrorDetails, Result } from '@shared/result'

export class ApiRequestError extends Error {
  readonly code: string
  readonly details: ErrorDetails | undefined

  constructor(code: string, message: string, details?: ErrorDetails) {
    super(message)
    this.name = 'ApiRequestError'
    this.code = code
    this.details = details
  }
}

export function unwrap<T>(result: Result<T>): T {
  if (result.ok) return result.data
  throw new ApiRequestError(result.error.code, result.error.message, result.error.details)
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) return error.message
  return 'Ocurrió un error inesperado. Inténtalo de nuevo.'
}
