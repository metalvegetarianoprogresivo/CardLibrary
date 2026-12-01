import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  bulkMoveCards,
  createCard,
  createOrMergeCard,
  deleteCard,
  getCard,
  listCards,
  searchCards,
  updateCard
} from './cards'
import { openDatabase } from './database'
import type { Db } from './database'
import { createFolder } from './folders'

let db: Db
beforeEach(() => {
  db = openDatabase(':memory:')
})
afterEach(() => {
  vi.useRealTimers()
})

const count = () => (db.prepare('SELECT COUNT(*) AS n FROM cards').get() as { n: number }).n

describe('createCard', () => {
  it('applies defaults for a minimal card', () => {
    const card = createCard(db, { game: 'mtg', name: 'Lightning Bolt' })
    expect(card).toMatchObject({
      game: 'mtg',
      name: 'Lightning Bolt',
      qty: 1,
      finish: 'Normal',
      condition: 'NM',
      folder_id: null
    })
    expect(card.created_at).toBe(card.updated_at)
    expect(Number.isNaN(Date.parse(card.created_at))).toBe(false)
  })

  it('rejects invalid enumerations and quantities', () => {
    expect(() => createCard(db, { game: 'mtg', name: 'x', condition: 'MINT' as never })).toThrow()
    expect(() => createCard(db, { game: 'mtg', name: 'x', finish: 'Shiny' as never })).toThrow()
    expect(() => createCard(db, { game: 'mtg', name: 'x', qty: 0 })).toThrow()
    expect(() => createCard(db, { game: 'mtg', name: 'x', qty: 1.5 })).toThrow()
    expect(count()).toBe(0)
  })

  it('rejects a folder that does not exist', () => {
    expect(() => createCard(db, { game: 'mtg', name: 'x', folder_id: 77 })).toThrowError(
      expect.objectContaining({ code: 'invalid_reference' })
    )
  })
})

describe('identical card merge', () => {
  const base = {
    game: 'mtg',
    name: 'Lightning Bolt',
    set_name: 'Alpha',
    set_code: 'LEA',
    number: '161',
    lang: 'en'
  } as const

  it('adds the quantity to an identical card instead of creating a row', () => {
    const first = createCard(db, { ...base, qty: 2 })
    const merged = createCard(db, { ...base, qty: 1 })
    expect(merged.id).toBe(first.id)
    expect(merged.qty).toBe(3)
    expect(count()).toBe(1)
  })

  it('creates a separate card when only the position differs', () => {
    createCard(db, { ...base, position: 'Página 1' })
    createCard(db, { ...base, position: 'Página 2' })
    expect(count()).toBe(2)
  })

  it.each([
    ['finish', { finish: 'Foil' }],
    ['condition', { condition: 'LP' }],
    ['lang', { lang: 'es' }],
    ['number', { number: '162' }],
    ['set_code', { set_code: 'LEB' }]
  ] as const)('does not merge when %s differs', (_field, override) => {
    createCard(db, base)
    createCard(db, { ...base, ...override })
    expect(count()).toBe(2)
  })

  it('does not merge across folders but does within one', () => {
    const folder = createFolder(db, { name: 'F', place: null, parent_id: null })
    createCard(db, base)
    createCard(db, { ...base, folder_id: folder.id })
    expect(count()).toBe(2)
    createCard(db, { ...base, folder_id: folder.id })
    expect(count()).toBe(2)
  })

  it('treats absent optional fields as equal', () => {
    createCard(db, { game: 'pokemon', name: 'Pikachu' })
    const merged = createCard(db, { game: 'pokemon', name: 'Pikachu', qty: 4 })
    expect(merged.qty).toBe(5)
    expect(count()).toBe(1)
  })

  it('treats blank and missing optional values as equal', () => {
    createCard(db, { game: 'pokemon', name: 'Pikachu', position: '' })
    createCard(db, { game: 'pokemon', name: 'Pikachu' })
    expect(count()).toBe(1)
  })
})

