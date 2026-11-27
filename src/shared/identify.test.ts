import { describe, expect, it } from 'vitest'
import {
  IdentifyRequestSchema,
  IdentifyResultSchema,
  MAX_IMAGE_BYTES,
  RecordCardWireSchema,
  ScanSaveRequestSchema,
  WireReplySchema,
  recordCardJsonSchema
} from './identify'
import {
  ProviderRequestSchema,
  SetApiKeyInputSchema,
  SetModelInputSchema
} from './schemas'

const REQUEST_ID = '3f1c4a7e-6a1d-4c58-9d0e-3e0f5f0a9a11'
const reply = {
  status: 'identified',
  reason: null,
  confidence: 0.9,
  uncertain_fields: [],
  game: 'mtg',
  name: 'Lightning Bolt',
  name_en: null,
  set_name: null,
  set_code: null,
  number: null,
  rarity: null,
  type: null,
  lang: null,
  finish: null,
  condition: null
}

describe('record_card JSON schema', () => {
  const schema = recordCardJsonSchema() as {
    type: string
    properties: Record<string, Record<string, unknown>>
    required: string[]
    additionalProperties: unknown
    anyOf?: unknown
    $schema?: unknown
  }

  it('is a flat object where every property is required and extras are refused', () => {
    expect(schema.type).toBe('object')
    expect(schema.anyOf).toBeUndefined()
    expect(schema.$schema).toBeUndefined()
    expect(schema.additionalProperties).toBe(false)
    expect([...schema.required].sort()).toEqual(Object.keys(schema.properties).sort())
    expect(Object.keys(schema.properties)).toEqual(Object.keys(RecordCardWireSchema.shape))
  })

  it('uses only keywords both providers accept in strict mode', () => {
    const forbidden = [
      'minLength',
      'maxLength',
      'minimum',
      'maximum',
      'pattern',
      'format',
      'default',
      'oneOf',
      'allOf',
      '$ref',
      'minItems',
      'maxItems'
    ]
    const found = new Set<string>()
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(walk)
      if (node && typeof node === 'object') {
        for (const [key, value] of Object.entries(node)) {
          if (forbidden.includes(key)) found.add(key)
          walk(value)
        }
      }
    }
    walk(schema)
    expect([...found]).toEqual([])
  })

  it('expresses absent values as null and constrains enumerations', () => {
    expect(JSON.stringify(schema.properties['status'])).toContain('not_a_card')
    expect(JSON.stringify(schema.properties['game'])).toContain('"null"')
    expect(JSON.stringify(schema.properties['uncertain_fields'])).toContain('set_code')
  })
})

describe('WireReplySchema', () => {
  it('accepts a complete reply', () => {
    expect(WireReplySchema.safeParse(reply).success).toBe(true)
  })

  it.each([
    ['confidence above 1', { confidence: 1.2 }],
    ['negative confidence', { confidence: -0.1 }],
    ['unknown game', { game: 'yugioh' }],
    ['unknown status', { status: 'maybe' }],
    ['too long name', { name: 'x'.repeat(301) }],
    ['too long reason', { reason: 'x'.repeat(501) }],
    ['unknown uncertain field', { uncertain_fields: ['price'] }],
    ['missing key', { name: undefined }]
  ])('rejects %s', (_label, patch) => {
    expect(WireReplySchema.safeParse({ ...reply, ...patch }).success).toBe(false)
  })
})

describe('IdentifyResultSchema', () => {
  it('discriminates by status and carries provider and model', () => {
    expect(
      IdentifyResultSchema.safeParse({
        status: 'not_a_card',
        reason: null,
        provider: 'openai',
        model: 'gpt-6.1-terra'
      }).success
    ).toBe(true)
    expect(IdentifyResultSchema.safeParse({ status: 'not_a_card', reason: null }).success).toBe(
      false
    )
  })
})

describe('IdentifyRequestSchema', () => {
  const image = new Uint8Array([0xff, 0xd8, 0xff, 0xe0])

  it('accepts only an image and a request id', () => {
    expect(IdentifyRequestSchema.safeParse({ requestId: REQUEST_ID, image }).success).toBe(true)
  })

  it.each(['provider', 'model', 'prompt', 'apiKey', 'baseUrl'])('rejects an extra %s', (key) => {
    expect(
      IdentifyRequestSchema.safeParse({ requestId: REQUEST_ID, image, [key]: 'anything' }).success
    ).toBe(false)
  })

  it('rejects a bad id, base64 text, an empty image and an oversized image', () => {
    expect(IdentifyRequestSchema.safeParse({ requestId: 'abc', image }).success).toBe(false)
    expect(IdentifyRequestSchema.safeParse({ requestId: REQUEST_ID, image: 'AAAA' }).success).toBe(
      false
    )
    expect(
      IdentifyRequestSchema.safeParse({ requestId: REQUEST_ID, image: new Uint8Array(0) }).success
    ).toBe(false)
    expect(
      IdentifyRequestSchema.safeParse({
        requestId: REQUEST_ID,
        image: new Uint8Array(MAX_IMAGE_BYTES + 1)
      }).success
    ).toBe(false)
  })
})

describe('ScanSaveRequestSchema', () => {
  const image = new Uint8Array([0xff, 0xd8, 0xff])

  it('accepts form fields and never an image path', () => {
    expect(
      ScanSaveRequestSchema.safeParse({ card: { game: 'mtg', name: 'Bolt' }, image }).success
    ).toBe(true)
    expect(
      ScanSaveRequestSchema.safeParse({
        card: { game: 'mtg', name: 'Bolt', image_path: '../../etc/passwd' },
        image
      }).success
    ).toBe(false)
    expect(
      ScanSaveRequestSchema.safeParse({ card: { game: 'mtg', name: 'Bolt' }, image, extra: 1 })
        .success
    ).toBe(false)
  })
})

describe('settings request schemas', () => {
  it('require a known provider', () => {
    expect(SetApiKeyInputSchema.safeParse({ provider: 'openai', apiKey: ' sk ' }).success).toBe(
      true
    )
    expect(SetApiKeyInputSchema.safeParse({ provider: 'google', apiKey: 'sk' }).success).toBe(false)
    expect(SetApiKeyInputSchema.safeParse({ apiKey: 'sk' }).success).toBe(false)
    expect(SetApiKeyInputSchema.safeParse({ provider: 'openai', apiKey: '  ' }).success).toBe(false)
    expect(ProviderRequestSchema.safeParse({ provider: 'anthropic' }).success).toBe(true)
  })

  it('treats a null model as "restore the default" and rejects blank models', () => {
    expect(SetModelInputSchema.parse({ provider: 'openai', model: null }).model).toBeNull()
    expect(SetModelInputSchema.parse({ provider: 'openai', model: ' m ' }).model).toBe('m')
    expect(SetModelInputSchema.safeParse({ provider: 'openai', model: '  ' }).success).toBe(false)
  })
})
