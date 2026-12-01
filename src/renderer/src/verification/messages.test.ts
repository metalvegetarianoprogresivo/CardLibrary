import { describe, expect, it } from 'vitest'
import type { Candidate, VerificationResult } from '@shared/catalog'
import {
  noteTexts,
  priceSummary,
  resultHeading,
  retryHint,
  sourceLabel,
  unverifiedText
} from './messages'

const NOW = Date.parse('2026-11-27T12:00:00.000Z')

function candidate(price: Candidate['price']): Candidate {
  return {
    external_id: 'scryfall:x',
    name: 'Lightning Bolt',
    name_en: null,
    set_name: null,
    set_code: null,
    number: null,
    rarity: null,
    lang: null,
    finishes: [],
    image_url: null,
    price,
    differences: []
  }
}

function result(overrides: Partial<VerificationResult>): VerificationResult {
  return {
    status: 'unverified',
    reason: null,
    message: null,
    source: 'scryfall',
    candidates: [],
    notes: [],
    ...overrides
  }
}

describe('resultHeading', () => {
  it('reports verified in success tone', () => {
    expect(resultHeading(result({ status: 'verified' }))).toEqual({
      tone: 'success',
      text: 'Carta verificada'
    })
  })

  it('distinguishes several prints from a single doubtful one', () => {
    const one = candidate({ value: 1, currency: 'USD', updated_at: null, reason: null })
    expect(resultHeading(result({ status: 'ambiguous', candidates: [one, one] })).text).toMatch(
      /Varias/
    )
    expect(resultHeading(result({ status: 'ambiguous', candidates: [one] })).text).toMatch(/dudosa/)
  })

  it('says not verified for unverified results', () => {
    expect(resultHeading(result({ reason: 'not_found' })).text).toBe('No verificada')
  })
})

describe('unverifiedText and retryHint', () => {
  it('uses the message from main or a Spanish fallback', () => {
    expect(unverifiedText(result({ message: 'Scryfall no respondió a tiempo.' }))).toBe(
      'Scryfall no respondió a tiempo.'
    )
    expect(unverifiedText(result({}))).toBe('No se pudo verificar la carta.')
  })

  it('gives the wait only for a rate limit with a stated time', () => {
    expect(retryHint(result({ reason: 'rate_limited', retryAfterSeconds: 30 }))).toBe(
      'Puedes volver a intentarlo en 30 s.'
    )
    expect(retryHint(result({ reason: 'rate_limited' }))).toBeNull()
    expect(retryHint(result({ reason: 'network', retryAfterSeconds: 5 }))).toBeNull()
  })
})

describe('sourceLabel and noteTexts', () => {
  it('names the catalog that answered', () => {
    expect(sourceLabel(result({ source: 'tcgdex' }))).toBe('TCGdex')
    expect(sourceLabel(result({ source: null }))).toBe('el catálogo')
  })

  it('maps each note to its Spanish text', () => {
    const texts = noteTexts(['language_fallback', 'cache_recent'])
    expect(texts).toHaveLength(2)
    expect(texts[0]).toMatch(/inglés/)
    expect(texts[1]).toMatch(/caché/)
  })
})

describe('priceSummary', () => {
  it('shows the amount with its age', () => {
    const text = priceSummary(
      candidate({
        value: 2.5,
        currency: 'USD',
        updated_at: '2026-11-27T09:00:00.000Z',
        reason: null
      }),
      NOW
    )
    expect(text).toMatch(/2\.50/)
    expect(text).toContain('hace 3 h')
  })

  it('explains a missing price by its reason', () => {
    expect(
      priceSummary(
        candidate({ value: null, currency: 'USD', updated_at: null, reason: 'no_price' }),
        NOW
      )
    ).toBe('Sin precio de referencia.')
    expect(
      priceSummary(
        candidate({ value: null, currency: 'USD', updated_at: null, reason: 'finish_not_offered' }),
        NOW
      )
    ).toMatch(/acabado/)
  })
})
