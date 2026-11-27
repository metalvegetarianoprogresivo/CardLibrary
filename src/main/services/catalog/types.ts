import type { CatalogSource, VerificationNote } from '../../../shared/catalog'
import type { Currency, Finish } from '../../../shared/schemas'

/** Raw price slots as the adapters map them; the price table in `price.ts` picks one. */
export type PriceSlot = 'normal' | 'foil' | 'etched' | 'holo' | 'reverse'

export interface PriceEntry {
  value: number | null
  updatedAt: string | null
}

/** One print as returned by a catalog, already mapped to the app's vocabulary. */
export interface CatalogCard {
  externalId: string
  source: CatalogSource
  /** Name in the card's catalog language (falls back to the English name). */
  name: string
  nameEn: string | null
  setName: string | null
  /** Printed set code (`LEA`, `SVI`); null when the catalog cannot resolve it. */
  setCode: string | null
  number: string | null
  rarity: string | null
  lang: string | null
  releasedAt: string | null
  finishes: Finish[]
  imageUrl: string | null
  prices: Record<Currency, Partial<Record<PriceSlot, PriceEntry>>>
}

/** Card text the lookup may use. Nothing else from the inventory ever leaves the process. */
export interface Identified {
  game: 'mtg' | 'pokemon' | 'otro'
  name: string
  nameEn: string | null
  setName: string | null
  setCode: string | null
  number: string | null
  lang: string | null
  finish: Finish | null
}

/** Language is already resolved to one the catalog offers (see `resolveLanguage`). */
export interface LookupQuery {
  name: string
  nameEn: string | null
  setCode: string | null
  setName: string | null
  number: string | null
  lang: string
}

/**
 * `englishFallback` is true when the catalog had no print in the card's language. `fuzzy` is
 * true when the cards came from a fuzzy name match, which can never verify on its own.
 */
export interface Lookup {
  cards: CatalogCard[]
  englishFallback: boolean
  fuzzy: boolean
}

export interface LookupContext {
  signal: AbortSignal
  refresh: boolean
  /** Adapters add notes such as `cache_recent`; the orchestrator reports them. */
  notes: Set<VerificationNote>
}

export interface CatalogPort {
  readonly source: CatalogSource
  byIdentifier(externalId: string, ctx: LookupContext): Promise<Lookup>
  /** Lookup by printed set code and collector number. Returns no cards when they are unknown. */
  byPrint(query: LookupQuery, ctx: LookupContext): Promise<Lookup>
  byName(query: LookupQuery, ctx: LookupContext): Promise<Lookup>
}
