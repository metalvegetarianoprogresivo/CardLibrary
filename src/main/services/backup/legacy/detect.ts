import type { LegacySource } from '../../../../shared/backup'
import { AppError } from '../../../../shared/result'
import { parseCsv, type CsvTable } from '../csv-parse'
import { isArchidektCsv, mapArchidektRows } from './archidekt'
import { isMoxfieldCsv, mapMoxfieldRows, type LegacyRowResult } from './moxfield'

export type DetectedLegacyCsv = {
  source: LegacySource
  table: CsvTable
  rows: LegacyRowResult[]
}

export function detectAndMapLegacyCsv(raw: string): DetectedLegacyCsv {
  const table = parseCsv(raw)
  if (table.headers.length === 0) {
    throw new AppError('validation', 'El CSV está vacío o no tiene cabecera.')
  }

  const moxfield = isMoxfieldCsv(table.headers)
  const archidekt = isArchidektCsv(table.headers)

  if (moxfield && !archidekt) {
    return { source: 'moxfield', table, rows: mapMoxfieldRows(table) }
  }
  if (archidekt && !moxfield) {
    return { source: 'archidekt', table, rows: mapArchidektRows(table) }
  }
  if (moxfield && archidekt) {
    // Prefer Archidekt when Edition Code / Scryfall ID columns are present.
    return { source: 'archidekt', table, rows: mapArchidektRows(table) }
  }

  throw new AppError(
    'validation',
    'No se reconoció el CSV. Usa una exportación de colección de Moxfield o Archidekt.'
  )
}
