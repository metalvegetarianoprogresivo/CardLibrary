import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../../db/database'
import type { Db } from '../../db/database'
import { createCatalogCache, createCatalogClient } from './cache'
import { createCatalogHttp } from './http'
import { createTcgdexPort } from './tcgdex'
import type { LookupContext, LookupQuery } from './types'
import { createVirtualClock, fakeFetch, json } from './testing'
import type { FakeRequest } from './testing'

const BASE = 'https://api.tcgdex.test/v2'

const pikachuList = [
  { id: 'swsh3-136', localId: '136', name: 'Pikachu' },
  { id: 'sv01-058', localId: '58', name: 'Pikachu' },
  { id: 'base1-58', localId: '58', name: 'Pikachu' }
]

const sets: Record<string, unknown> = {
  swsh3: {
    id: 'swsh3',
    name: 'Darkness Ablaze',
    abbreviation: { official: 'DAA' },
    tcgOnline: 'swsh3'
  },
  sv01: {
    id: 'sv01',
    name: 'Scarlet & Violet',
    abbreviation: { official: 'SVI' },
    tcgOnline: 'sv1'
  },
  base1: {
    id: 'base1',
    name: 'Base Set',
    abbreviation: { official: 'BS' },
    tcgOnline: 'base1'
  }
}

const cardDetails: Record<string, unknown> = {
  'swsh3-136': {
    id: 'swsh3-136',
    localId: '136',
    name: 'Pikachu',
    image: 'https://assets.tcgdex.net/en/swsh/swsh3/136',
    rarity: 'Common',
    set: { id: 'swsh3', name: 'Darkness Ablaze' },
    variants: { normal: true, reverse: true, holo: false },
    pricing: {
      tcgplayer: {
        updated: '2026-11-26T00:00:00Z',
        normal: { marketPrice: 0.25 },
        'reverse-holofoil': { marketPrice: 0.5 }
      },
      cardmarket: { updated: '2026-11-25T00:00:00Z', trend: 0.2, 'trend-holo': 1.1 }
    }
  },
  'base1-58': {
    id: 'base1-58',
    localId: '58',
    name: 'Pikachu',
    image: 'https://assets.tcgdex.net/en/base/base1/58',
    rarity: 'Common',
    set: { id: 'base1', name: 'Base Set' },
    variants: { normal: true },
    pricing: {}
  },
  'sv01-058': {
    id: 'sv01-058',
    localId: '58',
    name: 'Pikachu',
    image: 'https://assets.tcgdex.net/en/sv/sv01/58',
    rarity: 'Common',
    set: { id: 'sv01', name: 'Scarlet & Violet' },
    variants: { normal: true, holo: true },
    pricing: {}
  }
}

let db: Db

beforeEach(() => {
  db = openDatabase(':memory:')
})

function route(request: FakeRequest): Response {
  const path = request.url.pathname.replace(/^\/v2/, '')
  if (path === '/en/cards') {
    const localId = request.url.searchParams.get('localId')
    const list = pikachuList.filter((card) => !localId || card.localId === localId)
    return json(200, list)
  }
  const setMatch = /^\/en\/sets\/(.+)$/.exec(path)
  if (setMatch) {
    const set = sets[decodeURIComponent(setMatch[1]!)]
    return set ? json(200, set) : json(404, {})
  }
  const cardMatch = /^\/en\/cards\/(.+)$/.exec(path)
  if (cardMatch) {
    const card = cardDetails[decodeURIComponent(cardMatch[1]!)]
    return card ? json(200, card) : json(404, {})
  }
  return json(404, {})
}

function harness() {
  const clock = createVirtualClock()
  const recorder = fakeFetch(route)
  const http = createCatalogHttp({
    service: 'tcgdex',
    baseUrl: BASE,
    fetch: recorder.fetch,
    clock,
    userAgent: 'CardInventory/test'
  })
  const client = createCatalogClient({
    service: 'tcgdex',
    http,
    cache: createCatalogCache(db),
    now: clock.now
  })
  return { port: createTcgdexPort({ client }), requests: recorder.requests }
}

function ctx(): LookupContext {
  return { signal: new AbortController().signal, refresh: false, notes: new Set() }
}

