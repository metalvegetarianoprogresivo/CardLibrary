import type { ErrorCode } from '../../../shared/result'
import type { ProviderId } from '../../../shared/schemas'
import type { PreparedImage } from '../image-prep'

/** A provider-independent description of what went wrong, produced by each adapter's `classify`. */
export interface ProviderFailure {
  code: Extract<
    ErrorCode,
    | 'network'
    | 'timeout'
    | 'auth_failed'
    | 'model_not_found'
    | 'rate_limited'
    | 'quota_exceeded'
    | 'unavailable'
    | 'cancelled'
    | 'invalid_response'
    | 'internal'
  >
  httpStatus?: number
  retryAfterSeconds?: number
}

export interface IdentifyProvider {
  readonly id: ProviderId
  /** Returns the raw structured object the model produced; never validates or normalizes it. */
  extract(call: { image: PreparedImage; model: string; signal: AbortSignal }): Promise<unknown>
  /** Cheap check that the key is accepted and the model exists; sends no image. */
  testConnection(call: { model: string; signal: AbortSignal }): Promise<void>
  /** Maps anything the SDK (or the adapter) threw into a provider-independent failure. */
  classify(error: unknown): ProviderFailure
}

export interface ProviderOptions {
  /** True for installed builds: official hosts are used and environment overrides are ignored. */
  isPackaged: boolean
  /** Environment used to find base-URL overrides in development. */
  env: Record<string, string | undefined>
}

/** The key is bound when the client is created and never travels further. */
export type ProviderFactory = (apiKey: string, options: ProviderOptions) => IdentifyProvider

/** The model answered, but not with a usable structured reply. */
export class InvalidReplyError extends Error {
  constructor(reason: string) {
    super(reason)
    this.name = 'InvalidReplyError'
  }
}

/** Policy shared by both providers so behavior does not depend on which one answers. */
export const PROVIDER_MAX_RETRIES = 1
export const ATTEMPT_TIMEOUT_MS = 45_000
export const OVERALL_DEADLINE_MS = 60_000

export const OFFICIAL_BASE_URLS: Record<ProviderId, string> = {
  anthropic: 'https://api.anthropic.com',
  openai: 'https://api.openai.com/v1'
}

const BASE_URL_VARIABLES: Record<ProviderId, string> = {
  anthropic: 'ANTHROPIC_BASE_URL',
  openai: 'OPENAI_BASE_URL'
}

/** Packaged builds always use the official host; development honors the override variable. */
export function resolveBaseUrl(provider: ProviderId, options: ProviderOptions): string {
  if (options.isPackaged) return OFFICIAL_BASE_URLS[provider]
  const override = options.env[BASE_URL_VARIABLES[provider]]?.trim()
  return override ? override : OFFICIAL_BASE_URLS[provider]
}

export function retryAfterSeconds(headers: Headers | undefined): number | undefined {
  const value = headers?.get('retry-after')
  if (!value) return undefined
  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds)
  const date = Date.parse(value)
  if (Number.isNaN(date)) return undefined
  return Math.max(0, Math.ceil((date - Date.now()) / 1000))
}
