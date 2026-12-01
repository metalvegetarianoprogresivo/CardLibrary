import { CSV_HEADERS } from '../../../shared/backup'
import type { Card, Folder } from '../../../shared/schemas'
import { folderPathMap } from './paths'

function escapeCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`
  return value
}

function cell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  return escapeCell(String(value))
}

/** Builds a UTF-8 CSV string with header row. Omits local image paths. */
export function cardsToCsv(cards: Card[], folders: Folder[]): string {
  const paths = folderPathMap(folders)
  const lines = [CSV_HEADERS.join(',')]
  for (const card of cards) {
    const folderPath = card.folder_id !== null ? (paths.get(card.folder_id) ?? '') : ''
    const row = [
      cell(card.game),
      cell(card.name),
      cell(card.name_en),
      cell(card.set_name),
      cell(card.set_code),
      cell(card.number),
      cell(card.rarity),
      cell(card.type),
      cell(card.lang),
      cell(card.finish),
      cell(card.condition),
      cell(card.qty),
      cell(folderPath),
      cell(card.position),
      cell(card.notes),
      cell(card.external_id),
      cell(card.official_image_url),
      cell(card.price_ref),
      cell(card.price_currency),
      cell(card.price_updated_at),
      cell(card.created_at),
      cell(card.updated_at)
    ]
    lines.push(row.join(','))
  }
  return `${lines.join('\n')}\n`
}
