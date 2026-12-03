import type {
  BackupLegacyImportResult,
  ImportMode,
  LegacySource
} from '../../../../shared/backup'
import { AppError } from '../../../../shared/result'
import type { CardCreateRequest } from '../../../../shared/schemas'
import { createOrMergeCard } from '../../../db/cards'
import type { Db } from '../../../db/database'
import { detectAndMapLegacyCsv } from './detect'

function wipeInventory(db: Db): void {
  db.prepare('DELETE FROM cards').run()
  db.prepare('UPDATE folders SET parent_id = NULL').run()
  db.prepare('DELETE FROM folders').run()
}

function importCards(
  db: Db,
  cards: CardCreateRequest[]
): Omit<BackupLegacyImportResult, 'fileName' | 'mode' | 'source'> {
  let cardsCreated = 0
  let cardsMerged = 0
  let cardsSkipped = 0

  for (const card of cards) {
    try {
      const result = createOrMergeCard(db, card)
      if (result.merged) cardsMerged += 1
      else cardsCreated += 1
    } catch (error) {
      if (error instanceof AppError && (error.code === 'validation' || error.code === 'invalid_reference')) {
        cardsSkipped += 1
        continue
      }
      throw error
    }
  }

  return { foldersCreated: 0, cardsCreated, cardsMerged, cardsSkipped }
}

/**
 * Parses a Moxfield or Archidekt collection CSV and imports cards with the same
 * merge/replace semantics as native JSON (no folders from Tags).
 */
export function importLegacyCsv(
  db: Db,
  raw: string,
  mode: ImportMode,
  fileName: string
): BackupLegacyImportResult {
  const detected = detectAndMapLegacyCsv(raw)
  const cards: CardCreateRequest[] = []
  let preSkipped = 0
  for (const row of detected.rows) {
    if (row.ok) cards.push(row.card)
    else preSkipped += 1
  }

  if (cards.length === 0) {
    throw new AppError(
      'validation',
      'El CSV no contiene filas de cartas utilizables (nombre y cantidad válidos).'
    )
  }

  const source: LegacySource = detected.source
  if (mode === 'replace') {
    const run = db.transaction(() => {
      wipeInventory(db)
      return importCards(db, cards)
    })
    const body = run()
    return {
      fileName,
      mode,
      source,
      ...body,
      cardsSkipped: body.cardsSkipped + preSkipped
    }
  }

  const body = importCards(db, cards)
  return {
    fileName,
    mode,
    source,
    ...body,
    cardsSkipped: body.cardsSkipped + preSkipped
  }
}
