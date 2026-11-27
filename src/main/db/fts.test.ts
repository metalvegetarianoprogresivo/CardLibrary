import { describe, expect, it } from 'vitest'
import { openDatabase } from './database'
import { rebuildSearchIndex } from './search'

function setup() {
  const db = openDatabase(':memory:')
  const insert = (name: string) =>
    Number(
      db
        .prepare(
          `INSERT INTO cards (game, name, created_at, updated_at) VALUES ('mtg', ?, 'now', 'now')`
        )
        .run(name).lastInsertRowid
    )
  const find = (term: string) =>
    (
      db.prepare('SELECT rowid FROM cards_fts WHERE cards_fts MATCH ?').all(`"${term}"*`) as {
        rowid: number
      }[]
    ).map((row) => row.rowid)
  return { db, insert, find }
}

describe('cards_fts', () => {
  it('indexes inserted cards immediately, ignoring accents and case', () => {
    const { insert, find } = setup()
    const id = insert('Pokémon Charizard')
    expect(find('pokemon')).toEqual([id])
    expect(find('CHAR')).toEqual([id])
  })

  it('reindexes on update', () => {
    const { db, insert, find } = setup()
    const id = insert('Lightning Bolt')
    db.prepare(`UPDATE cards SET name = 'Chain Lightning' WHERE id = ?`).run(id)
    expect(find('bolt')).toEqual([])
    expect(find('chain')).toEqual([id])
  })

  it('does not touch the index for unrelated column updates', () => {
    const { db, insert, find } = setup()
    const id = insert('Lightning Bolt')
    db.prepare('UPDATE cards SET qty = 5 WHERE id = ?').run(id)
    expect(find('light')).toEqual([id])
  })

  it('removes deleted cards from the index', () => {
    const { db, insert, find } = setup()
    const id = insert('Lightning Bolt')
    db.prepare('DELETE FROM cards WHERE id = ?').run(id)
    expect(find('lightning')).toEqual([])
  })

  it('rebuild restores a drifted index', () => {
    const { db, insert, find } = setup()
    const id = insert('Lightning Bolt')
    db.exec(`INSERT INTO cards_fts(cards_fts) VALUES ('delete-all')`)
    expect(find('lightning')).toEqual([])
    rebuildSearchIndex(db)
    expect(find('lightning')).toEqual([id])
  })
})
