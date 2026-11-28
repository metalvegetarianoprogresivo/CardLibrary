/** Games with a catalog to verify against. Others (`otro`) never start a lookup. */
export function canVerifyGame(game: string): boolean {
  return game === 'mtg' || game === 'pokemon'
}
