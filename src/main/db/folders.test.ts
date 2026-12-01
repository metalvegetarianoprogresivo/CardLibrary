import { beforeEach, describe, expect, it } from 'vitest'
import { createCard, updateCard } from './cards'
import { openDatabase } from './database'
import type { Db } from './database'
import {
  createFolder,
  deleteFolder,
  folderStats,
  folderSubtreeIds,
  getFolder,
  listFolders,
  updateFolder
} from './folders'

let db: Db
beforeEach(() => {
  db = openDatabase(':memory:')
})

describe('createFolder', () => {
  it('creates a root folder with place and creation time', () => {
    const folder = createFolder(db, { name: 'Binder Magic', place: 'Estante 2', parent_id: null })
    expect(folder).toMatchObject({ name: 'Binder Magic', place: 'Estante 2', parent_id: null })
    expect(folder.id).toBeGreaterThan(0)
    expect(Number.isNaN(Date.parse(folder.created_at))).toBe(false)
  })

  it('creates a child of an existing folder', () => {
    const parent = createFolder(db, { name: 'Binder', place: null, parent_id: null })
    const child = createFolder(db, { name: 'Página 1', place: null, parent_id: parent.id })
    expect(child.parent_id).toBe(parent.id)
  })

  it('rejects empty and whitespace-only names', () => {
    expect(() => createFolder(db, { name: '', place: null, parent_id: null })).toThrow()
    expect(() => createFolder(db, { name: '   ', place: null, parent_id: null })).toThrow()
    expect(listFolders(db)).toHaveLength(0)
  })

  it('rejects a missing parent', () => {
    expect(() => createFolder(db, { name: 'x', place: null, parent_id: 999 })).toThrow(/padre/)
    expect(listFolders(db)).toHaveLength(0)
  })
})

describe('listFolders / getFolder', () => {
  it('returns every folder with the documented fields', () => {
    const root = createFolder(db, { name: 'Caja', place: null, parent_id: null })
    createFolder(db, { name: 'Divisor', place: 'Fondo', parent_id: root.id })
    const folders = listFolders(db)
    expect(folders).toHaveLength(2)
    for (const folder of folders) {
      expect(Object.keys(folder).sort()).toEqual(['created_at', 'id', 'name', 'parent_id', 'place'])
    }
  })

  it('fails with not_found for an unknown id', () => {
    expect(() => getFolder(db, 42)).toThrowError(expect.objectContaining({ code: 'not_found' }))
  })
})

describe('updateFolder', () => {
  it('persists a rename and a new place note', () => {
    const folder = createFolder(db, { name: 'Viejo', place: null, parent_id: null })
    const updated = updateFolder(db, folder.id, { name: 'Nuevo', place: 'Closet' })
    expect(updated).toMatchObject({ name: 'Nuevo', place: 'Closet' })
    expect(getFolder(db, folder.id)).toEqual(updated)
  })

  it('clears the place note when set to blank', () => {
    const folder = createFolder(db, { name: 'A', place: 'Aquí', parent_id: null })
    expect(updateFolder(db, folder.id, { place: '' }).place).toBeNull()
  })

  it('rejects setting a folder as its own parent', () => {
    const folder = createFolder(db, { name: 'A', place: null, parent_id: null })
    expect(() => updateFolder(db, folder.id, { parent_id: folder.id })).toThrowError(
      expect.objectContaining({ code: 'cycle' })
    )
  })

  it('rejects moving a folder under its own descendant and leaves the hierarchy unchanged', () => {
    const a = createFolder(db, { name: 'A', place: null, parent_id: null })
    const b = createFolder(db, { name: 'B', place: null, parent_id: a.id })
    const c = createFolder(db, { name: 'C', place: null, parent_id: b.id })

    expect(() => updateFolder(db, a.id, { parent_id: c.id })).toThrowError(
      expect.objectContaining({ code: 'cycle' })
    )
    expect(getFolder(db, a.id).parent_id).toBeNull()
    expect(getFolder(db, b.id).parent_id).toBe(a.id)
    expect(folderSubtreeIds(db, a.id).sort()).toEqual([a.id, b.id, c.id])
  })

  it('reparents to another branch and back to root', () => {
    const a = createFolder(db, { name: 'A', place: null, parent_id: null })
    const b = createFolder(db, { name: 'B', place: null, parent_id: null })
    expect(updateFolder(db, a.id, { parent_id: b.id }).parent_id).toBe(b.id)
    expect(updateFolder(db, a.id, { parent_id: null }).parent_id).toBeNull()
  })

  it('rejects a missing parent and unknown folder', () => {
    const a = createFolder(db, { name: 'A', place: null, parent_id: null })
    expect(() => updateFolder(db, a.id, { parent_id: 999 })).toThrow(/padre/)
    expect(() => updateFolder(db, 999, { name: 'x' })).toThrowError(
      expect.objectContaining({ code: 'not_found' })
    )
  })
})

