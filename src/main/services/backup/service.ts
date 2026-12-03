import { readFile, writeFile } from 'node:fs/promises'
import type {
  BackupExportInput,
  BackupExportResult,
  BackupImportInput,
  BackupImportResult,
  BackupLegacyImportInput,
  BackupLegacyImportResult
} from '../../../shared/backup'
import { listCards } from '../../db/cards'
import type { Db } from '../../db/database'
import { listFolders } from '../../db/folders'
import { cardsToCsv } from './csv'
import {
  createElectronBackupDialogs,
  displayFileName,
  requireOpenedPath,
  requireSavedPath
} from './dialogs'
import type { BackupDialogs } from './dialogs'
import { importNativeBackup, parseNativeBackupJson } from './import'
import { buildNativeBackup, nativeBackupToJson } from './json-export'
import { importLegacyCsv } from './legacy/import'
import { suggestedBackupName } from './paths'

export interface BackupService {
  exportCsv(input: BackupExportInput): Promise<BackupExportResult>
  exportJson(input: BackupExportInput): Promise<BackupExportResult>
  importJson(input: BackupImportInput): Promise<BackupImportResult>
  importLegacy(input: BackupLegacyImportInput): Promise<BackupLegacyImportResult>
}

export interface BackupServiceDeps {
  db: Db
  dialogs?: BackupDialogs
  writeFile?: (path: string, data: string) => Promise<void>
  readFile?: (path: string) => Promise<string>
}

export function createBackupService(deps: BackupServiceDeps): BackupService {
  const dialogs = deps.dialogs ?? createElectronBackupDialogs()
  const write = deps.writeFile ?? ((path, data) => writeFile(path, data, 'utf8'))
  const read = deps.readFile ?? ((path) => readFile(path, 'utf8'))

  return {
    async exportCsv(input) {
      const folders = listFolders(deps.db)
      const cards = listCards(deps.db)
      const defaultPath = input.suggestedName ?? suggestedBackupName('csv')
      const chosen = await dialogs.showSaveDialog({
        title: 'Exportar inventario a CSV',
        defaultPath,
        filters: [{ name: 'CSV', extensions: ['csv'] }]
      })
      const filePath = requireSavedPath(chosen)
      await write(filePath, cardsToCsv(cards, folders))
      return {
        fileName: displayFileName(filePath),
        folderCount: folders.length,
        cardCount: cards.length
      }
    },

    async exportJson(input) {
      const folders = listFolders(deps.db)
      const cards = listCards(deps.db)
      const document = buildNativeBackup(folders, cards)
      const defaultPath = input.suggestedName ?? suggestedBackupName('json')
      const chosen = await dialogs.showSaveDialog({
        title: 'Exportar respaldo JSON',
        defaultPath,
        filters: [{ name: 'JSON', extensions: ['json'] }]
      })
      const filePath = requireSavedPath(chosen)
      await write(filePath, nativeBackupToJson(document))
      return {
        fileName: displayFileName(filePath),
        folderCount: folders.length,
        cardCount: cards.length
      }
    },

    async importJson(input) {
      const chosen = await dialogs.showOpenDialog({
        title: 'Importar respaldo JSON',
        filters: [{ name: 'JSON', extensions: ['json'] }],
        properties: ['openFile']
      })
      const filePath = requireOpenedPath(chosen)
      const raw = await read(filePath)
      const document = parseNativeBackupJson(raw)
      return importNativeBackup(deps.db, document, input.mode, displayFileName(filePath))
    },

    async importLegacy(input) {
      const chosen = await dialogs.showOpenDialog({
        title: 'Importar CSV de Moxfield o Archidekt',
        filters: [{ name: 'CSV', extensions: ['csv'] }],
        properties: ['openFile']
      })
      const filePath = requireOpenedPath(chosen)
      const raw = await read(filePath)
      return importLegacyCsv(deps.db, raw, input.mode, displayFileName(filePath))
    }
  }
}
