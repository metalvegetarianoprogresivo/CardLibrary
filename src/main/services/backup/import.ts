import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  NativeBackupDocumentSchema
} from '../../../shared/backup'
import type { BackupImportResult, ImportMode, NativeBackupDocument } from '../../../shared/backup'
import { AppError } from '../../../shared/result'
import type { CardCreateRequest } from '../../../shared/schemas'
import { createOrMergeCard } from '../../db/cards'
import type { Db } from '../../db/database'
import { createFolder, listFolders } from '../../db/folders'
import { sortFoldersParentFirst } from './paths'

export function parseNativeBackupJson(raw: string): NativeBackupDocument {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch {
    throw new AppError('validation', 'El archivo no es un JSON válido.')
  }

  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    'format' in parsed &&
    (parsed as { format: unknown }).format === BACKUP_FORMAT &&
    'version' in parsed &&
    typeof (parsed as { version: unknown }).version === 'number' &&
    (parsed as { version: number }).version > BACKUP_VERSION
  ) {
    throw new AppError(
      'validation',
      'Este respaldo es de una versión más nueva de la aplicación y no se puede importar.'
    )
  }

  const result = NativeBackupDocumentSchema.safeParse(parsed)
  if (!result.success) {
    throw new AppError(
      'validation',
      'El archivo no es un respaldo nativo válido de Card Inventory.'
    )
  }
  return result.data
}

function findChildFolderId(
  folders: { id: number; name: string; parent_id: number | null }[],
  parentId: number | null,
  name: string
): number | undefined {
  return folders.find((folder) => folder.parent_id === parentId && folder.name === name)?.id
}

function wipeInventory(db: Db): void {
  db.prepare('DELETE FROM cards').run()
  db.prepare('UPDATE folders SET parent_id = NULL').run()
  db.prepare('DELETE FROM folders').run()
}

/**
 * Ensures each backup folder exists in the DB (matched by name path under parent) and returns
 * a map from file-local folder id to database id.
 */
function ensureFolders(
  db: Db,
  document: NativeBackupDocument
): { idMap: Map<number, number>; foldersCreated: number } {
  const idMap = new Map<number, number>()
  let foldersCreated = 0
  let known = listFolders(db)

  for (const folder of sortFoldersParentFirst(document.folders)) {
    const parentDbId =
      folder.parent_id === null ? null : (idMap.get(folder.parent_id) ?? null)
    if (folder.parent_id !== null && parentDbId === null) {
      throw new AppError('validation', 'El respaldo tiene carpetas con padre desconocido.')
    }

    const existingId = findChildFolderId(known, parentDbId, folder.name)
    if (existingId !== undefined) {
      idMap.set(folder.id, existingId)
      continue
    }

    const created = createFolder(db, {
      name: folder.name,
      place: folder.place,
      parent_id: parentDbId
    })
    idMap.set(folder.id, created.id)
    foldersCreated += 1
    known = listFolders(db)
  }

  return { idMap, foldersCreated }
}

function cardRequest(
  card: NativeBackupDocument['cards'][number],
  folderId: number | null
): CardCreateRequest {
  return {
    game: card.game,
    name: card.name,
    name_en: card.name_en,
    set_name: card.set_name,
    set_code: card.set_code,
    number: card.number,
    rarity: card.rarity,
    type: card.type,
    lang: card.lang,
    finish: card.finish,
    condition: card.condition,
    qty: card.qty,
    folder_id: folderId,
    position: card.position,
    image_path: null,
    official_image_url: card.official_image_url,
    external_id: card.external_id,
    price_ref: card.price_ref,
    price_currency: card.price_currency,
    price_updated_at: card.price_updated_at,
    notes: card.notes
  }
}

export function importNativeBackup(
  db: Db,
  document: NativeBackupDocument,
  mode: ImportMode,
  fileName: string
): BackupImportResult {
  if (mode === 'replace') {
    const run = db.transaction(() => {
      wipeInventory(db)
      return importMergeBody(db, document)
    })
    const body = run()
    return { fileName, mode, ...body }
  }

  return { fileName, mode, ...importMergeBody(db, document) }
}

function importMergeBody(
  db: Db,
  document: NativeBackupDocument
): Omit<BackupImportResult, 'fileName' | 'mode'> {
  const { idMap, foldersCreated } = ensureFolders(db, document)
  let cardsCreated = 0
  let cardsMerged = 0
  let cardsSkipped = 0

  for (const card of document.cards) {
    try {
      const folderId =
        card.folder_id === null ? null : (idMap.get(card.folder_id) ?? null)
      if (card.folder_id !== null && folderId === null) {
        cardsSkipped += 1
        continue
      }
      const result = createOrMergeCard(db, cardRequest(card, folderId))
      if (result.merged) cardsMerged += 1
      else cardsCreated += 1
    } catch (error) {
      if (error instanceof AppError && error.code === 'validation') {
        cardsSkipped += 1
        continue
      }
      if (error instanceof AppError && error.code === 'invalid_reference') {
        cardsSkipped += 1
        continue
      }
      throw error
    }
  }

  return { foldersCreated, cardsCreated, cardsMerged, cardsSkipped }
}
