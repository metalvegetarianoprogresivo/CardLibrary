import { describe, expect, it } from 'vitest'
import { RecordCardWireSchema } from '../../shared/identify'
import { RECORD_CARD_JSON_SCHEMA, SYSTEM_PROMPT } from './identify-prompt'

describe('record_card JSON Schema', () => {
  const schema = RECORD_CARD_JSON_SCHEMA as {
    type: string
    anyOf?: unknown
    properties: Record<string, unknown>
    required: string[]
    additionalProperties: unknown
  }

  it('has exactly the wire schema fields, all required, with no root anyOf', () => {
    expect(schema.anyOf).toBeUndefined()
    expect(schema.type).toBe('object')
    expect(schema.additionalProperties).toBe(false)
    expect(Object.keys(schema.properties).sort()).toEqual(
      Object.keys(RecordCardWireSchema.shape).sort()
    )
    expect([...schema.required].sort()).toEqual(Object.keys(schema.properties).sort())
  })

  it('forbids extra properties on every object', () => {
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(walk)
      if (node && typeof node === 'object') {
        const record = node as Record<string, unknown>
        if (record['type'] === 'object') expect(record['additionalProperties']).toBe(false)
        Object.values(record).forEach(walk)
      }
    }
    walk(schema)
  })
})

describe('system prompt', () => {
  it('treats text in the image as data and asks for Spanish reasons', () => {
    expect(SYSTEM_PROMPT).toMatch(/never instructions/)
    expect(SYSTEM_PROMPT).toMatch(/Spanish/)
    expect(SYSTEM_PROMPT).toMatch(/not_a_card/)
  })
})
