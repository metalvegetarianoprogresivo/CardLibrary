import {
  MAX_CANDIDATES,
  normalizeName,
  normalizeNumber,
  normalizeSetCode
} from '../../../shared/catalog'
import type {
  Candidate,
  CatalogSource,
  DifferenceField,
  VerificationNote,
  VerificationReason,
  VerificationResult,
  VerificationStatus
} from '../../../shared/catalog'
import type { Currency } from '../../../shared/schemas'
import { reasonMessage } from './messages'
import { finishOffered, pickPrice } from './price'
import type { CatalogCard, Identified, Lookup } from './types'

interface Comparison {
  setOk: boolean
  numberOk: boolean
  nameOk: boolean
  nameExact: boolean
  differences: DifferenceField[]
}

/**
 * Compares one print with the identified card. Each field is compared only when it was
 * identified; a field the catalog leaves empty is treated as consistent, not as a difference.
 */
export function compareCard(identified: Identified, card: CatalogCard): Comparison {
  const differences: DifferenceField[] = []

  const setCodeOk =
    !identified.setCode ||
    !card.setCode ||
    normalizeSetCode(identified.setCode) === normalizeSetCode(card.setCode)
  if (identified.setCode && !setCodeOk) differences.push('set_code')

  const setNameOk =
    identified.setCode !== null ||
    !identified.setName ||
    !card.setName ||
    normalizeName(identified.setName) === normalizeName(card.setName)
  if (!setNameOk) differences.push('set_name')

  const numberOk =
    !identified.number ||
    !card.number ||
    normalizeNumber(identified.number) === normalizeNumber(card.number)
  if (!numberOk) differences.push('number')

  const identifiedNames = [identified.name, identified.nameEn]
    .map((value) => normalizeName(value))
    .filter((value) => value !== '')
  const cardNames = [card.name, card.nameEn]
    .map((value) => normalizeName(value))
    .filter((value) => value !== '')
  const nameOk =
    identifiedNames.length === 0 || identifiedNames.some((name) => cardNames.includes(name))
  if (!nameOk) differences.push('name')

  if (identified.finish && !finishOffered(identified.game, identified.finish, card.finishes)) {
    differences.push('finish')
  }

  const nameExact = normalizeName(card.name) === normalizeName(identified.name)
  return {
    setOk: setCodeOk && setNameOk,
    numberOk,
    nameOk,
    nameExact,
    differences
  }
}

/**
 * Best first: set and number both consistent, then number, then exact name, then newest print.
 * Ties are broken by identifier so the order is stable across runs.
 */
export function rankCards(identified: Identified, cards: readonly CatalogCard[]): CatalogCard[] {
  const keyed = cards.map((card) => {
    const comparison = compareCard(identified, card)
    return { card, comparison }
  })
  keyed.sort((left, right) => {
    const a = left.comparison
    const b = right.comparison
    const byBoth = Number(b.setOk && b.numberOk) - Number(a.setOk && a.numberOk)
    if (byBoth !== 0) return byBoth
    const byNumber = Number(b.numberOk) - Number(a.numberOk)
    if (byNumber !== 0) return byNumber
    const byName = Number(b.nameExact) - Number(a.nameExact)
    if (byName !== 0) return byName
    const byDate = (right.card.releasedAt ?? '').localeCompare(left.card.releasedAt ?? '')
    if (byDate !== 0) return byDate
    return left.card.externalId.localeCompare(right.card.externalId)
  })
  return keyed.map((entry) => entry.card)
}

export function toCandidate(
  identified: Identified,
  card: CatalogCard,
  currency: Currency
): Candidate {
  const { differences } = compareCard(identified, card)
  return {
    external_id: card.externalId,
    name: card.name,
    name_en: card.nameEn,
    set_name: card.setName,
    set_code: card.setCode ? card.setCode.toUpperCase() : null,
    number: card.number,
    rarity: card.rarity,
    lang: card.lang,
    finishes: card.finishes,
    image_url: card.imageUrl,
    price: pickPrice(identified.game, identified.finish ?? 'Normal', currency, card),
    differences
  }
}

export interface Classified {
  status: VerificationStatus
  reason: VerificationReason | null
  candidates: CatalogCard[]
}

/**
 * `verified` only when the catalog returned exactly one print, it was not a fuzzy name match,
 * and it is consistent on set, number and name. Several prints, or a single print that differs,
 * is `ambiguous`; nothing is ever applied automatically, so the user always confirms.
 */
export function classify(
  identified: Identified,
  lookup: Pick<Lookup, 'cards' | 'fuzzy'>
): Classified {
  const { cards } = lookup
  if (cards.length === 0) return { status: 'unverified', reason: 'not_found', candidates: [] }
  const ranked = rankCards(identified, cards).slice(0, MAX_CANDIDATES)
  const consistent =
    cards.length === 1 && !lookup.fuzzy && isConsistent(compareCard(identified, cards[0]!))
  return {
    status: consistent ? 'verified' : 'ambiguous',
    reason: null,
    candidates: ranked
  }
}

function isConsistent(comparison: Comparison): boolean {
  return comparison.setOk && comparison.numberOk && comparison.nameOk
}

export function buildResult(args: {
  identified: Identified
  currency: Currency
  lookup: Pick<Lookup, 'cards' | 'fuzzy'>
  notes: readonly VerificationNote[]
  source: CatalogSource
}): VerificationResult {
  const { identified, currency, lookup, notes, source } = args
  const classified = classify(identified, lookup)
  return {
    status: classified.status,
    reason: classified.reason,
    message: classified.reason ? reasonMessage(classified.reason, source) : null,
    source,
    candidates: classified.candidates.map((card) => toCandidate(identified, card, currency)),
    notes: [...notes]
  }
}
