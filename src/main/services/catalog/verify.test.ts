import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../../db/database'
import type { Db } from '../../db/database'
import { createCatalogCache, createCatalogClient } from './cache'
import { createCatalogHttp } from './http'
import type { FetchLike } from './http'
import { createScryfallPort } from './scryfall'
import { createTcgdexPort } from './tcgdex'
import { createVirtualClock, fakeFetch, json } from './testing'
import type { FakeRequest } from './testing'
import { verifyByIdentifier, verifyIdentified } from './verify'
import type { VerifyPorts, VerifyRun } from './verify'
import type { Identified } from './types'

const bolt = {
  id: 'bolt-lea',
  name: 'Lightning Bolt',
  lang: 'en',
  set: 'lea',
  set_name: 'Limited Edition Alpha',
  collector_number: '161',
  rarity: 'common',
  released_at: '1993-08-05',
  finishes: ['nonfoil'],
  image_uris: { normal: 'https://cards.scryfall.io/normal/front/bolt.jpg' },
  prices: { usd: '2.50' }
}

let db: Db

beforeEach(() => {
  db = openDatabase(':memory:')
})

function buildPorts(respond: (request: FakeRequest) => Response | Promise<Response>) {
  const clock = createVirtualClock()
  const scryfallRecorder = fakeFetch(respond)
  const tcgdexRecorder = fakeFetch(respond)
  const scryfallHttp = createCatalogHttp({
    service: 'scryfall',
    baseUrl: 'https://api.scryfall.test',
    fetch: scryfallRecorder.fetch,
    clock,
    userAgent: 'CardInventory/test'
  })
  const tcgdexHttp = createCatalogHttp({
    service: 'tcgdex',
    baseUrl: 'https://api.tcgdex.test/v2',
    fetch: tcgdexRecorder.fetch,
    clock,
    userAgent: 'CardInventory/test'
  })
  const ports: VerifyPorts = {
    scryfall: createScryfallPort({
      client: createCatalogClient({
        service: 'scryfall',
        http: scryfallHttp,
        cache: createCatalogCache(db),
        now: clock.now
      }),
      now: clock.now
    }),
    tcgdex: createTcgdexPort({
      client: createCatalogClient({
        service: 'tcgdex',
        http: tcgdexHttp,
        cache: createCatalogCache(db),
        now: clock.now
      })
    })
  }
  return { ports, scryfallRecorder, tcgdexRecorder }
}

const run = (): VerifyRun => ({
  signal: new AbortController().signal,
  timedOut: () => false,
  refresh: false
})

const magicBolt: Identified = {
  game: 'mtg',
  name: 'Lightning Bolt',
  nameEn: 'Lightning Bolt',
  setName: null,
  setCode: 'LEA',
  number: '161',
  lang: 'en',
  finish: 'Normal'
}

