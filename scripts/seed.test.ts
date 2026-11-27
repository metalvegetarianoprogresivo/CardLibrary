import { describe, expect, it } from 'vitest'
import { listCards, searchCards } from '../src/main/db/cards'
import { openDatabase } from '../src/main/db/database'
import { listFolders } from '../src/main/db/folders'
import { seedDatabase } from './seed-data'

describe('seedDatabase', () => {
  it('inserts a folder hierarchy and cards for both games', () => {
    const db = openDatabase(':memory:')
    const summary = seedDatabase(db)

    expect(listFolders(db)).toHaveLength(summary.folders)
    expect(listFolders(db).some((folder) => folder.parent_id !== null)).toBe(true)
    expect(listCards(db)).toHaveLength(summary.cards)
    expect(listCards(db, { game: 'mtg' }).length).toBeGreaterThan(0)
    expect(listCards(db, { game: 'pokemon' }).length).toBeGreaterThan(0)
  })

  it('makes the documented searches return the expected cards', () => {
    const db = openDatabase(':memory:')
    seedDatabase(db)

    expect(searchCards(db, { query: 'char' }).map((c) => c.name)).toEqual([
      'Charizard',
      'Charmander'
    ])
    const pokemon = searchCards(db, { query: 'pokemon' }).map((c) => c.name)
    expect(pokemon).toContain('Entrenador Pokémon')
    expect(searchCards(db, { query: 'lightning bol' }).map((c) => c.name)).toEqual([
      'Lightning Bolt',
      'Rayo'
    ])
  })
})
