import type { CardLookupInput, CardLookupResult } from '../../shared/schemas'
import { NotImplementedError } from './errors'

export async function lookupPokemonTcgCard(
  _input: CardLookupInput
): Promise<CardLookupResult | null> {
  throw new NotImplementedError('Pokémon TCG API lookup')
}