describe('createOrMergeCard', () => {
  const base = { game: 'mtg', name: 'Lightning Bolt', set_code: 'M11', number: '149' } as const

  it('reports a new card and keeps its image', () => {
    const result = createOrMergeCard(db, { ...base, image_path: 'a.jpg' })
    expect(result).toMatchObject({ merged: false, imageKept: true, card: { image_path: 'a.jpg' } })
  })

  it('reports a new card without image as not keeping one', () => {
    expect(createOrMergeCard(db, base)).toMatchObject({ merged: false, imageKept: false })
  })

  it('merges into a card that has an image and keeps the existing image', () => {
    createOrMergeCard(db, { ...base, image_path: 'old.jpg', qty: 2 })
    const result = createOrMergeCard(db, { ...base, image_path: 'new.jpg', qty: 1 })
    expect(result).toMatchObject({
      merged: true,
      imageKept: false,
      card: { qty: 3, image_path: 'old.jpg' }
    })
    expect(count()).toBe(1)
  })

  it('merges into a card without an image and takes the incoming one', () => {
    createOrMergeCard(db, base)
    const result = createOrMergeCard(db, { ...base, image_path: 'new.jpg' })
    expect(result).toMatchObject({
      merged: true,
      imageKept: true,
      card: { qty: 2, image_path: 'new.jpg' }
    })
  })

  it('does not use the image to decide identity', () => {
    createOrMergeCard(db, { ...base, image_path: 'one.jpg' })
    createOrMergeCard(db, { ...base, image_path: 'two.jpg' })
    expect(count()).toBe(1)
  })

  it('leaves the public createCard returning just the card', () => {
    expect(createCard(db, base)).toMatchObject({ name: 'Lightning Bolt', qty: 1 })
  })
})

describe('catalog fields on merge', () => {
  const base = {
    game: 'mtg',
    name: 'Lightning Bolt',
    set_name: 'Alpha',
    set_code: 'LEA',
    number: '161',
    lang: 'en'
  } as const
  const priced = (price: number, updatedAt: string | null) => ({
    price_ref: price,
    price_currency: 'USD',
    price_updated_at: updatedAt
  })

  it('fills a missing external id and official image from the incoming card', () => {
    const first = createCard(db, { ...base, qty: 1 })
    const merged = createCard(db, {
      ...base,
      qty: 1,
      external_id: 'scryfall:bolt-lea',
      official_image_url: 'https://cards.scryfall.io/normal/front/bolt.jpg'
    })
    expect(merged.id).toBe(first.id)
    expect(merged).toMatchObject({
      external_id: 'scryfall:bolt-lea',
      official_image_url: 'https://cards.scryfall.io/normal/front/bolt.jpg'
    })
  })

  it('keeps an existing external id and image when the incoming card has others', () => {
    createCard(db, {
      ...base,
      external_id: 'scryfall:old',
      official_image_url: 'https://cards.scryfall.io/old.jpg'
    })
    const merged = createCard(db, {
      ...base,
      external_id: 'scryfall:new',
      official_image_url: 'https://cards.scryfall.io/new.jpg'
    })
    expect(merged).toMatchObject({
      external_id: 'scryfall:old',
      official_image_url: 'https://cards.scryfall.io/old.jpg'
    })
  })

  it('takes the newer reference price and its currency and time', () => {
    createCard(db, { ...base, ...priced(1, '2026-11-01T00:00:00.000Z') })
    const merged = createCard(db, { ...base, ...priced(2.5, '2026-11-20T00:00:00.000Z') })
    expect(merged).toMatchObject({
      price_ref: 2.5,
      price_currency: 'USD',
      price_updated_at: '2026-11-20T00:00:00.000Z'
    })
  })

  it('keeps a stored price when the incoming one is older', () => {
    createCard(db, { ...base, ...priced(2.5, '2026-11-20T00:00:00.000Z') })
    const merged = createCard(db, { ...base, ...priced(1, '2026-11-01T00:00:00.000Z') })
    expect(merged).toMatchObject({ price_ref: 2.5, price_updated_at: '2026-11-20T00:00:00.000Z' })
  })

  it('never replaces a stored price with a missing one', () => {
    createCard(db, { ...base, ...priced(2.5, '2026-11-20T00:00:00.000Z') })
    const merged = createCard(db, {
      ...base,
      price_ref: null,
      price_currency: null,
      price_updated_at: null
    })
    expect(merged).toMatchObject({ price_ref: 2.5, price_currency: 'USD' })
  })

  it('takes an incoming price when the stored card has none', () => {
    createCard(db, { ...base })
    const merged = createCard(db, { ...base, ...priced(0.4, '2026-11-02T00:00:00.000Z') })
    expect(merged).toMatchObject({ price_ref: 0.4, price_updated_at: '2026-11-02T00:00:00.000Z' })
  })

  it('keeps the identity of the merged card when only catalog fields differ', () => {
    const first = createCard(db, { ...base, external_id: 'scryfall:a' })
    const merged = createCard(db, { ...base, external_id: 'scryfall:b' })
    expect(merged.id).toBe(first.id)
    expect(count()).toBe(1)
  })
})

