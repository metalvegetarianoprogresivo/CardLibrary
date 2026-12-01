import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  NativeBackupDocumentSchema
} from '../../../shared/backup'
import type { NativeBackupDocument } from '../../../shared/backup'
import type { Card, Folder } from '../../../shared/schemas'

/** Builds a native backup document. Local `image_path` is always omitted/null. */
export function buildNativeBackup(folders: Folder[], cards: Card[], exportedAt = new Date()): NativeBackupDocument {
  const document = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exported_at: exportedAt.toISOString(),
    folders: folders.map((folder) => ({
      id: folder.id,
      name: folder.name,
      place: folder.place,
      parent_id: folder.parent_id,
      created_at: folder.created_at
    })),
    cards: cards.map((card) => ({
      id: card.id,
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
      folder_id: card.folder_id,
      position: card.position,
      image_path: null,
      official_image_url: card.official_image_url,
      external_id: card.external_id,
      price_ref: card.price_ref,
      price_currency: card.price_currency,
      price_updated_at: card.price_updated_at,
      notes: card.notes,
      created_at: card.created_at,
      updated_at: card.updated_at
    }))
  }
  return NativeBackupDocumentSchema.parse(document)
}

export function nativeBackupToJson(document: NativeBackupDocument): string {
  return `${JSON.stringify(document, null, 2)}\n`
}
