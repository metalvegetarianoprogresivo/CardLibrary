import { describe, expect, it } from 'vitest'
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  type NativeBackupDocument
} from '../../../shared/backup'
import { AppError } from '../../../shared/result'
import { createCard, listCards } from '../../db/cards'
import { openDatabase } from '../../db/database'
import { createFolder, listFolders } from '../../db/folders'
import { importNativeBackup, parseNativeBackupJson } from './import'
import { buildNativeBackup, nativeBackupToJson } from './json-export'

function emptyDb() {
  return openDatabase(':memory:')
}

function sampleDoc(): NativeBackupDocument {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exported_at: '2026-12-01T00:00:00.000Z',
    folders: [
      {
        id: 10,
        name: 'Binder',
        place: 'Estante',
        parent_id: null,
        created_at: '2026-01-01T00:00:00.000Z'
      },
      {
        id: 11,
        name: 'Page',
        place: null,
        parent_id: 10,
        created_at: '2026-01-01T00:00:00.000Z'
      }
    ],
    cards: [
      {
        id: 100,
        game: 'mtg',
        name: 'Lightning Bolt',
        name_en: null,
        set_name: 'LEA',
        set_code: 'lea',
        number: '161',
        rarity: 'common',
        type: null,
        lang: 'en',
        finish: 'Normal',
        condition: 'NM',
        qty: 2,
        folder_id: 11,
        position: 'A1',
        image_path: null,
        official_image_url: null,
        external_id: 'scryfall:abc',
        price_ref: 1.5,
        price_currency: 'USD',
        price_updated_at: '2026-01-02T00:00:00.000Z',
        notes: null,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z'
      }
    ]
  }
}

describe('parseNativeBackupJson', () => {
  it('accepts a minimal valid document', () => {
    const doc = parseNativeBackupJson(nativeBackupToJson(sampleDoc()))
    expect(doc.cards).toHaveLength(1)
  })

  it('rejects non-native JSON', () => {
    expect(() => parseNativeBackupJson(JSON.stringify({ cards: [] }))).toThrow(AppError)
  })

  it('rejects a newer version before schema soft-fail', () => {
    expect(() =>
      parseNativeBackupJson(
        JSON.stringify({ ...sampleDoc(), version: BACKUP_VERSION + 5 })
      )
    ).toThrow(/más nueva/)
  })
})

describe('importNativeBackup', () => {
  it('imports into an empty database', () => {
    const db = emptyDb()
    const result = importNativeBackup(db, sampleDoc(), 'merge', 'sample.json')
    expect(result.foldersCreated).toBe(2)
    expect(result.cardsCreated).toBe(1)
    expect(listFolders(db).map((f) => f.name).sort()).toEqual(['Binder', 'Page'])
    expect(listCards(db)[0]).toMatchObject({ name: 'Lightning Bolt', qty: 2, image_path: null })
  })

  it('merges identical cards by quantity', () => {
    const db = emptyDb()
    const binder = createFolder(db, { name: 'Binder', place: null, parent_id: null })
    const page = createFolder(db, { name: 'Page', place: null, parent_id: binder.id })
    createCard(db, {
      game: 'mtg',
      name: 'Lightning Bolt',
      set_name: 'LEA',
      set_code: 'lea',
      number: '161',
      lang: 'en',
      finish: 'Normal',
      condition: 'NM',
      qty: 2,
      folder_id: page.id,
      position: 'A1'
    })
    const result = importNativeBackup(db, sampleDoc(), 'merge', 'sample.json')
    expect(result.cardsMerged).toBe(1)
    expect(result.cardsCreated).toBe(0)
    expect(listCards(db)).toHaveLength(1)
    expect(listCards(db)[0]!.qty).toBe(4)
  })

  it('keeps different positions as separate rows', () => {
    const db = emptyDb()
    importNativeBackup(db, sampleDoc(), 'merge', 'a.json')
    const second = sampleDoc()
    second.cards[0] = { ...second.cards[0]!, id: 101, position: 'B2', qty: 1 }
    importNativeBackup(db, second, 'merge', 'b.json')
    expect(listCards(db)).toHaveLength(2)
  })

  it('replace wipes prior inventory then imports', () => {
    const db = emptyDb()
    createFolder(db, { name: 'Old', place: null, parent_id: null })
    createCard(db, { game: 'pokemon', name: 'Pikachu' })
    const result = importNativeBackup(db, sampleDoc(), 'replace', 'sample.json')
    expect(result.mode).toBe('replace')
    expect(listFolders(db).map((f) => f.name)).toEqual(expect.arrayContaining(['Binder', 'Page']))
    expect(listFolders(db).some((f) => f.name === 'Old')).toBe(false)
    expect(listCards(db)).toHaveLength(1)
    expect(listCards(db)[0]!.name).toBe('Lightning Bolt')
  })

  it('rolls back replace when insert fails after wipe', () => {
    const db = emptyDb()
    createFolder(db, { name: 'Keep', place: null, parent_id: null })
    createCard(db, { game: 'mtg', name: 'Keep Me' })

    const bad = sampleDoc()
    // Force failure: card references a folder id that is not in folders[]
    bad.cards[0] = { ...bad.cards[0]!, folder_id: 999 }

    // ensureFolders only maps listed folders; card with unknown folder_id is skipped, not hard fail.
    // Use a transactional failure by mocking: call wipe then throw via invalid game through raw SQL path.
    // Instead, exercise transaction rollback with a deliberate throw inside a replace by using
    // a document that passes schema but breaks createFolder with empty name — schema forbids that.
    // Simulate by wrapping: import with a spy on createOrMerge isn't available; use corrupt parent cycle.
    bad.folders = [
      {
        id: 1,
        name: 'A',
        place: null,
        parent_id: 2,
        created_at: '2026-01-01T00:00:00.000Z'
      },
      {
        id: 2,
        name: 'B',
        place: null,
        parent_id: 1,
        created_at: '2026-01-01T00:00:00.000Z'
      }
    ]
    bad.cards = []

    // Cycle: sortFoldersParentFirst still emits both; createFolder for A needs parent 2 first.
    // visit(1) -> visit(2) -> visit(1) stops cycle; ordered may create B with parent A missing.
    expect(() => importNativeBackup(db, bad, 'replace', 'bad.json')).toThrow()
    expect(listCards(db).map((c) => c.name)).toEqual(['Keep Me'])
    expect(listFolders(db).map((f) => f.name)).toEqual(['Keep'])
  })

  it('round-trips through buildNativeBackup', () => {
    const db = emptyDb()
    importNativeBackup(db, sampleDoc(), 'merge', 'in.json')
    const exported = buildNativeBackup(listFolders(db), listCards(db))
    expect(exported.format).toBe(BACKUP_FORMAT)
    expect(exported.cards.every((c) => c.image_path === null)).toBe(true)
    const db2 = emptyDb()
    importNativeBackup(db2, exported, 'merge', 'out.json')
    expect(listCards(db2)).toHaveLength(1)
  })
})
