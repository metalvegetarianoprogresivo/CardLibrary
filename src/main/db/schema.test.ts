import { describe, expect, it } from 'vitest'
import { openDatabase } from './database'

function columns(db: ReturnType<typeof openDatabase>, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name)
}

const insertCard = (
  db: ReturnType<typeof openDatabase>,
  overrides: Record<string, unknown> = {}
) => {
  const row = {
    game: 'mtg',
    name: 'Lightning Bolt',
    finish: 'Normal',
    condition: 'NM',
    qty: 1,
    folder_id: null,
    created_at: 'now',
    updated_at: 'now',
    ...overrides
  }
  return db
    .prepare(
      `INSERT INTO cards (game, name, finish, condition, qty, folder_id, created_at, updated_at)
       VALUES (@game, @name, @finish, @condition, @qty, @folder_id, @created_at, @updated_at)`
    )
    .run(row)
}

describe('initial schema', () => {
  it('creates folders and cards with the specified columns', () => {
    const db = openDatabase(':memory:')
    expect(columns(db, 'folders')).toEqual(['id', 'name', 'place', 'parent_id', 'created_at'])
    expect(columns(db, 'cards')).toEqual([
      'id',
      'game',
      'name',
      'name_en',
      'set_name',
      'set_code',
      'number',
      'rarity',
      'type',
      'lang',
      'finish',
      'condition',
      'qty',
      'folder_id',
      'position',
      'image_path',
      'official_image_url',
      'external_id',
      'price_ref',
      'price_currency',
      'price_updated_at',
      'notes',
      'created_at',
      'updated_at'
    ])
  })

  it('accepts valid enumerated values', () => {
    const db = openDatabase(':memory:')
    expect(() =>
      insertCard(db, { game: 'pokemon', finish: 'Reverse holo', condition: 'DMG' })
    ).not.toThrow()
  })

  it.each([
    ['game', { game: 'yugioh' }],
    ['condition', { condition: 'MINT' }],
    ['finish', { finish: 'Shiny' }],
    ['qty', { qty: 0 }]
  ])('rejects an invalid %s', (_name, overrides) => {
    const db = openDatabase(':memory:')
    expect(() => insertCard(db, overrides)).toThrow(/CHECK constraint/)
  })

  it('rejects a card pointing at a missing folder', () => {
    const db = openDatabase(':memory:')
    expect(() => insertCard(db, { folder_id: 999 })).toThrow(/FOREIGN KEY/)
  })

  it('rejects a folder pointing at a missing parent and restricts deleting a used parent', () => {
    const db = openDatabase(':memory:')
    expect(() =>
      db.prepare(`INSERT INTO folders (name, parent_id, created_at) VALUES ('x', 42, 'now')`).run()
    ).toThrow(/FOREIGN KEY/)

    db.prepare(`INSERT INTO folders (id, name, created_at) VALUES (1, 'root', 'now')`).run()
    db.prepare(`INSERT INTO folders (name, parent_id, created_at) VALUES ('child', 1, 'now')`).run()
    expect(() => db.prepare('DELETE FROM folders WHERE id = 1').run()).toThrow(/FOREIGN KEY/)
  })
})