describe('getCard / deleteCard', () => {
  it('returns not_found for unknown ids', () => {
    expect(() => getCard(db, 1)).toThrowError(expect.objectContaining({ code: 'not_found' }))
    expect(() => deleteCard(db, 1)).toThrowError(expect.objectContaining({ code: 'not_found' }))
  })

  it('removes a deleted card from lists and search', () => {
    const card = createCard(db, { game: 'mtg', name: 'Bolt' })
    deleteCard(db, card.id)
    expect(listCards(db)).toHaveLength(0)
    expect(searchCards(db, { query: 'bolt' })).toHaveLength(0)
  })
})

describe('updateCard', () => {
  it('persists edits and refreshes updated_at', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T10:00:00.000Z'))
    const card = createCard(db, { game: 'mtg', name: 'Bolt' })

    vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'))
    const updated = updateCard(db, card.id, { name: 'Chain Lightning', position: 'Página 3' })

    expect(updated).toMatchObject({ name: 'Chain Lightning', position: 'Página 3' })
    expect(updated.created_at).toBe(card.created_at)
    expect(updated.updated_at).not.toBe(card.updated_at)
    expect(updated.updated_at).toBe('2026-01-02T10:00:00.000Z')
  })

  it('keeps untouched fields and allows clearing nullable ones', () => {
    const card = createCard(db, { game: 'mtg', name: 'Bolt', position: 'P1', qty: 3 })
    const updated = updateCard(db, card.id, { position: null })
    expect(updated.position).toBeNull()
    expect(updated.qty).toBe(3)
  })

  it('rejects a folder that does not exist and leaves the card unchanged', () => {
    const card = createCard(db, { game: 'mtg', name: 'Bolt' })
    expect(() => updateCard(db, card.id, { folder_id: 99 })).toThrowError(
      expect.objectContaining({ code: 'invalid_reference' })
    )
    expect(getCard(db, card.id)).toEqual(card)
  })

  it('re-validates the resulting card', () => {
    const card = createCard(db, { game: 'mtg', name: 'Bolt' })
    expect(() => updateCard(db, card.id, { name: '   ' })).toThrow()
    expect(() => updateCard(db, card.id, { qty: 0 })).toThrow()
    expect(getCard(db, card.id)).toEqual(card)
  })

  it('reports not_found for unknown ids', () => {
    expect(() => updateCard(db, 123, { name: 'x' })).toThrowError(
      expect.objectContaining({ code: 'not_found' })
    )
  })
})

describe('listCards', () => {
  it('filters by game', () => {
    createCard(db, { game: 'mtg', name: 'Bolt' })
    createCard(db, { game: 'pokemon', name: 'Pikachu' })
    expect(listCards(db, { game: 'pokemon' }).map((c) => c.name)).toEqual(['Pikachu'])
  })

  it('filters by folder, optionally with descendants', () => {
    const root = createFolder(db, { name: 'Binder', place: null, parent_id: null })
    const page = createFolder(db, { name: 'Página 1', place: null, parent_id: root.id })
    const other = createFolder(db, { name: 'Otra', place: null, parent_id: null })
    createCard(db, { game: 'mtg', name: 'En raíz', folder_id: root.id })
    createCard(db, { game: 'mtg', name: 'En página', folder_id: page.id })
    createCard(db, { game: 'mtg', name: 'En otra', folder_id: other.id })
    createCard(db, { game: 'mtg', name: 'Sin carpeta' })

    expect(listCards(db, { folder_id: root.id }).map((c) => c.name)).toEqual(['En raíz'])
    expect(
      listCards(db, { folder_id: root.id, include_descendants: true }).map((c) => c.name)
    ).toEqual(['En página', 'En raíz'])
  })

  it('sorts by name ignoring accents and case', () => {
    for (const name of ['zubat', 'Éevee', 'abra', 'Ámbar', 'eevee tag']) {
      createCard(db, { game: 'pokemon', name })
    }
    expect(listCards(db, { sort_by: 'name' }).map((c) => c.name)).toEqual([
      'abra',
      'Ámbar',
      'Éevee',
      'eevee tag',
      'zubat'
    ])
    expect(listCards(db, { sort_by: 'name', sort_dir: 'desc' }).map((c) => c.name)[0]).toBe('zubat')
  })

  it('sorts by number numerically, by set, by rarity and by creation date', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    createCard(db, { game: 'mtg', name: 'A', number: '10', set_name: 'Zendikar', rarity: 'rare' })
    vi.setSystemTime(new Date('2026-01-02T00:00:00Z'))
    createCard(db, { game: 'mtg', name: 'B', number: '9', set_name: 'Ámbar', rarity: 'common' })
    vi.setSystemTime(new Date('2026-01-03T00:00:00Z'))
    createCard(db, { game: 'mtg', name: 'C', number: '100', set_name: 'Bolsa', rarity: 'uncommon' })

    const names = (sort_by: 'number' | 'set' | 'rarity' | 'created_at', sort_dir?: 'desc') =>
      listCards(db, { sort_by, sort_dir }).map((c) => c.name)
    expect(names('number')).toEqual(['B', 'A', 'C'])
    expect(names('set')).toEqual(['B', 'C', 'A'])
    expect(names('rarity')).toEqual(['B', 'A', 'C'])
    expect(names('created_at', 'desc')).toEqual(['C', 'B', 'A'])
  })
})

