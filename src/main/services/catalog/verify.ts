import { resolveLanguage } from '../../../shared/catalog'
import type {
  CatalogSource,
  VerificationNote,
  VerificationReason,
  VerificationResult
} from '../../../shared/catalog'
import type { Currency } from '../../../shared/schemas'
import { buildResult } from './match'
import { reasonMessage } from './messages'
import { CatalogError } from './http'
import type { CatalogPort, Identified, Lookup, LookupContext, LookupQuery } from './types'

export interface VerifyPorts {
  scryfall: CatalogPort
  tcgdex: CatalogPort
}

export interface VerifyRun {
  signal: AbortSignal
  /** True when the overall deadline, not the user, aborted the run. */
  timedOut(): boolean
  refresh: boolean
}

export function sourceFor(game: Identified['game']): CatalogSource | null {
  if (game === 'mtg') return 'scryfall'
  if (game === 'pokemon') return 'tcgdex'
  return null
}

/**
 * Magic tries the printed set and number first, then the name; Pokémon searches by name and
 * number. A fuzzy name hit is never verified on its own (see `classify`).
 */
export async function verifyIdentified(
  identified: Identified,
  currency: Currency,
  ports: VerifyPorts,
  run: VerifyRun
): Promise<VerificationResult> {
  const source = sourceFor(identified.game)
  if (!source) return unverifiedResult('unsupported_game', null)

  const resolved = resolveLanguage(source, identified.lang)
  const notes = new Set<VerificationNote>()
  if (resolved.fellBack) notes.add('language_fallback')

  const query: LookupQuery = {
    name: identified.name,
    nameEn: identified.nameEn,
    setCode: identified.setCode,
    setName: identified.setName,
    number: identified.number,
    lang: resolved.lang
  }
  const context = toContext(run, notes)
  const port = ports[source]

  try {
    let lookup: Lookup = { cards: [], englishFallback: false, fuzzy: false }
    if (source === 'scryfall' && identified.setCode && identified.number) {
      lookup = await port.byPrint(query, context)
    }
    if (lookup.cards.length === 0) {
      lookup = await port.byName(query, context)
    }
    if (lookup.englishFallback) notes.add('language_not_found')
    return buildResult({ identified, currency, lookup, notes: [...notes], source })
  } catch (error) {
    return failureResult(error, source, run)
  }
}

/** A saved card with a catalog identifier is fetched directly by that identifier. */
export async function verifyByIdentifier(
  externalId: string,
  identified: Identified,
  currency: Currency,
  ports: VerifyPorts,
  run: VerifyRun
): Promise<VerificationResult> {
  const source = sourceFor(identified.game)
  if (!source) return unverifiedResult('unsupported_game', null)
  const notes = new Set<VerificationNote>()
  try {
    const lookup = await ports[source].byIdentifier(externalId, toContext(run, notes))
    return buildResult({ identified, currency, lookup, notes: [...notes], source })
  } catch (error) {
    return failureResult(error, source, run)
  }
}

export function unverifiedResult(
  reason: VerificationReason,
  source: CatalogSource | null,
  retryAfterSeconds?: number
): VerificationResult {
  return {
    status: 'unverified',
    reason,
    message: reasonMessage(
      reason,
      source,
      retryAfterSeconds === undefined ? {} : { retryAfterSeconds }
    ),
    source,
    candidates: [],
    notes: [],
    ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds })
  }
}

function toContext(run: VerifyRun, notes: Set<VerificationNote>): LookupContext {
  return { signal: run.signal, refresh: run.refresh, notes }
}

function failureResult(error: unknown, source: CatalogSource, run: VerifyRun): VerificationResult {
  if (!(error instanceof CatalogError)) throw error
  const reason: VerificationReason =
    error.reason === 'cancelled' && run.timedOut() ? 'timeout' : error.reason
  return unverifiedResult(reason, source, error.retryAfterSeconds)
}
