import { describe, expect, it } from 'vitest'
import type { Card, Folder } from '../../../shared/schemas'
import { cardsToCsv } from './csv'

const folder = (partial: Partial<Folder> & Pick<Folder, 'id' | 'name'>): Folder => ({
  place: null,
  parent_id: null,
  created_at: '2026-01-01T00:00:00.000Z',
  ...partial
})

const card = (partial: Partial<Card> & Pick<Card, 'id' | 'name'>): Card => ({
  game: 'mtg',
  name_en: null,
  set_name: null,
  set_code: null,
  number: null,
  rarity: null,
  type: null,
  lang: null,
  finish: 'Normal',
  condition: 'NM',
  qty: 1,
  folder_id: null,
  position: null,
  image_path: 'should-not-appear.jpg',
  official_image_url: null,
  external_id: null,
  price_ref: null,
  price_currency: null,
  price_updated_at: null,
  notes: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  ...partial
})

describe('cardsToCsv', () => {
  it('writes only the header for an empty inventory', () => {
    const csv = cardsToCsv([], [])
    expect(csv.startsWith('game,name,')).toBe(true)
    expect(csv.trim().split('\n')).toHaveLength(1)
    expect(csv).not.toContain('image_path')
  })

  it('quotes commas and quotes and builds folder paths', () => {
    const folders = [
      folder({ id: 1, name: 'Binder Magic' }),
      folder({ id: 2, name: 'Página 1', parent_id: 1 })
    ]
    const csv = cardsToCsv(
      [
        card({
          id: 1,
          name: 'Bolt, Lightning',
          notes: 'He said "hi"',
          folder_id: 2,
          qty: 2
        })
      ],
      folders
    )
    expect(csv).toContain('"Bolt, Lightning"')
    expect(csv).toContain('"He said ""hi"""')
    expect(csv).toContain('Binder Magic/Página 1')
    expect(csv).not.toContain('should-not-appear')
  })
})
