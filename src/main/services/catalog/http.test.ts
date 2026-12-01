import { afterEach, describe, expect, it, vi } from 'vitest'
import { CatalogError, createCatalogHttp, parseRetryAfter } from './http'
import { createVirtualClock, fakeFetch, hanging, json } from './testing'

const BASE = 'https://api.example.test'

function makeHttp(
  respond: Parameters<typeof fakeFetch>[0],
  overrides: Partial<Parameters<typeof createCatalogHttp>[0]> = {}
) {
  const clock = createVirtualClock()
  const recorder = fakeFetch(respond)
  const http = createCatalogHttp({
    service: 'scryfall',
    baseUrl: BASE,
    fetch: recorder.fetch,
    clock,
    userAgent: 'CardInventory/test',
    retryDelayMs: 1000,
    ...overrides
  })
  return { http, clock, requests: recorder.requests }
}

const controller = () => new AbortController()

afterEach(() => {
  vi.useRealTimers()
})

describe('createCatalogHttp', () => {
  it('sends the User-Agent and Accept headers and returns parsed JSON', async () => {
    const { http, requests } = makeHttp(() => json(200, { id: 'a' }))
    const reply = await http.get(
      '/cards/a',
      { format: 'json' },
      {
        signal: controller().signal,
        spacing: 'standard'
      }
    )
    expect(reply).toEqual({ found: true, data: { id: 'a' } })
    const headers = requests[0]!.init.headers as Record<string, string>
    expect(headers['User-Agent']).toBe('CardInventory/test')
    expect(headers['Accept']).toBe('application/json')
    expect(requests[0]!.url.searchParams.get('format')).toBe('json')
  })

  it('spaces requests by class and runs them one at a time', async () => {
    const order: string[] = []
    const { http, clock } = makeHttp(async ({ url }) => {
      order.push(url.pathname)
      return json(200, {})
    })
    const signal = controller().signal
    await Promise.all([
      http.get('/a', {}, { signal, spacing: 'search' }),
      http.get('/b', {}, { signal, spacing: 'search' }),
      http.get('/c', {}, { signal, spacing: 'standard' })
    ])
    expect(order).toEqual(['/a', '/b', '/c'])
    expect(clock.sleeps).toEqual([500, 100])
  })

  it('pauses the whole service on 429 and fails queued calls at once', async () => {
    let calls = 0
    let blocked = true
    const { http, clock } = makeHttp(() => {
      calls += 1
      return blocked ? json(429, {}, { 'retry-after': '20' }) : json(200, {})
    })
    const signal = controller().signal
    const first = http.get('/a', {}, { signal, spacing: 'standard' })
    const second = http.get('/b', {}, { signal, spacing: 'standard' })
    await expect(first).rejects.toMatchObject({ reason: 'rate_limited', retryAfterSeconds: 20 })
    await expect(second).rejects.toMatchObject({ reason: 'rate_limited' })
    expect(calls).toBe(1)

    await expect(http.get('/c', {}, { signal, spacing: 'standard' })).rejects.toMatchObject({
      reason: 'rate_limited'
    })
    expect(calls).toBe(1)

    clock.advance(21_000)
    blocked = false
    await expect(http.get('/d', {}, { signal, spacing: 'standard' })).resolves.toMatchObject({
      found: true
    })
  })

  it('uses the 30 s default when Retry-After is missing', async () => {
    const { http } = makeHttp(() => json(429, {}))
    await expect(
      http.get('/a', {}, { signal: controller().signal, spacing: 'standard' })
    ).rejects.toMatchObject({ reason: 'rate_limited', retryAfterSeconds: 30 })
  })

  it('retries a connection error once after one second and then succeeds', async () => {
    let attempt = 0
    const { http, clock } = makeHttp(() => {
      attempt += 1
      if (attempt === 1) throw new TypeError('fetch failed')
      return json(200, { ok: true })
    })
    const reply = await http.get('/a', {}, { signal: controller().signal, spacing: 'standard' })
    expect(reply).toEqual({ found: true, data: { ok: true } })
    expect(attempt).toBe(2)
    expect(clock.sleeps).toContain(1000)
  })

  it('reports a network error after the single retry also fails', async () => {
    const { http, requests } = makeHttp(() => {
      throw new TypeError('fetch failed')
    })
    await expect(
      http.get('/a', {}, { signal: controller().signal, spacing: 'standard' })
    ).rejects.toMatchObject({ reason: 'network' })
    expect(requests).toHaveLength(2)
  })

  it('retries 503 once and reports service_unavailable when it persists', async () => {
    const { http, requests } = makeHttp(() => json(503, {}))
    await expect(
      http.get('/a', {}, { signal: controller().signal, spacing: 'standard' })
    ).rejects.toMatchObject({ reason: 'service_unavailable', status: 503 })
    expect(requests).toHaveLength(2)
  })

  it('does not retry a 500', async () => {
    const { http, requests } = makeHttp(() => json(500, {}))
    await expect(
      http.get('/a', {}, { signal: controller().signal, spacing: 'standard' })
    ).rejects.toMatchObject({ reason: 'service_unavailable', status: 500 })
    expect(requests).toHaveLength(1)
  })

  it('treats 404 as not found and keeps its JSON body', async () => {
    const { http } = makeHttp(() => json(404, { type: 'ambiguous' }))
    expect(await http.get('/a', {}, { signal: controller().signal, spacing: 'search' })).toEqual({
      found: false,
      data: { type: 'ambiguous' }
    })
  })

  it('rejects an HTML or malformed success body as invalid_response', async () => {
    const { http } = makeHttp(() => new Response('<html>400</html>', { status: 200 }))
    await expect(
      http.get('/a', {}, { signal: controller().signal, spacing: 'standard' })
    ).rejects.toMatchObject({ reason: 'invalid_response' })
  })

  it('maps an HTML 400 to invalid_response without retrying', async () => {
    const { http, requests } = makeHttp(() => new Response('<html>', { status: 400 }))
    await expect(
      http.get('/a', {}, { signal: controller().signal, spacing: 'standard' })
    ).rejects.toBeInstanceOf(CatalogError)
    expect(requests).toHaveLength(1)
  })

  it('times out a stalled request after 10 seconds', async () => {
    vi.useFakeTimers()
    const { http } = makeHttp(hanging)
    const pending = http.get('/a', {}, { signal: controller().signal, spacing: 'standard' })
    const outcome = pending.catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(await outcome).toMatchObject({ reason: 'timeout' })
  })

  it('cancels an in-flight request and rejects queued ones without sending them', async () => {
    const { http, requests } = makeHttp(hanging)
    const owner = controller()
    const first = http.get('/a', {}, { signal: owner.signal, spacing: 'standard' })
    const queued = http.get('/b', {}, { signal: owner.signal, spacing: 'standard' })
    const outcomes = Promise.allSettled([first, queued])
    await new Promise((resolve) => setImmediate(resolve))
    owner.abort()
    const [firstOutcome, queuedOutcome] = await outcomes
    expect(firstOutcome).toMatchObject({ status: 'rejected', reason: { reason: 'cancelled' } })
    expect(queuedOutcome).toMatchObject({ status: 'rejected', reason: { reason: 'cancelled' } })
    expect(requests.map((request) => request.url.pathname)).toEqual(['/a'])
  })

  it('does not wait in the queue once its own signal is already aborted', async () => {
    const { http, requests } = makeHttp(() => json(200, {}))
    const aborted = controller()
    aborted.abort()
    await expect(
      http.get('/a', {}, { signal: aborted.signal, spacing: 'standard' })
    ).rejects.toMatchObject({
      reason: 'cancelled'
    })
    expect(requests).toHaveLength(0)
  })
})

describe('parseRetryAfter', () => {
  it('accepts delta seconds and HTTP dates', () => {
    const now = Date.parse('2026-11-27T12:00:00Z')
    expect(parseRetryAfter('15', now)).toBe(15)
    expect(parseRetryAfter('Fri, 27 Nov 2026 12:00:30 GMT', now)).toBe(30)
    expect(parseRetryAfter('soon', now)).toBeUndefined()
    expect(parseRetryAfter(null, now)).toBeUndefined()
  })
})
