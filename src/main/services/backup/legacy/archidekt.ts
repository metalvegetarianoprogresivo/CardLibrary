import { cellAt, headerIndexMap, type CsvTable } from '../csv-parse'
import {
  baseMtgCard,
  mapCondition,
  mapFinish,
  mapLanguage,
  parsePrice,
  parseQuantity
} from './map'
import type { LegacyRowResult } from './moxfield'

export function isArchidektCsv(headers: string[]): boolean {
  const set = new Set(headers.map((h) => h.trim().toLowerCase()))
  if (set.has('tradelist count') && set.has('edition') && !set.has('edition code')) {
    return false
  }
  const hasEditionCode = set.has('edition code')
  const hasScryfall = set.has('scryfall id')
  const hasFinish = set.has('finish')
  const hasQuantity = set.has('quantity')
  const hasName = set.has('name')
  if (!hasName || !hasQuantity) return false
  return hasEditionCode || (hasScryfall && (hasFinish || hasEditionCode))
}

export function mapArchidektRows(table: CsvTable): LegacyRowResult[] {
  const idx = headerIndexMap(table.headers)
  const col = {
    quantity: idx.get('quantity'),
    name: idx.get('name'),
    finish: idx.get('finish'),
    condition: idx.get('condition'),
    language: idx.get('language'),
    price: idx.get('purchase price'),
    tags: idx.get('tags'),
    editionName: idx.get('edition name'),
    editionCode: idx.get('edition code'),
    scryfall: idx.get('scryfall id'),
    collector: idx.get('collector number')
  }

  return table.rows.map((row) => {
    const name = cellAt(row, col.name)
    const qty = parseQuantity(cellAt(row, col.quantity))
    if (!name || qty === null) return { ok: false, reason: 'skip' as const }

    const scryfall = cellAt(row, col.scryfall)
    const tags = cellAt(row, col.tags)

    return {
      ok: true as const,
      card: baseMtgCard({
        name,
        qty,
        set_code: cellAt(row, col.editionCode) || null,
        set_name: cellAt(row, col.editionName) || null,
        number: cellAt(row, col.collector) || null,
        finish: mapFinish(cellAt(row, col.finish), 'archidekt'),
        condition: mapCondition(cellAt(row, col.condition)),
        lang: mapLanguage(cellAt(row, col.language)),
        price_ref: parsePrice(cellAt(row, col.price)),
        price_currency: null,
        price_updated_at: null,
        notes: tags || null,
        folder_id: null,
        position: null,
        name_en: null,
        rarity: null,
        type: null,
        official_image_url: null,
        external_id: scryfall ? `scryfall:${scryfall}` : null
      })
    }
  })
}
