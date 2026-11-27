import { describe, expect, it } from 'vitest'
import {
  CardCreateInputSchema,
  CardUpdatePatchSchema,
  FolderCreateInputSchema,
  FolderUpdateInputSchema
} from './schemas'

describe('CardCreateInputSchema', () => {
  it('applies defaults for a minimal card', () => {
    const card = CardCreateInputSchema.parse({ game: 'mtg', name: 'Lightning Bolt' })
    expect(card).toMatchObject({
      game: 'mtg',
      name: 'Lightning Bolt',
      qty: 1,
      finish: 'Normal',
      condition: 'NM',
      folder_id: null,
      set_name: null,
      position: null
    })
  })

  it('normalises blank optional text to null and trims the name', () => {
    const card = CardCreateInputSchema.parse({
      game: 'pokemon',
      name: '  Charizard  ',
      position: '   ',
      set_code: ''
    })
    expect(card.name).toBe('Charizard')
    expect(card.position).toBeNull()
    expect(card.set_code).toBeNull()
  })

  it.each([
    ['unknown game', { game: 'yugioh', name: 'x' }],
    ['empty name', { game: 'mtg', name: '   ' }],
    ['bad condition', { game: 'mtg', name: 'x', condition: 'MINT' }],
    ['bad finish', { game: 'mtg', name: 'x', finish: 'Shiny' }],
    ['zero qty', { game: 'mtg', name: 'x', qty: 0 }],
    ['fractional qty', { game: 'mtg', name: 'x', qty: 1.5 }],
    ['negative folder id', { game: 'mtg', name: 'x', folder_id: -1 }]
  ])('rejects %s', (_label, input) => {
    expect(CardCreateInputSchema.safeParse(input).success).toBe(false)
  })
})

describe('CardUpdatePatchSchema', () => {
  it('only contains the keys that were provided', () => {
    const patch = CardUpdatePatchSchema.parse({ name: 'Nuevo', position: 'Página 3' })
    expect(Object.keys(patch).sort()).toEqual(['name', 'position'])
  })

  it('allows clearing a nullable field explicitly', () => {
    expect(CardUpdatePatchSchema.parse({ position: null })).toEqual({ position: null })
  })

  it('rejects unknown keys and invalid values', () => {
    expect(CardUpdatePatchSchema.safeParse({ hacker: true }).success).toBe(false)
    expect(CardUpdatePatchSchema.safeParse({ qty: 0 }).success).toBe(false)
  })
})

describe('folder schemas', () => {
  it('accepts a root folder with a place note', () => {
    expect(FolderCreateInputSchema.parse({ name: 'Binder Magic', place: 'Estante 2' })).toEqual({
      name: 'Binder Magic',
      place: 'Estante 2',
      parent_id: null
    })
  })

  it('rejects empty and whitespace-only names', () => {
    expect(FolderCreateInputSchema.safeParse({ name: '' }).success).toBe(false)
    expect(FolderCreateInputSchema.safeParse({ name: '   ' }).success).toBe(false)
  })

  it('validates folder updates', () => {
    expect(FolderUpdateInputSchema.safeParse({ id: 1, patch: { parent_id: null } }).success).toBe(
      true
    )
    expect(FolderUpdateInputSchema.safeParse({ id: 0, patch: {} }).success).toBe(false)
  })
})