describe('deleteFolder', () => {
  it('refuses to delete a folder with cards and deletes nothing', () => {
    const folder = createFolder(db, { name: 'Caja', place: null, parent_id: null })
    createCard(db, { game: 'mtg', name: 'Bolt', folder_id: folder.id })
    expect(() => deleteFolder(db, folder.id)).toThrowError(
      expect.objectContaining({ code: 'not_empty' })
    )
    expect(getFolder(db, folder.id)).toBeDefined()
  })

  it('refuses to delete a folder with subfolders', () => {
    const parent = createFolder(db, { name: 'P', place: null, parent_id: null })
    createFolder(db, { name: 'H', place: null, parent_id: parent.id })
    expect(() => deleteFolder(db, parent.id)).toThrowError(
      expect.objectContaining({ code: 'not_empty' })
    )
    expect(listFolders(db)).toHaveLength(2)
  })

  it('deletes an empty folder', () => {
    const folder = createFolder(db, { name: 'Vacía', place: null, parent_id: null })
    deleteFolder(db, folder.id)
    expect(listFolders(db)).toHaveLength(0)
  })

  it('reports not_found for unknown folders', () => {
    expect(() => deleteFolder(db, 5)).toThrowError(expect.objectContaining({ code: 'not_found' }))
  })
})

describe('folderStats', () => {
  it('returns empty for an empty database', () => {
    expect(folderStats(db)).toEqual([])
  })

  it('counts direct cards and children for nested folders', () => {
    const root = createFolder(db, { name: 'Binder', place: null, parent_id: null })
    const page = createFolder(db, { name: 'Página 1', place: null, parent_id: root.id })
    createFolder(db, { name: 'Página 2', place: null, parent_id: root.id })
    createCard(db, { game: 'mtg', name: 'En raíz', folder_id: root.id })
    createCard(db, { game: 'mtg', name: 'En página a', folder_id: page.id })
    createCard(db, { game: 'mtg', name: 'En página b', folder_id: page.id })
    createCard(db, { game: 'mtg', name: 'Sin carpeta' })

    const byId = new Map(folderStats(db).map((row) => [row.id, row]))
    expect(byId.get(root.id)).toEqual({
      id: root.id,
      direct_card_count: 1,
      child_folder_count: 2
    })
    expect(byId.get(page.id)).toEqual({
      id: page.id,
      direct_card_count: 2,
      child_folder_count: 0
    })
  })

  it('updates after cards leave and a child is deleted', () => {
    const root = createFolder(db, { name: 'Caja', place: null, parent_id: null })
    const child = createFolder(db, { name: 'Divisor', place: null, parent_id: root.id })
    const card = createCard(db, { game: 'mtg', name: 'Bolt', folder_id: root.id })
    updateCard(db, card.id, { folder_id: null })
    deleteFolder(db, child.id)
    expect(folderStats(db)).toEqual([
      { id: root.id, direct_card_count: 0, child_folder_count: 0 }
    ])
  })
})
