import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../../db/database'
import type { Db } from '../../db/database'
import {
  CACHE_RETENTION_MS,
  CACHE_TTL_MS,
  REFRESH_MIN_AGE_MS,
  createCatalogCache,
  createCatalogClient
} from './cache'
import type { CatalogHttp, Spacing } from './http'
import { createVirtualClock } from './testing'

const DAY = 24 * 60 * 60 * 1000
const signal = new AbortController().signal

let db: Db

beforeEach(() => {
  db = openDatabase(':memory:')
})

function scripted(replies: Array<{ found: boolean; data: unknown } | Error>) {
  const calls: { path: string; spacing: Spacing }[] = []
  const http: CatalogHttp = {
    async get(path, _query, options) {
      calls.push({ path, spacing: options.spacing })
      const next = replies.shift()
      if (next instanceof Error) throw next
      return next as { found: true; data: unknown } | { found: false; data: unknown }
    }
  }
  return { http, calls }
}

describe('catalog cache', () => {
  it('serves a card for its TTL and then fetches again', async () => {
    const clock = createVirtualClock()
    const { http, calls } = scripted([
      { found: true, data: { name: 'Bolt' } },
      { found: true, data: { name: 'Bolt v2' } }
    ])
    const client = createCatalogClient({
      service: 'scryfall',
      http,
      cache: createCatalogCache(db),
      now: clock.now
    })
    const options = { signal, spacing: 'standard' as const, kind: 'card' as const }

    expect(await client.get('/cards/x', {}, options)).toMatchObject({
      found: true,
      data: { name: 'Bolt' }
    })
    clock.advance(CACHE_TTL_MS.card - 1)
    expect(await client.get('/cards/x', {}, options)).toMatchObject({ data: { name: 'Bolt' } })
    expect(calls).toHaveLength(1)

    clock.advance(2)
    expect(await client.get('/cards/x', {}, options)).toMatchObject({ data: { name: 'Bolt v2' } })
    expect(calls).toHaveLength(2)
  })

  it('caches a 404 as not found for one hour only', async () => {
    const clock = createVirtualClock()
    const { http, calls } = scripted([
      { found: false, data: { type: 'ambiguous' } },
      { found: true, data: { name: 'now there' } }
    ])
    const client = createCatalogClient({
      service: 'scryfall',
      http,
      cache: createCatalogCache(db),
      now: clock.now
    })
    const options = { signal, spacing: 'search' as const, kind: 'card' as const }

    expect(await client.get('/cards/named', { fuzzy: 'x' }, options)).toEqual({
      found: false,
      data: { type: 'ambiguous' },
      recent: false
    })
    clock.advance(CACHE_TTL_MS.not_found - 1)
    expect(await client.get('/cards/named', { fuzzy: 'x' }, options)).toMatchObject({
      found: false,
      data: { type: 'ambiguous' }
    })
    expect(calls).toHaveLength(1)

    clock.advance(2)
    expect(await client.get('/cards/named', { fuzzy: 'x' }, options)).toMatchObject({ found: true })
  })

  it('never stores an error, so the next call asks again', async () => {
    const clock = createVirtualClock()
    const { http, calls } = scripted([new Error('boom'), { found: true, data: { ok: 1 } }])
    const client = createCatalogClient({
      service: 'tcgdex',
      http,
      cache: createCatalogCache(db),
      now: clock.now
    })
    const options = { signal, spacing: 'standard' as const, kind: 'card' as const }
    await expect(client.get('/en/cards', {}, options)).rejects.toThrow('boom')
    expect(await client.get('/en/cards', {}, options)).toMatchObject({ found: true })
    expect(calls).toHaveLength(2)
  })

  it('lets a refresh bypass only entries older than one hour', async () => {
    const clock = createVirtualClock()
    const { http, calls } = scripted([
      { found: true, data: { v: 1 } },
      { found: true, data: { v: 2 } }
    ])
    const client = createCatalogClient({
      service: 'scryfall',
      http,
      cache: createCatalogCache(db),
      now: clock.now
    })
    const options = { signal, spacing: 'standard' as const, kind: 'card' as const }

    await client.get('/cards/x', {}, options)
    clock.advance(REFRESH_MIN_AGE_MS - 1)
    const soon = await client.get('/cards/x', {}, { ...options, refresh: true })
    expect(soon).toMatchObject({ data: { v: 1 }, recent: true })
    expect(calls).toHaveLength(1)

    clock.advance(2)
    const later = await client.get('/cards/x', {}, { ...options, refresh: true })
    expect(later).toMatchObject({ data: { v: 2 }, recent: false })
    expect(calls).toHaveLength(2)
  })

  it('prunes entries older than the retention window at startup', () => {
    const cache = createCatalogCache(db)
    const now = Date.parse('2026-11-27T12:00:00Z')
    cache.write('old', 'card', '{}', now - CACHE_RETENTION_MS - DAY)
    cache.write('fresh', 'card', '{}', now - DAY)
    expect(cache.prune(now)).toBe(1)
    expect(cache.read('old')).toBeNull()
    expect(cache.read('fresh')).not.toBeNull()
  })

  it('stores only response bodies in the catalog_cache table', () => {
    const cache = createCatalogCache(db)
    cache.write('k', 'set', '{"id":"sv01"}', 5)
    const row = db.prepare('SELECT key, body, kind, fetched_at FROM catalog_cache').get()
    expect(row).toEqual({ key: 'k', body: '{"id":"sv01"}', kind: 'set', fetched_at: 5 })
  })
})
