import { describe, expect, it } from 'vitest'
import { LOW_CONFIDENCE_THRESHOLD } from '../../shared/identify'
import { normalizeReply } from './normalize'
import { InvalidReplyError } from './providers/types'

const reply = (patch: Record<string, unknown> = {}) => ({
  status: 'identified',
  reason: null,
  confidence: 0.92,
  uncertain_fields: [],
  game: 'mtg',
  name: 'Lightning Bolt',
  name_en: 'Lightning Bolt',
  set_name: 'Magic 2011',
  set_code: 'M11',
  number: '149',
  rarity: 'common',
  type: 'Instant',
  lang: 'en',
  finish: 'Normal',
  condition: null,
  ...patch
})

describe('normalizeReply', () => {
  it('builds an identified result with its source', () => {
    expect(normalizeReply(reply(), 'openai', 'gpt-6.1-terra')).toEqual({
      status: 'identified',
      card: {
        game: 'mtg',
        name: 'Lightning Bolt',
        name_en: 'Lightning Bolt',
        set_name: 'Magic 2011',
        set_code: 'M11',
        number: '149',
        rarity: 'common',
        type: 'Instant',
        lang: 'en',
        finish: 'Normal',
        condition: null
      },
      confidence: 0.92,
      uncertain_fields: [],
      low_confidence: false,
      provider: 'openai',
      model: 'gpt-6.1-terra'
    })
  })

  it('turns blank and whitespace-only text into null and trims the rest', () => {
    const result = normalizeReply(
      reply({ name: '  Charizard ', set_name: '   ', set_code: '', rarity: null, number: ' 4 ' }),
      'anthropic',
      'm'
    )
    expect(result).toMatchObject({
      card: { name: 'Charizard', set_name: null, set_code: null, rarity: null, number: '4' }
    })
  })

  it('marks low confidence below the threshold, and not at it', () => {
    expect(
      normalizeReply(reply({ confidence: LOW_CONFIDENCE_THRESHOLD - 0.01 }), 'openai', 'm')
    ).toMatchObject({ low_confidence: true })
    expect(
      normalizeReply(reply({ confidence: LOW_CONFIDENCE_THRESHOLD }), 'openai', 'm')
    ).toMatchObject({ low_confidence: false })
  })

  it('marks low confidence when fields are uncertain and removes duplicates', () => {
    expect(
      normalizeReply(reply({ uncertain_fields: ['number', 'number', 'set_code'] }), 'openai', 'm')
    ).toMatchObject({ low_confidence: true, uncertain_fields: ['number', 'set_code'] })
  })

  it.each(['not_a_card', 'unreadable'] as const)('returns %s with a trimmed reason', (status) => {
    const raw = reply({
      status,
      reason: '  Sin carta  ',
      game: null,
      name: null,
      name_en: null,
      set_name: null,
      set_code: null,
      number: null,
      rarity: null,
      type: null,
      lang: null,
      finish: null
    })
    expect(normalizeReply(raw, 'anthropic', 'm')).toEqual({
      status,
      reason: 'Sin carta',
      provider: 'anthropic',
      model: 'm'
    })
  })

  it('discards keys the model added that are not in the schema', () => {
    const result = normalizeReply(reply({ evil: '<script>', folder_id: 3 }), 'openai', 'm')
    expect(JSON.stringify(result)).not.toContain('script')
    expect(result).not.toHaveProperty('folder_id')
  })

  it.each([
    ['null', null],
    ['a string', 'Lightning Bolt'],
    ['a missing key', { ...reply(), name: undefined }],
    ['an identified card without game', reply({ game: null })],
    ['an identified card without name', reply({ name: null })],
    ['an identified card with a blank name', reply({ name: '   ' })],
    ['confidence out of range', reply({ confidence: 4 })],
    ['a value outside an enumeration', reply({ finish: 'Shiny' })],
    ['an oversized field', reply({ name: 'x'.repeat(301) })]
  ])('rejects %s as an invalid reply', (_label, raw) => {
    expect(() => normalizeReply(raw, 'openai', 'm')).toThrow(InvalidReplyError)
  })

  it('keeps markup as literal text', () => {
    const result = normalizeReply(reply({ name: '<img src=x onerror=alert(1)>' }), 'openai', 'm')
    expect(result).toMatchObject({ card: { name: '<img src=x onerror=alert(1)>' } })
  })
})
