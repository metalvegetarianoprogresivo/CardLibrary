import type { CardCreateRequest } from '../../../../shared/schemas'
import { cellAt, headerIndexMap, type CsvTable } from '../csv-parse'
import {
  baseMtgCard,
  isTruthyFlag,
  mapCondition,
  mapFinish,
  mapLanguage,
  parsePrice,
  parseQuantity
} from './map'

export function isMoxfieldCsv(headers: string[]): boolean {
  const set = new Set(headers.map((h) => h.trim().toLowerCase()))
  const hasEdition = set.has('edition')
  const hasCollector = set.has('collector number')
  const hasTradelist = set.has('tradelist count')
  const hasCount = set.has('count')
  const looksArchidekt = set.has('edition code') || set.has('scryfall id')
  if (looksArchidekt) return false
  if (hasTradelist && hasEdition && hasCollector) return true
  return hasCount && hasEdition && hasCollector && set.has('name')
}

export type LegacyRowResult =
  | { ok: true; card: CardCreateRequest }
  | { ok: false; reason: 'skip' }

export function mapMoxfieldRows(table: CsvTable): LegacyRowResult[] {
  const idx = headerIndexMap(table.headers)
  const col = {
    count: idx.get('count'),
    name: idx.get('name'),
    edition: idx.get('edition'),
    condition: idx.get('condition'),
    language: idx.get('language'),
    foil: idx.get('foil'),
    tags: idx.get('tags'),
    collector: idx.get('collector number'),
    alter: idx.get('alter'),
    proxy: idx.get('proxy'),
    price: idx.get('purchase price')
  }

  return table.rows.map((row) => {
    if (isTruthyFlag(cellAt(row, col.proxy))) return { ok: false, reason: 'skip' as const }
    const name = cellAt(row, col.name)
    const qty = parseQuantity(cellAt(row, col.count))
    if (!name || qty === null) return { ok: false, reason: 'skip' as const }

    const tags = cellAt(row, col.tags)
    const alter = isTruthyFlag(cellAt(row, col.alter))
    const noteParts = [tags || null, alter ? 'Alter' : null].filter(Boolean)

    return {
      ok: true as const,
      card: baseMtgCard({
        name,
        qty,
        set_code: cellAt(row, col.edition) || null,
        set_name: null,
        number: cellAt(row, col.collector) || null,
        finish: mapFinish(cellAt(row, col.foil), 'moxfield'),
        condition: mapCondition(cellAt(row, col.condition)),
        lang: mapLanguage(cellAt(row, col.language)),
        price_ref: parsePrice(cellAt(row, col.price)),
        price_currency: null,
        price_updated_at: null,
        notes: noteParts.length > 0 ? noteParts.join(' · ') : null,
        folder_id: null,
        position: null,
        name_en: null,
        rarity: null,
        type: null,
        official_image_url: null,
        external_id: null
      })
    }
  })
}
