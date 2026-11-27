import { beforeEach, describe, expect, it } from 'vitest'
import { createCard, listCards, searchCards, updateCard } from './cards'
import { openDatabase } from './database'
import type { Db } from './database'
import { buildFtsQuery } from './search'

let db: Db
const names = (query: string) => searchCards(db, { query }).map((card) => card.name)

beforeEach(() => {
  db = openDatabase(':memory:')
  createCard(db, { game: 'pokemon', name: 'Charizard', set_name: 'Base Set', number: '4' })
  createCard(db, { game: 'pokemon', name: 'Pokémon Breeder', rarity: 'Uncommon' })
  createCard(db, { game: 'pokemon', name: 'Pikachu', name_en: 'Pikachu', position: 'Página 2' })
  createCard(db, { game: 'mtg', name: 'Lightning Bolt', set_name: 'Alpha', set_code: 'LEA' })
  createCard(db, { game: 'mtg', name: 'Bolt Bend', set_name: 'Zendikar' })
  createCard(db, { game: 'mtg', name: 'Lightning Helix' })
  createCard(db, { game: 'mtg', name: 'X-Men: "Wolverine"', set_name: 'Marvel' })
})

describe('buildFtsQuery', () => {
  it('builds quoted prefix terms joined by AND', () => {
    expect(buildFtsQuery('lightning bol')).toBe('"lightning"* "bol"*')
  })

  it('returns null for empty or symbol-only input', () => {
    expect(buildFtsQuery('')).toBeNull()
    expect(buildFtsQuery('   ')).toBeNull()
    expect(buildFtsQuery('"*:-()')).toBeNull()
  })

  it('strips characters that are meaningful to FTS5', () => {
    expect(buildFtsQuery('NEAR(a b) OR "x" -y *z col:val')).not.toMatch(/[()*:-]\w/)
  })
})

describe('searchCards', () => {
  it('matches by word prefix', () => {
    expect(names('char')).toEqual(['Charizard'])
  })

  it('is accent- and case-insensitive in both directions', () => {
    expect(names('pokemon')).toEqual(['Pokémon Breeder'])
    expect(names('Pokémon')).toEqual(['Pokémon Breeder'])
    expect(names('POKÉMON')).toEqual(['Pokémon Breeder'])
  })

  it('requires every term to match a word prefix', () => {
    expect(names('lightning bol')).toEqual(['Lightning Bolt'])
    expect(names('bol lightning')).toEqual(['Lightning Bolt'])
  })

  it('searches name_en, set name, set code, number, rarity and position', () => {
    expect(names('alpha')).toEqual(['Lightning Bolt'])
    expect(names('LEA')).toEqual(['Lightning Bolt'])
    expect(names('base')).toEqual(['Charizard'])
    expect(names('uncom')).toEqual(['Pokémon Breeder'])
    expect(names('página')).toEqual(['Pikachu'])
    expect(names('pagina 2')).toEqual(['Pikachu'])
    expect(names('4')).toContain('Charizard')
  })

  it('treats special characters as plain text without raising', () => {
    for (const text of [
      '"',
      "'",
      '*',
      ':',
      '-',
      'x-men',
      'wolverine"',
      '"wolverine"',
      'NEAR(',
      'a OR b',
      '^',
      '{'
    ]) {
      expect(() => searchCards(db, { query: text })).not.toThrow()
    }
    expect(names('x-men')).toEqual(['X-Men: "Wolverine"'])
    expect(names('"wolv*')).toEqual(['X-Men: "Wolverine"'])
  })

  it('returns the full sorted list for an empty search', () => {
    expect(names('')).toEqual(listCards(db).map((c) => c.name))
    expect(names('   ')).toHaveLength(7)
  })

  it('combines text with game filter and sort', () => {
    expect(searchCards(db, { query: 'light', game: 'pokemon' })).toHaveLength(0)
    expect(
      searchCards(db, { query: 'lightning', sort_by: 'name', sort_dir: 'desc' }).map((c) => c.name)
    ).toEqual(['Lightning Helix', 'Lightning Bolt'])
  })

  it('follows updates', () => {
    const [card] = searchCards(db, { query: 'charizard' })
    updateCard(db, card!.id, { name: 'Dragonite' })
    expect(names('charizard')).toEqual([])
    expect(names('dragon')).toEqual(['Dragonite'])
  })
})
