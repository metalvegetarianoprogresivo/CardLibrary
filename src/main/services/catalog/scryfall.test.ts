import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../../db/database'
import type { Db } from '../../db/database'
import { createCatalogCache, createCatalogClient } from './cache'
import { createCatalogHttp } from './http'
import type { LookupContext, LookupQuery } from './types'
import { createScryfallPort } from './scryfall'
import { createVirtualClock, fakeFetch, json } from './testing'
import type { FakeRequest } from './testing'

const BASE = 'https://api.scryfall.test'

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
  prices: {
    usd: '2.50',
    usd_foil: null,
    eur: '1.80',
    eur_foil: null,
    usd_etched: null,
    eur_etched: null
  }
}

const boltNewer = {
  ...bolt,
  id: 'bolt-m10',
  set: 'm10',
  set_name: 'Magic 2010',
  collector_number: '146',
  released_at: '2009-07-17',
  prices: {
    usd: '0.30',
    usd_foil: '4.00',
    eur: null,
    eur_foil: null,
    usd_etched: null,
    eur_etched: null
  }
}

let db: Db

beforeEach(() => {
  db = openDatabase(':memory:')
})

function harness(respond: (request: FakeRequest) => Response | Promise<Response>) {
  const clock = createVirtualClock()
  const recorder = fakeFetch(respond)
  const http = createCatalogHttp({
    service: 'scryfall',
    baseUrl: BASE,
    fetch: recorder.fetch,
    clock,
    userAgent: 'CardInventory/test'
  })
  const client = createCatalogClient({
    service: 'scryfall',
    http,
    cache: createCatalogCache(db),
    now: clock.now
  })
  const port = createScryfallPort({ client, now: clock.now })
  return { port, requests: recorder.requests }
}

function ctx(): LookupContext {
  return { signal: new AbortController().signal, refresh: false, notes: new Set() }
}

const query = (overrides: Partial<LookupQuery> = {}): LookupQuery => ({
  name: 'Lightning Bolt',
  nameEn: 'Lightning Bolt',
  setCode: 'LEA',
  setName: null,
  number: '161',
  lang: 'en',
  ...overrides
})

describe('Scryfall adapter', () => {
  it('looks up a print by set and number with format=json and maps prices and images', async () => {
    const { port, requests } = harness(() => json(200, bolt))
    const lookup = await port.byPrint(query(), ctx())

    expect(requests[0]!.url.pathname).toBe('/cards/lea/161/en')
    expect(requests[0]!.url.searchParams.get('format')).toBe('json')
    expect(lookup.cards).toHaveLength(1)
    const [card] = lookup.cards
    expect(card).toMatchObject({
      externalId: 'scryfall:bolt-lea',
      setCode: 'LEA',
      number: '161',
      finishes: ['Normal'],
      imageUrl: 'https://cards.scryfall.io/normal/front/bolt.jpg'
    })
    expect(card!.prices.USD.normal).toMatchObject({ value: 2.5 })
    expect(card!.prices.USD.foil).toMatchObject({ value: null })
    expect(card!.prices.EUR.normal).toMatchObject({ value: 1.8 })
  })

  it('falls back to the English print when the card language has none', async () => {
    const { port, requests } = harness((request) =>
      request.url.pathname.endsWith('/es') ? json(404, { type: 'not_found' }) : json(200, bolt)
    )
    const lookup = await port.byPrint(query({ lang: 'es' }), ctx())
    expect(requests.map((request) => request.url.pathname)).toEqual([
      '/cards/lea/161/es',
      '/cards/lea/161/en'
    ])
    expect(lookup).toMatchObject({ englishFallback: true, fuzzy: false })
    expect(lookup.cards).toHaveLength(1)
  })

  it('reads a foil-only print with no normal finish', async () => {
    const foilOnly = { ...bolt, finishes: ['foil'], prices: { usd_foil: '9.99' } }
    const { port } = harness(() => json(200, foilOnly))
    const [card] = (await port.byPrint(query(), ctx())).cards
    expect(card!.finishes).toEqual(['Foil'])
    expect(card!.prices.USD.foil).toMatchObject({ value: 9.99 })
    expect(card!.prices.USD.normal).toBeUndefined()
  })

  it('reads etched finishes as Otro', async () => {
    const etched = { ...bolt, finishes: ['nonfoil', 'etched'], prices: { usd_etched: '5.00' } }
    const { port } = harness(() => json(200, etched))
    const [card] = (await port.byPrint(query(), ctx())).cards
    expect(card!.finishes).toEqual(['Normal', 'Otro'])
    expect(card!.prices.USD.etched).toMatchObject({ value: 5 })
  })

  it('treats a fuzzy name with several hits as ambiguous prints, not a single hit', async () => {
    const { port, requests } = harness((request) => {
      if (request.url.pathname === '/cards/named')
        return json(404, { object: 'error', type: 'ambiguous' })
      return json(200, { object: 'list', data: [bolt, boltNewer] })
    })
    const lookup = await port.byName(query({ name: 'Bolt', nameEn: null, setCode: null }), ctx())
    expect(requests[0]!.url.searchParams.get('fuzzy')).toBe('Bolt')
    expect(requests[1]!.url.searchParams.get('q')).toBe('Bolt unique:prints')
    expect(lookup).toMatchObject({ fuzzy: true, englishFallback: false })
    expect(lookup.cards.map((card) => card.externalId)).toEqual([
      'scryfall:bolt-lea',
      'scryfall:bolt-m10'
    ])
  })

  it('takes the exact print list of a single fuzzy hit, newest first', async () => {
    const { port, requests } = harness((request) => {
      if (request.url.pathname === '/cards/named') return json(200, bolt)
      return json(200, { object: 'list', data: [boltNewer, bolt] })
    })
    const lookup = await port.byName(query({ setCode: 'LEA' }), ctx())
    expect(requests[0]!.url.searchParams.get('set')).toBe('lea')
    expect(requests[1]!.url.searchParams.get('q')).toBe('!"Lightning Bolt" unique:prints')
    expect(requests[1]!.url.searchParams.get('order')).toBe('released')
    expect(requests[1]!.url.searchParams.get('dir')).toBe('desc')
    expect(lookup).toMatchObject({ fuzzy: true })
    expect(lookup.cards).toHaveLength(2)
  })

  it('returns no cards when the name matches nothing', async () => {
    const { port } = harness(() => json(404, { object: 'error', type: 'not_found' }))
    expect(await port.byName(query({ name: 'Zzz', nameEn: null }), ctx())).toEqual({
      cards: [],
      englishFallback: false,
      fuzzy: true
    })
  })

  it('rejects a response that is not a card list as invalid_response', async () => {
    const { port } = harness(() => json(200, { object: 'list', data: 'nope' }))
    await expect(port.byName(query(), ctx())).rejects.toMatchObject({ reason: 'invalid_response' })
  })

  it('looks up a saved card by its namespaced identifier', async () => {
    const { port, requests } = harness(() => json(200, bolt))
    const lookup = await port.byIdentifier('scryfall:bolt-lea', ctx())
    expect(requests[0]!.url.pathname).toBe('/cards/bolt-lea')
    expect(lookup.cards[0]!.externalId).toBe('scryfall:bolt-lea')
  })
})
