import type { Result } from '@shared/result'

export class ApiRequestError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'ApiRequestError'
    this.code = code
  }
}

export function unwrap<T>(result: Result<T>): T {
  if (result.ok) return result.data
  throw new ApiRequestError(result.error.code, result.error.message)
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) return error.message
  return 'Ocurrió un error inesperado. Inténtalo de nuevo.'
}
