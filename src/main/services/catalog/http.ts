import type { CatalogSource, VerificationReason } from '../../../shared/catalog'

export class CatalogError extends Error {
  readonly reason: VerificationReason
  readonly service: CatalogSource
  readonly status: number | undefined
  readonly retryAfterSeconds: number | undefined

  constructor(
    reason: VerificationReason,
    service: CatalogSource,
    details: { status?: number; retryAfterSeconds?: number } = {}
  ) {
    super(reason)
    this.name = 'CatalogError'
    this.reason = reason
    this.service = service
    this.status = details.status
    this.retryAfterSeconds = details.retryAfterSeconds
  }
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>

export interface Clock {
  now(): number
  /** Resolves after `ms`, or rejects as soon as `signal` aborts. */
  sleep(ms: number, signal: AbortSignal): Promise<void>
}

/** `search` is Scryfall's 2 requests/s class (search and named lookups); `standard` is 10/s. */
export type Spacing = 'search' | 'standard'

export interface CatalogHttpOptions {
  service: CatalogSource
  baseUrl: string
  fetch: FetchLike
  clock: Clock
  userAgent: string
  log?: (line: string) => void
  timeoutMs?: number
  retryDelayMs?: number
  defaultRetryAfterSeconds?: number
  spacingMs?: Record<Spacing, number>
}

/** A 404 still carries a JSON body; Scryfall marks a fuzzy name with several hits as `ambiguous`. */
export type CatalogReply = { found: true; data: unknown } | { found: false; data: unknown }

export interface CatalogHttp {
  get(
    path: string,
    query: Record<string, string>,
    options: { signal: AbortSignal; spacing: Spacing }
  ): Promise<CatalogReply>
}

const REQUEST_TIMEOUT_MS = 10_000
const RETRY_DELAY_MS = 1_000
const DEFAULT_RETRY_AFTER_SECONDS = 30
const RETRYABLE_STATUS = new Set([502, 503, 504])
const TIMEOUT = 'timeout'

interface RawReply {
  status: number
  text: string
  retryAfter: string | null
}

/**
 * One queue per service: requests start one at a time, spaced by their class, and every
 * verification shares it. A 429 pauses the whole service; a connection error or a 502/503/504
 * is retried once after a short delay; nothing else is retried.
 */
export function createCatalogHttp(options: CatalogHttpOptions): CatalogHttp {
  const { service, clock } = options
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS
  const retryDelayMs = options.retryDelayMs ?? RETRY_DELAY_MS
  const defaultRetryAfter = options.defaultRetryAfterSeconds ?? DEFAULT_RETRY_AFTER_SECONDS
  const spacingMs = options.spacingMs ?? { search: 500, standard: 100 }
  const log = options.log ?? (() => undefined)

  let tail: Promise<void> = Promise.resolve()
  let lastStart = Number.NEGATIVE_INFINITY
  let pausedUntil = 0

  function failure(
    reason: VerificationReason,
    details?: { status?: number; retryAfterSeconds?: number }
  ) {
    log(
      `[catalog] service=${service} category=${reason}${details?.status === undefined ? '' : ` status=${details.status}`}`
    )
    return new CatalogError(reason, service, details)
  }

  function pauseFor(retryAfter: string | null): number {
    const seconds = parseRetryAfter(retryAfter, clock.now()) ?? defaultRetryAfter
    pausedUntil = clock.now() + seconds * 1000
    return seconds
  }

  async function fetchOnce(url: string, signal: AbortSignal): Promise<RawReply> {
    if (signal.aborted) throw failure('cancelled')
    const attempt = new AbortController()
    const forward = () => attempt.abort(signal.reason)
    signal.addEventListener('abort', forward, { once: true })
    const timer = setTimeout(() => attempt.abort(TIMEOUT), timeoutMs)
    try {
      const response = await options.fetch(url, {
        headers: {
          'User-Agent': options.userAgent,
          Accept: 'application/json'
        },
        signal: attempt.signal
      })
      const text = await response.text()
      return {
        status: response.status,
        text,
        retryAfter: response.headers.get('retry-after')
      }
    } catch {
      if (signal.aborted) throw failure('cancelled')
      if (attempt.signal.reason === TIMEOUT) throw failure('timeout')
      throw failure('network')
    } finally {
      clearTimeout(timer)
      signal.removeEventListener('abort', forward)
    }
  }

  async function waitForSlot(spacing: Spacing, signal: AbortSignal): Promise<void> {
    const pause = pausedUntil - clock.now()
    if (pause > 0) {
      throw failure('rate_limited', { retryAfterSeconds: Math.ceil(pause / 1000) })
    }
    const gap = lastStart + spacingMs[spacing] - clock.now()
    if (gap > 0) {
      await clock.sleep(gap, signal).catch(() => {
        throw failure('cancelled')
      })
    }
    lastStart = clock.now()
  }

  async function perform(
    url: string,
    spacing: Spacing,
    signal: AbortSignal
  ): Promise<CatalogReply> {
    let retried = false
    for (;;) {
      await waitForSlot(spacing, signal)
      let raw: RawReply
      try {
        raw = await fetchOnce(url, signal)
      } catch (error) {
        if (error instanceof CatalogError && error.reason === 'network' && !retried) {
          retried = true
          await clock.sleep(retryDelayMs, signal).catch(() => {
            throw failure('cancelled')
          })
          continue
        }
        throw error
      }

      if (raw.status === 429) {
        const seconds = pauseFor(raw.retryAfter)
        throw failure('rate_limited', { status: 429, retryAfterSeconds: seconds })
      }
      if (raw.status === 404) return { found: false, data: parseOptionalJson(raw.text) }
      if (RETRYABLE_STATUS.has(raw.status) && !retried) {
        retried = true
        await clock.sleep(retryDelayMs, signal).catch(() => {
          throw failure('cancelled')
        })
        continue
      }
      if (raw.status >= 500) throw failure('service_unavailable', { status: raw.status })
      if (raw.status < 200 || raw.status >= 300) {
        throw failure('invalid_response', { status: raw.status })
      }
      return { found: true, data: parseJson(raw.text, service) }
    }
  }

  return {
    get(path, query, { signal, spacing }) {
      const search = new URLSearchParams(query).toString()
      const url = `${options.baseUrl}${path}${search ? `?${search}` : ''}`
      return enqueue(signal, () => perform(url, spacing, signal))
    }
  }

  function enqueue<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => reject(failure('cancelled'))
      if (signal.aborted) {
        onAbort()
        return
      }
      signal.addEventListener('abort', onAbort, { once: true })
      tail = tail.then(async () => {
        signal.removeEventListener('abort', onAbort)
        if (signal.aborted) {
          reject(failure('cancelled'))
          return
        }
        try {
          resolve(await work())
        } catch (error) {
          reject(error)
        }
      })
    })
  }
}

function parseJson(text: string, service: CatalogSource): unknown {
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new CatalogError('invalid_response', service)
  }
}

function parseOptionalJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

/** Accepts both forms of `Retry-After`: delta seconds and an HTTP date. */
export function parseRetryAfter(value: string | null, now: number): number | undefined {
  if (!value) return undefined
  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds)
  const date = Date.parse(value)
  if (Number.isNaN(date)) return undefined
  return Math.max(0, Math.ceil((date - now) / 1000))
}

export const realClock: Clock = {
  now: () => Date.now(),
  sleep: (ms, signal) =>
    new Promise<void>((resolve, reject) => {
      if (signal.aborted) {
        reject(signal.reason)
        return
      }
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', onAbort)
        resolve()
      }, ms)
      const onAbort = () => {
        clearTimeout(timer)
        reject(signal.reason)
      }
      signal.addEventListener('abort', onAbort, { once: true })
    })
}
