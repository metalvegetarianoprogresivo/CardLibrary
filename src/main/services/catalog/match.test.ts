import { describe, expect, it } from 'vitest'
import { MAX_CANDIDATES } from '../../../shared/catalog'
import { buildResult, classify, compareCard, rankCards, toCandidate } from './match'
import type { CatalogCard, Identified } from './types'

function card(overrides: Partial<CatalogCard> = {}): CatalogCard {
  return {
    externalId: 'scryfall:bolt-lea',
    source: 'scryfall',
    name: 'Lightning Bolt',
    nameEn: 'Lightning Bolt',
    setName: 'Limited Edition Alpha',
    setCode: 'LEA',
    number: '161',
    rarity: 'common',
    lang: 'en',
    releasedAt: '1993-08-05',
    finishes: ['Normal'],
    imageUrl: null,
    prices: { USD: { normal: { value: 2.5, updatedAt: '2026-11-20T00:00:00.000Z' } }, EUR: {} },
    ...overrides
  }
}

function identified(overrides: Partial<Identified> = {}): Identified {
  return {
    game: 'mtg',
    name: 'Lightning Bolt',
    nameEn: 'Lightning Bolt',
    setName: null,
    setCode: 'LEA',
    number: '161',
    lang: 'en',
    finish: 'Normal',
    ...overrides
  }
}

describe('compareCard', () => {
  it('reports no differences for a consistent print', () => {
    const comparison = compareCard(identified(), card())
    expect(comparison).toMatchObject({ setOk: true, numberOk: true, nameOk: true, nameExact: true })
    expect(comparison.differences).toEqual([])
  })

  it('treats zero-padded and "total" numbers as the same number', () => {
    expect(compareCard(identified({ number: '058' }), card({ number: '58' })).numberOk).toBe(true)
    expect(compareCard(identified({ number: '58/198' }), card({ number: '58' })).numberOk).toBe(
      true
    )
  })

  it('reports a different set code and a different number', () => {
    const comparison = compareCard(identified({ setCode: 'M10', number: '146' }), card())
    expect(comparison.differences).toEqual(['set_code', 'number'])
    expect(comparison.setOk).toBe(false)
  })

  it('ignores a set code the identification did not provide', () => {
    expect(compareCard(identified({ setCode: null }), card()).differences).toEqual([])
  })

  it('ignores accents, case and punctuation in names', () => {
    const comparison = compareCard(
      identified({ name: 'pokemon', nameEn: null, setCode: null, number: null, game: 'pokemon' }),
      card({ name: 'Pokémon', nameEn: 'Pokémon' })
    )
    expect(comparison.nameOk).toBe(true)
    expect(comparison.nameExact).toBe(true)
  })

  it('matches the card when either the printed or the English name agrees', () => {
    const comparison = compareCard(
      identified({ name: 'Rayo', nameEn: 'Lightning Bolt' }),
      card({ name: 'Lightning Bolt' })
    )
    expect(comparison.nameOk).toBe(true)
  })

  it('reports a name that differs', () => {
    expect(
      compareCard(identified({ name: 'Counterspell', nameEn: null }), card()).differences
    ).toContain('name')
  })

  it('reports a finish the print does not offer', () => {
    expect(
      compareCard(identified({ finish: 'Foil' }), card({ finishes: ['Normal'] })).differences
    ).toContain('finish')
  })

  it('keeps a Pokémon holo request consistent with a Holo print', () => {
    const comparison = compareCard(
      identified({ game: 'pokemon', finish: 'Foil', setCode: null, number: null }),
      card({ finishes: ['Holo'] })
    )
    expect(comparison.differences).not.toContain('finish')
  })
})

describe('rankCards', () => {
  it('puts set-and-number matches first, then number, then exact name, then the newest print', () => {
    const prints = [
      card({ externalId: 'a', setCode: 'M10', number: '146', releasedAt: '2009-07-17' }),
      card({ externalId: 'b', setCode: 'LEA', number: '161', releasedAt: '1993-08-05' }),
      card({ externalId: 'c', setCode: 'LEB', number: '161', releasedAt: '1994-01-01' }),
      card({
        externalId: 'd',
        setCode: 'M11',
        number: '161',
        name: 'Bolt',
        nameEn: 'Bolt',
        releasedAt: '2010-01-01'
      })
    ]
    expect(rankCards(identified(), prints).map((print) => print.externalId)).toEqual([
      'b',
      'c',
      'd',
      'a'
    ])
  })

  it('breaks full ties by identifier so the order is stable', () => {
    const prints = [card({ externalId: 'scryfall:z' }), card({ externalId: 'scryfall:a' })]
    expect(
      rankCards(identified({ setCode: null, number: null }), prints).map(
        (print) => print.externalId
      )
    ).toEqual(['scryfall:a', 'scryfall:z'])
  })
})

describe('classify', () => {
  it('is not_found when there are no prints', () => {
    expect(classify(identified(), { cards: [], fuzzy: false })).toEqual({
      status: 'unverified',
      reason: 'not_found',
      candidates: []
    })
  })

  it('verifies exactly one consistent, non-fuzzy print', () => {
    expect(classify(identified(), { cards: [card()], fuzzy: false })).toMatchObject({
      status: 'verified',
      reason: null
    })
  })

  it('never verifies a single fuzzy hit', () => {
    expect(classify(identified(), { cards: [card()], fuzzy: true }).status).toBe('ambiguous')
  })

  it('is ambiguous when several prints match', () => {
    const result = classify(identified(), {
      cards: [card(), card({ externalId: 'scryfall:2' })],
      fuzzy: false
    })
    expect(result.status).toBe('ambiguous')
    expect(result.candidates).toHaveLength(2)
  })

  it('is ambiguous for a single print that contradicts the identification', () => {
    expect(classify(identified({ setCode: 'M10' }), { cards: [card()], fuzzy: false }).status).toBe(
      'ambiguous'
    )
  })

  it('returns at most MAX_CANDIDATES candidates', () => {
    const many = Array.from({ length: MAX_CANDIDATES + 4 }, (_, index) =>
      card({ externalId: `scryfall:${index}` })
    )
    expect(classify(identified(), { cards: many, fuzzy: false }).candidates).toHaveLength(
      MAX_CANDIDATES
    )
  })
})

describe('toCandidate and buildResult', () => {
  it('prices the candidate in the requested currency, using the finish, or Normal when unknown', () => {
    const candidate = toCandidate(identified({ finish: null }), card(), 'USD')
    expect(candidate.price).toEqual({
      value: 2.5,
      currency: 'USD',
      updated_at: '2026-11-20T00:00:00.000Z',
      reason: null
    })
    expect(candidate.set_code).toBe('LEA')
  })

  it('returns the source, notes and candidates in one result', () => {
    const result = buildResult({
      identified: identified(),
      currency: 'USD',
      lookup: { cards: [card()], fuzzy: false },
      notes: ['language_fallback'],
      source: 'scryfall'
    })
    expect(result).toMatchObject({
      status: 'verified',
      reason: null,
      message: null,
      source: 'scryfall',
      notes: ['language_fallback']
    })
    expect(result.candidates[0]!.external_id).toBe('scryfall:bolt-lea')
  })
})
