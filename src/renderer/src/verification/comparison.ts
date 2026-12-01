import { normalizeName, normalizeNumber, normalizeSetCode } from '@shared/catalog'
import type { Candidate } from '@shared/catalog'

/** The card values the comparison looks at, as the user sees them in the form or the card. */
export interface ComparableValues {
  name: string
  name_en: string
  set_name: string
  set_code: string
  number: string
  rarity: string
}

export type FieldStatus = 'equal' | 'different' | 'missing'

export interface ComparisonRow {
  key: keyof ComparableValues
  label: string
  identified: string
  official: string
  status: FieldStatus
}

const ROWS: readonly {
  key: keyof ComparableValues
  label: string
  normalize: (value: string) => string
}[] = [
  { key: 'name', label: 'Nombre', normalize: normalizeName },
  { key: 'name_en', label: 'Nombre en inglés', normalize: normalizeName },
  { key: 'set_name', label: 'Edición', normalize: normalizeName },
  { key: 'set_code', label: 'Código de edición', normalize: normalizeSetCode },
  { key: 'number', label: 'Número', normalize: normalizeNumber },
  { key: 'rarity', label: 'Rareza', normalize: normalizeName }
]

export function officialValues(candidate: Candidate): ComparableValues {
  return {
    name: candidate.name,
    name_en: candidate.name_en ?? '',
    set_name: candidate.set_name ?? '',
    set_code: candidate.set_code ?? '',
    number: candidate.number ?? '',
    rarity: candidate.rarity ?? ''
  }
}

/** A field is `missing` when either side is blank; otherwise it is equal or different after normalizing. */
export function compareWithCandidate(
  identified: ComparableValues,
  candidate: Candidate
): ComparisonRow[] {
  const official = officialValues(candidate)
  return ROWS.map(({ key, label, normalize }) => {
    const left = identified[key].trim()
    const right = official[key].trim()
    const status: FieldStatus =
      left === '' || right === ''
        ? 'missing'
        : normalize(left) === normalize(right)
          ? 'equal'
          : 'different'
    return { key, label, identified: left, official: right, status }
  })
}
