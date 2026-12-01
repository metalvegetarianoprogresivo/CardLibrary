import { describe, expect, it } from 'vitest'
import type { Candidate } from '@shared/catalog'
import { compareWithCandidate } from './comparison'
import type { ComparableValues } from './comparison'

const official: Candidate = {
  external_id: 'scryfall:x',
  name: 'Lightning Bolt',
  name_en: 'Lightning Bolt',
  set_name: 'Limited Edition Alpha',
  set_code: 'LEA',
  number: '161',
  rarity: 'common',
  lang: 'en',
  finishes: ['Normal'],
  image_url: null,
  price: { value: null, currency: 'USD', updated_at: null, reason: 'no_price' },
  differences: []
}

const identified: ComparableValues = {
  name: 'Rayo',
  name_en: 'Lightning Bolt',
  set_name: 'limited edition alpha',
  set_code: 'lea',
  number: '0161',
  rarity: 'Common'
}

function statusOf(rows: ReturnType<typeof compareWithCandidate>, key: keyof ComparableValues) {
  return rows.find((row) => row.key === key)?.status
}

describe('compareWithCandidate', () => {
  it('treats normalized values as equal and keeps labels in Spanish', () => {
    const rows = compareWithCandidate(identified, official)
    expect(statusOf(rows, 'name_en')).toBe('equal')
    expect(statusOf(rows, 'set_name')).toBe('equal')
    expect(statusOf(rows, 'set_code')).toBe('equal')
    expect(statusOf(rows, 'number')).toBe('equal')
    expect(statusOf(rows, 'rarity')).toBe('equal')
    expect(rows.find((row) => row.key === 'set_code')?.label).toBe('Código de edición')
  })

  it('marks a different name as different and shows both values', () => {
    const row = compareWithCandidate(identified, official).find((r) => r.key === 'name')
    expect(row).toMatchObject({
      status: 'different',
      identified: 'Rayo',
      official: 'Lightning Bolt'
    })
  })

  it('marks a blank side as missing rather than different', () => {
    const rows = compareWithCandidate(
      { ...identified, rarity: '  ' },
      { ...official, rarity: null }
    )
    expect(statusOf(rows, 'rarity')).toBe('missing')
    expect(statusOf(rows, 'name_en')).toBe('equal')
    const nameEn = compareWithCandidate({ ...identified, name_en: '' }, official)
    expect(statusOf(nameEn, 'name_en')).toBe('missing')
  })

  it('treats a different number as different', () => {
    expect(
      statusOf(compareWithCandidate({ ...identified, number: '162' }, official), 'number')
    ).toBe('different')
  })
})
