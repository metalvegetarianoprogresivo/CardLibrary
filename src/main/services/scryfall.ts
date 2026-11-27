import type { CardLookupInput, CardLookupResult } from '../../shared/schemas'
import { NotImplementedError } from './errors'

export async function lookupScryfallCard(
  _input: CardLookupInput
): Promise<CardLookupResult | null> {
  throw new NotImplementedError('Scryfall lookup')
}
