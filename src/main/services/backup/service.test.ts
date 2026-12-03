import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { BACKUP_FORMAT, BACKUP_VERSION } from '../../../shared/backup'
import { AppError } from '../../../shared/result'
import { createCard } from '../../db/cards'
import { openDatabase } from '../../db/database'
import { createFolder } from '../../db/folders'
import type { BackupDialogs } from './dialogs'
import { createBackupService } from './service'

function dialogs(overrides: Partial<BackupDialogs> = {}): BackupDialogs {
  return {
    showSaveDialog: vi.fn(async () => ({ canceled: true })),
    showOpenDialog: vi.fn(async () => ({ canceled: true, filePaths: [] })),
    ...overrides
  }
}

describe('createBackupService', () => {
  it('exports JSON without secrets or image paths when dialog confirms', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'backup-svc-'))
    const db = openDatabase(':memory:')
    const folder = createFolder(db, { name: 'Binder', place: null, parent_id: null })
    createCard(db, {
      game: 'mtg',
      name: 'Bolt',
      folder_id: folder.id,
      image_path: 'local.jpg'
    })
    const target = join(dir, 'out.json')
    const settingsCipher = 'ENCRYPTED-SECRET-BLOB-xyz'
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ key: settingsCipher }), 'utf8')

    const service = createBackupService({
      db,
      dialogs: dialogs({
        showSaveDialog: vi.fn(async () => ({ canceled: false, filePath: target }))
      })
    })
    const result = await service.exportJson({})
    expect(result.fileName).toBe('out.json')
    expect(result.cardCount).toBe(1)
    const body = readFileSync(target, 'utf8')
    expect(body).toContain(BACKUP_FORMAT)
    expect(body).not.toContain('local.jpg')
    expect(body).not.toContain(settingsCipher)
    expect(JSON.parse(body).cards[0].image_path).toBeNull()
  })

  it('returns cancelled when the save dialog is dismissed', async () => {
    const service = createBackupService({
      db: openDatabase(':memory:'),
      dialogs: dialogs()
    })
    await expect(service.exportCsv({})).rejects.toBeInstanceOf(AppError)
    await expect(service.exportCsv({})).rejects.toMatchObject({ code: 'cancelled' })
  })

  it('imports a confirmed native file in merge mode', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'backup-imp-'))
    const file = join(dir, 'in.json')
    writeFileSync(
      file,
      JSON.stringify({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exported_at: '2026-12-01T00:00:00.000Z',
        folders: [],
        cards: [
          {
            id: 1,
            game: 'pokemon',
            name: 'Pikachu',
            name_en: null,
            set_name: null,
            set_code: null,
            number: null,
            rarity: null,
            type: null,
            lang: null,
            finish: 'Normal',
            condition: 'NM',
            qty: 3,
            folder_id: null,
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
      }),
      'utf8'
    )
    const db = openDatabase(':memory:')
    const service = createBackupService({
      db,
      dialogs: dialogs({
        showOpenDialog: vi.fn(async () => ({ canceled: false, filePaths: [file] }))
      })
    })
    const result = await service.importJson({ mode: 'merge' })
    expect(result.cardsCreated).toBe(1)
    expect(result.fileName).toBe('in.json')
  })

  it('imports a confirmed Moxfield CSV via importLegacy', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'backup-leg-'))
    const file = join(dir, 'mox.csv')
    writeFileSync(
      file,
      `Count,Tradelist Count,Name,Edition,Condition,Language,Foil,Tags,Last Modified,Collector Number,Alter,Proxy,Purchase Price
1,0,Bolt,lea,NM,en,,,2025-01-01,161,False,False,
`,
      'utf8'
    )
    const db = openDatabase(':memory:')
    const service = createBackupService({
      db,
      dialogs: dialogs({
        showOpenDialog: vi.fn(async () => ({ canceled: false, filePaths: [file] }))
      })
    })
    const result = await service.importLegacy({ mode: 'merge' })
    expect(result.source).toBe('moxfield')
    expect(result.cardsCreated).toBe(1)
    expect(result.fileName).toBe('mox.csv')
  })
})
