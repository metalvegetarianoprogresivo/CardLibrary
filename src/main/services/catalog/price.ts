import type { CandidatePrice } from '../../../shared/catalog'
import type { Currency, Finish, Game } from '../../../shared/schemas'
import type { CatalogCard, PriceSlot } from './types'

type CatalogGame = Extract<Game, 'mtg' | 'pokemon'>

/**
 * Which raw slot answers each finish. Magic: Otro is the etched print. Pokémon: Foil is treated
 * as Holo; Reverse holo is TCGplayer's reverse-holofoil in USD and Cardmarket's holo trend in
 * EUR (the adapter fills both slots, see design D6).
 */
export const PRICE_SLOTS: Record<CatalogGame, Partial<Record<Finish, PriceSlot>>> = {
  mtg: { Normal: 'normal', Foil: 'foil', Otro: 'etched' },
  pokemon: { Normal: 'normal', Foil: 'holo', Holo: 'holo', 'Reverse holo': 'reverse' }
}

/** Foil asked of a Pokémon print is satisfied by a Holo print, as the design treats them alike. */
function offeredBy(game: CatalogGame, finish: Finish, finishes: readonly Finish[]): boolean {
  if (game === 'pokemon' && finish === 'Foil') return finishes.includes('Holo')
  return finishes.includes(finish)
}

/**
 * One reference price per candidate, by finish and currency. Never converts between currencies
 * and never falls back to the other currency. A finish the print does not have yields a null
 * price with `finish_not_offered`; a missing price yields `no_price`.
 */
export function pickPrice(
  game: Game,
  finish: Finish,
  currency: Currency,
  card: Pick<CatalogCard, 'prices' | 'finishes'>
): CandidatePrice {
  if (game !== 'mtg' && game !== 'pokemon') return unavailable(currency, 'finish_not_offered')
  const slot = PRICE_SLOTS[game][finish]
  if (!slot || !offeredBy(game, finish, card.finishes)) {
    return unavailable(currency, 'finish_not_offered')
  }
  const entry = card.prices[currency][slot]
  if (!entry || entry.value === null) return unavailable(currency, 'no_price')
  return { value: entry.value, currency, updated_at: entry.updatedAt, reason: null }
}

function unavailable(
  currency: Currency,
  reason: 'no_price' | 'finish_not_offered'
): CandidatePrice {
  return { value: null, currency, updated_at: null, reason }
}

export function finishOffered(game: Game, finish: Finish, finishes: readonly Finish[]): boolean {
  if (game !== 'mtg' && game !== 'pokemon') return false
  return PRICE_SLOTS[game][finish] !== undefined && offeredBy(game, finish, finishes)
}