describe('verifyIdentified', () => {
  it('verifies a Magic card when its set and number match one print', async () => {
    const { ports, scryfallRecorder } = buildPorts(() => json(200, bolt))
    const result = await verifyIdentified(magicBolt, 'USD', ports, run())
    expect(result).toMatchObject({
      status: 'verified',
      reason: null,
      source: 'scryfall',
      notes: []
    })
    expect(result.candidates).toHaveLength(1)
    expect(result.candidates[0]).toMatchObject({
      external_id: 'scryfall:bolt-lea',
      set_code: 'LEA',
      price: { value: 2.5, currency: 'USD', reason: null }
    })
    expect(scryfallRecorder.requests).toHaveLength(1)
  })

  it('notes that English data was used for an unsupported language', async () => {
    const { ports } = buildPorts(() => json(200, bolt))
    const result = await verifyIdentified({ ...magicBolt, lang: 'tlh' }, 'USD', ports, run())
    expect(result.status).toBe('verified')
    expect(result.notes).toEqual(['language_fallback'])
  })

  it('marks a missing localized print as language_not_found and keeps the English print', async () => {
    const { ports } = buildPorts((request) =>
      request.url.pathname.endsWith('/es') ? json(404, {}) : json(200, bolt)
    )
    const result = await verifyIdentified({ ...magicBolt, lang: 'es' }, 'USD', ports, run())
    expect(result).toMatchObject({ status: 'verified', notes: ['language_not_found'] })
  })

  it('is unverified not_found when no step yields a candidate', async () => {
    const { ports } = buildPorts(() => json(404, { object: 'error', type: 'not_found' }))
    const result = await verifyIdentified(magicBolt, 'USD', ports, run())
    expect(result).toMatchObject({ status: 'unverified', reason: 'not_found', candidates: [] })
    expect(result.message).toBe('No encontramos esta carta en Scryfall.')
  })

  it('is ambiguous when the name matches several prints and none is pinned', async () => {
    const { ports } = buildPorts((request) => {
      if (request.url.pathname === '/cards/named') return json(404, { type: 'ambiguous' })
      return json(200, {
        object: 'list',
        data: [bolt, { ...bolt, id: 'bolt-m10', set: 'm10', collector_number: '146' }]
      })
    })
    const result = await verifyIdentified(
      { ...magicBolt, setCode: null, number: null },
      'USD',
      ports,
      run()
    )
    expect(result.status).toBe('ambiguous')
    expect(result.candidates).toHaveLength(2)
  })

  it('never verifies a single fuzzy hit on its own', async () => {
    const { ports } = buildPorts((request) => {
      if (request.url.pathname === '/cards/named') return json(200, bolt)
      return json(200, { object: 'list', data: [bolt] })
    })
    const result = await verifyIdentified(
      { ...magicBolt, setCode: null, number: null },
      'USD',
      ports,
      run()
    )
    expect(result.status).toBe('ambiguous')
  })

  it('is ambiguous for a single print whose set differs from the identified one', async () => {
    const { ports } = buildPorts(() => json(200, { ...bolt, set: 'm10', set_name: 'Magic 2010' }))
    const result = await verifyIdentified({ ...magicBolt, setCode: 'LEA' }, 'USD', ports, run())
    expect(result.status).toBe('ambiguous')
    expect(result.candidates[0]!.differences).toContain('set_code')
  })

  it('verifies a Pokémon card by name and number, with its TCGdex price in the chosen currency', async () => {
    const { ports } = buildPorts((request) => {
      const path = request.url.pathname.replace(/^\/v2/, '')
      if (path === '/en/cards')
        return json(200, [{ id: 'swsh3-136', localId: '136', name: 'Pikachu' }])
      if (path === '/en/sets/swsh3') {
        return json(200, {
          id: 'swsh3',
          name: 'Darkness Ablaze',
          abbreviation: { official: 'DAA' }
        })
      }
      if (path === '/en/cards/swsh3-136') {
        return json(200, {
          id: 'swsh3-136',
          localId: '136',
          name: 'Pikachu',
          set: { id: 'swsh3', name: 'Darkness Ablaze' },
          variants: { normal: true },
          pricing: { cardmarket: { updated: '2026-11-25T00:00:00Z', trend: 0.2 } }
        })
      }
      return json(404, {})
    })
    const identified: Identified = {
      game: 'pokemon',
      name: 'Pikachu',
      nameEn: 'Pikachu',
      setName: 'Darkness Ablaze',
      setCode: 'DAA',
      number: '136',
      lang: 'en',
      finish: 'Normal'
    }
    const result = await verifyIdentified(identified, 'EUR', ports, run())
    expect(result).toMatchObject({ status: 'verified', source: 'tcgdex' })
    expect(result.candidates[0]!.price).toMatchObject({ value: 0.2, currency: 'EUR' })
  })

  it('maps an unsupported game to unsupported_game without any request', async () => {
    const { ports, scryfallRecorder, tcgdexRecorder } = buildPorts(() => json(200, bolt))
    const result = await verifyIdentified({ ...magicBolt, game: 'otro' }, 'USD', ports, run())
    expect(result).toMatchObject({ status: 'unverified', reason: 'unsupported_game', source: null })
    expect(scryfallRecorder.requests).toHaveLength(0)
    expect(tcgdexRecorder.requests).toHaveLength(0)
  })

  it('reports a network failure as unverified network with a Spanish message', async () => {
    const failing: FetchLike = async () => {
      throw new TypeError('fetch failed')
    }
    const clock = createVirtualClock()
    const http = createCatalogHttp({
      service: 'scryfall',
      baseUrl: 'https://api.scryfall.test',
      fetch: failing,
      clock,
      userAgent: 'CardInventory/test'
    })
    const ports: VerifyPorts = {
      scryfall: createScryfallPort({
        client: createCatalogClient({
          service: 'scryfall',
          http,
          cache: createCatalogCache(db),
          now: clock.now
        }),
        now: clock.now
      }),
      tcgdex: buildPorts(() => json(200, {})).ports.tcgdex
    }
    const result = await verifyIdentified(magicBolt, 'USD', ports, run())
    expect(result).toMatchObject({ status: 'unverified', reason: 'network', source: 'scryfall' })
    expect(result.message).toContain('Scryfall')
  })

  it('keeps the retry-after hint when the service is rate limiting', async () => {
    const { ports } = buildPorts(() => json(429, {}, { 'retry-after': '12' }))
    const result = await verifyIdentified(magicBolt, 'USD', ports, run())
    expect(result).toMatchObject({
      status: 'unverified',
      reason: 'rate_limited',
      retryAfterSeconds: 12
    })
  })

  it('reports a deadline abort as timeout rather than cancelled', async () => {
    const aborting = new AbortController()
    const { ports } = buildPorts(() => {
      aborting.abort()
      throw new Error('aborted')
    })
    const result = await verifyIdentified(magicBolt, 'USD', ports, {
      signal: aborting.signal,
      timedOut: () => true,
      refresh: false
    })
    expect(result).toMatchObject({ status: 'unverified', reason: 'timeout' })
  })
})

describe('verifyByIdentifier', () => {
  it('fetches a saved card directly by its identifier', async () => {
    const { ports, scryfallRecorder } = buildPorts(() => json(200, bolt))
    const result = await verifyByIdentifier('scryfall:bolt-lea', magicBolt, 'USD', ports, run())
    expect(scryfallRecorder.requests[0]!.url.pathname).toBe('/cards/bolt-lea')
    expect(result).toMatchObject({ status: 'verified', source: 'scryfall' })
  })
})