const query = (overrides: Partial<LookupQuery> = {}): LookupQuery => ({
  name: 'Pikachu',
  nameEn: 'Pikachu',
  setCode: null,
  setName: null,
  number: '136',
  lang: 'en',
  ...overrides
})

describe('TCGdex adapter', () => {
  it('filters the list by number and maps set code, finishes, image and both currencies', async () => {
    const { port, requests } = harness()
    const lookup = await port.byName(query(), ctx())

    expect(requests[0]!.url.searchParams.get('localId')).toBe('136')
    expect(lookup.cards.map((card) => card.externalId)).toEqual(['tcgdex:en:swsh3-136'])
    const [card] = lookup.cards
    expect(card).toMatchObject({
      setCode: 'DAA',
      setName: 'Darkness Ablaze',
      number: '136',
      finishes: ['Normal', 'Reverse holo'],
      imageUrl: 'https://assets.tcgdex.net/en/swsh/swsh3/136/high.webp'
    })
    expect(card!.prices.USD.normal).toMatchObject({
      value: 0.25,
      updatedAt: '2026-11-26T00:00:00Z'
    })
    expect(card!.prices.USD.reverse).toMatchObject({ value: 0.5 })
    expect(card!.prices.USD.holo).toMatchObject({ value: null })
    expect(card!.prices.EUR.normal).toMatchObject({ value: 0.2, updatedAt: '2026-11-25T00:00:00Z' })
    expect(card!.prices.EUR.reverse).toMatchObject({ value: 1.1 })
  })

  it('narrows candidates by the printed set code, not by the set identifier alone', async () => {
    const { port } = harness()
    const lookup = await port.byName(query({ number: '58', setCode: 'SVI' }), ctx())
    expect(lookup.cards.map((card) => card.externalId)).toEqual(['tcgdex:en:sv01-058'])
    expect(lookup.cards[0]!.setCode).toBe('SVI')
  })

  it('narrows candidates by set name when no code is identified', async () => {
    const { port } = harness()
    const lookup = await port.byName(query({ number: '58', setName: 'base set' }), ctx())
    expect(lookup.cards.map((card) => card.externalId)).toEqual(['tcgdex:en:base1-58'])
  })

  it('returns nothing when the set narrowing matches no set', async () => {
    const { port } = harness()
    const lookup = await port.byName(query({ number: '58', setCode: 'XXX' }), ctx())
    expect(lookup.cards).toEqual([])
  })

  it('searches the English name when the card language has no match', async () => {
    const { port } = harness()
    const lookup = await port.byName(
      query({ name: 'Pikachuu', nameEn: 'Pikachu', lang: 'es', number: '136' }),
      ctx()
    )
    expect(lookup).toMatchObject({ englishFallback: true })
    expect(lookup.cards.map((card) => card.externalId)).toEqual(['tcgdex:en:swsh3-136'])
  })

  it('reads a saved card by its namespaced identifier', async () => {
    const { port } = harness()
    const lookup = await port.byIdentifier('tcgdex:en:swsh3-136', ctx())
    expect(lookup.cards[0]).toMatchObject({ externalId: 'tcgdex:en:swsh3-136', setCode: 'DAA' })
  })

  it('shows no price for a card without pricing rather than inventing one', async () => {
    const { port } = harness()
    const lookup = await port.byIdentifier('tcgdex:en:sv01-058', ctx())
    expect(lookup.cards[0]!.prices.USD.normal).toMatchObject({ value: null })
    expect(lookup.cards[0]!.prices.EUR.holo).toMatchObject({ value: null })
  })

  it('rejects a malformed card list as invalid_response', async () => {
    const recorder = fakeFetch(() => json(200, { not: 'a list' }))
    const clock = createVirtualClock()
    const http = createCatalogHttp({
      service: 'tcgdex',
      baseUrl: BASE,
      fetch: recorder.fetch,
      clock,
      userAgent: 'CardInventory/test'
    })
    const client = createCatalogClient({
      service: 'tcgdex',
      http,
      cache: createCatalogCache(db),
      now: clock.now
    })
    const port = createTcgdexPort({ client })
    await expect(port.byName(query(), ctx())).rejects.toMatchObject({ reason: 'invalid_response' })
  })
})
