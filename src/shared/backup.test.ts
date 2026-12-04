import { describe, expect, it } from 'vitest'
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  BackupExportInputSchema,
  BackupImportInputSchema,
  BackupLegacyImportInputSchema,
  NativeBackupDocumentSchema
} from './backup'

const validDoc = {
  format: BACKUP_FORMAT,
  version: BACKUP_VERSION,
  exported_at: '2026-12-01T00:00:00.000Z',
  folders: [
    {
      id: 1,
      name: 'Root',
      place: null,
      parent_id: null,
      created_at: '2026-01-01T00:00:00.000Z'
    }
  ],
  cards: [
    {
      id: 1,
      game: 'mtg',
      name: 'Bolt',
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
      folder_id: 1,
      position: null,
      image_path: null,
      official_image_url: null,
      external_id: null,
      price_ref: null,
      price_currency: null,
      price_updated_at: null,
      notes: null,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z'
    }
  ]
}

describe('backup schemas', () => {
  it('accepts a minimal valid native document', () => {
    expect(NativeBackupDocumentSchema.parse(validDoc).cards[0]!.name).toBe('Bolt')
  })

  it('rejects a missing card name', () => {
    const bad = structuredClone(validDoc)
    bad.cards[0]!.name = ''
    expect(() => NativeBackupDocumentSchema.parse(bad)).toThrow()
  })

  it('rejects a document without the native format', () => {
    expect(() => NativeBackupDocumentSchema.parse({ folders: [], cards: [] })).toThrow()
  })

  it('defaults export input and import mode', () => {
    expect(BackupExportInputSchema.parse(undefined)).toEqual({})
    expect(BackupImportInputSchema.parse({})).toEqual({ mode: 'merge' })
  })

  it('rejects an invalid import mode', () => {
    expect(() => BackupImportInputSchema.parse({ mode: 'upsert' })).toThrow()
  })

  it('defaults legacy import mode', () => {
    expect(BackupLegacyImportInputSchema.parse({})).toEqual({ mode: 'merge' })
  })
})
