import { describe, expect, it } from 'vitest'
import { finishOffered, pickPrice } from './price'
import type { CatalogCard, PriceSlot } from './types'

type Prices = CatalogCard['prices']

function prices(
  usd: Partial<Record<PriceSlot, number | null>> = {},
  eur: Partial<Record<PriceSlot, number | null>> = {}
): Prices {
  const toEntries = (values: Partial<Record<PriceSlot, number | null>>) =>
    Object.fromEntries(
      Object.entries(values).map(([slot, value]) => [
        slot,
        { value: value ?? null, updatedAt: '2026-11-20T00:00:00.000Z' }
      ])
    )
  return { USD: toEntries(usd), EUR: toEntries(eur) }
}

describe('pickPrice', () => {
  const cases: {
    name: string
    game: 'mtg' | 'pokemon' | 'otro'
    finish: 'Normal' | 'Foil' | 'Holo' | 'Otro' | 'Reverse holo'
    currency: 'USD' | 'EUR'
    finishes: CatalogCard['finishes']
    prices: Prices
    value: number | null
    reason: 'no_price' | 'finish_not_offered' | null
  }[] = [
    {
      name: 'Magic normal in USD',
      game: 'mtg',
      finish: 'Normal',
      currency: 'USD',
      finishes: ['Normal'],
      prices: prices({ normal: 2.5 }),
      value: 2.5,
      reason: null
    },
    {
      name: 'Magic foil in EUR',
      game: 'mtg',
      finish: 'Foil',
      currency: 'EUR',
      finishes: ['Normal', 'Foil'],
      prices: prices({}, { foil: 7 }),
      value: 7,
      reason: null
    },
    {
      name: 'Magic Otro reads the etched slot',
      game: 'mtg',
      finish: 'Otro',
      currency: 'USD',
      finishes: ['Normal', 'Otro'],
      prices: prices({ etched: 4 }),
      value: 4,
      reason: null
    },
    {
      name: 'Magic finish the print does not have',
      game: 'mtg',
      finish: 'Foil',
      currency: 'USD',
      finishes: ['Normal'],
      prices: prices({ normal: 2.5, foil: 9 }),
      value: null,
      reason: 'finish_not_offered'
    },
    {
      name: 'Magic missing price in the chosen currency',
      game: 'mtg',
      finish: 'Normal',
      currency: 'EUR',
      finishes: ['Normal'],
      prices: prices({ normal: 2.5 }),
      value: null,
      reason: 'no_price'
    },
    {
      name: 'Magic price recorded as null',
      game: 'mtg',
      finish: 'Normal',
      currency: 'USD',
      finishes: ['Normal'],
      prices: prices({ normal: null }),
      value: null,
      reason: 'no_price'
    },
    {
      name: 'Pokémon Holo request satisfied by a Holo print',
      game: 'pokemon',
      finish: 'Holo',
      currency: 'USD',
      finishes: ['Holo'],
      prices: prices({ holo: 12 }),
      value: 12,
      reason: null
    },
    {
      name: 'Pokémon Foil request uses the holo slot',
      game: 'pokemon',
      finish: 'Foil',
      currency: 'EUR',
      finishes: ['Holo'],
      prices: prices({}, { holo: 3.2 }),
      value: 3.2,
      reason: null
    },
    {
      name: 'Pokémon reverse holo in USD',
      game: 'pokemon',
      finish: 'Reverse holo',
      currency: 'USD',
      finishes: ['Normal', 'Reverse holo'],
      prices: prices({ reverse: 0.5 }),
      value: 0.5,
      reason: null
    },
    {
      name: 'Pokémon reverse holo not offered by the print',
      game: 'pokemon',
      finish: 'Reverse holo',
      currency: 'USD',
      finishes: ['Normal'],
      prices: prices({ normal: 0.1, reverse: 0.5 }),
      value: null,
      reason: 'finish_not_offered'
    },
    {
      name: 'a game without a catalog never yields a price',
      game: 'otro',
      finish: 'Normal',
      currency: 'USD',
      finishes: ['Normal'],
      prices: prices({ normal: 1 }),
      value: null,
      reason: 'finish_not_offered'
    }
  ]

  for (const testCase of cases) {
    it(testCase.name, () => {
      const card = { prices: testCase.prices, finishes: testCase.finishes }
      const price = pickPrice(testCase.game, testCase.finish, testCase.currency, card)
      expect(price).toEqual({
        value: testCase.value,
        currency: testCase.currency,
        updated_at: testCase.value === null ? null : '2026-11-20T00:00:00.000Z',
        reason: testCase.reason
      })
    })
  }

  it('never converts between currencies', () => {
    const card = { prices: prices({ normal: 2.5 }), finishes: ['Normal' as const] }
    expect(pickPrice('mtg', 'Normal', 'EUR', card)).toMatchObject({
      value: null,
      reason: 'no_price'
    })
  })
})

describe('finishOffered', () => {
  it('matches the print finishes for Magic', () => {
    expect(finishOffered('mtg', 'Normal', ['Normal'])).toBe(true)
    expect(finishOffered('mtg', 'Foil', ['Normal'])).toBe(false)
  })

  it('treats Pokémon Foil as Holo', () => {
    expect(finishOffered('pokemon', 'Foil', ['Holo'])).toBe(true)
    expect(finishOffered('pokemon', 'Foil', ['Normal'])).toBe(false)
  })

  it('offers nothing for a game without a catalog', () => {
    expect(finishOffered('otro', 'Normal', ['Normal'])).toBe(false)
  })
})