describe('bulkMoveCards', () => {
  it('moves cards to a folder and keeps positions when omitted', () => {
    const folder = createFolder(db, { name: 'Binder', place: null, parent_id: null })
    const a = createCard(db, { game: 'mtg', name: 'A', position: 'P1' })
    const b = createCard(db, { game: 'mtg', name: 'B', position: 'P2' })
    const result = bulkMoveCards(db, { card_ids: [a.id, b.id], folder_id: folder.id })
    expect(result).toEqual({ moved: 2, merged: 0 })
    expect(getCard(db, a.id)).toMatchObject({ folder_id: folder.id, position: 'P1' })
    expect(getCard(db, b.id)).toMatchObject({ folder_id: folder.id, position: 'P2' })
  })

  it('sets a shared position override and can clear the folder', () => {
    const folder = createFolder(db, { name: 'Caja', place: null, parent_id: null })
    const card = createCard(db, {
      game: 'mtg',
      name: 'Bolt',
      folder_id: folder.id,
      position: 'Old'
    })
    bulkMoveCards(db, { card_ids: [card.id], folder_id: folder.id, position: 'Nueva' })
    expect(getCard(db, card.id).position).toBe('Nueva')
    bulkMoveCards(db, { card_ids: [card.id], folder_id: null, position: null })
    expect(getCard(db, card.id)).toMatchObject({ folder_id: null, position: null })
  })

  it('aborts when a card or destination folder is missing', () => {
    const folder = createFolder(db, { name: 'Caja', place: null, parent_id: null })
    const card = createCard(db, { game: 'mtg', name: 'Bolt', position: 'P1' })
    expect(() => bulkMoveCards(db, { card_ids: [card.id, 999], folder_id: folder.id })).toThrowError(
      expect.objectContaining({ code: 'not_found' })
    )
    expect(getCard(db, card.id)).toMatchObject({ folder_id: null, position: 'P1' })
    expect(() => bulkMoveCards(db, { card_ids: [card.id], folder_id: 99 })).toThrowError(
      expect.objectContaining({ code: 'invalid_reference' })
    )
    expect(getCard(db, card.id)).toMatchObject({ folder_id: null })
  })

  it('dedupes ids and merges identical cards after a move', () => {
    const folder = createFolder(db, { name: 'Binder', place: null, parent_id: null })
    const a = createCard(db, {
      game: 'mtg',
      name: 'Bolt',
      folder_id: null,
      position: 'P1',
      qty: 2
    })
    const b = createCard(db, {
      game: 'mtg',
      name: 'Bolt',
      folder_id: folder.id,
      position: 'P1',
      qty: 3
    })
    const result = bulkMoveCards(db, {
      card_ids: [a.id, a.id],
      folder_id: folder.id
    })
    expect(result.moved).toBe(1)
    expect(result.merged).toBe(1)
    expect(count()).toBe(1)
    const survivor = listCards(db)[0]!
    expect(survivor.qty).toBe(5)
    expect(survivor.folder_id).toBe(folder.id)
    expect(survivor.position).toBe('P1')
    expect(survivor.id).toBe(Math.min(a.id, b.id))
  })

  it('merges two selected cards that become identical', () => {
    const folder = createFolder(db, { name: 'Destino', place: null, parent_id: null })
    const a = createCard(db, { game: 'mtg', name: 'Bolt', position: 'X', qty: 1 })
    const b = createCard(db, { game: 'mtg', name: 'Bolt', position: 'Y', qty: 4 })
    const result = bulkMoveCards(db, {
      card_ids: [a.id, b.id],
      folder_id: folder.id,
      position: 'Same'
    })
    expect(result).toEqual({ moved: 2, merged: 1 })
    expect(count()).toBe(1)
    expect(listCards(db)[0]).toMatchObject({
      qty: 5,
      folder_id: folder.id,
      position: 'Same'
    })
  })
})
