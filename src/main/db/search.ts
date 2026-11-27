/**
 * Turns free user text into an FTS5 MATCH expression. Anything that is not a letter or digit is
 * treated as a separator, so quotes, hyphens, `*`, `:` and operators can never reach the query
 * parser. Each word becomes a quoted prefix term; terms are ANDed. Returns null when nothing
 * searchable remains (callers then list everything).
 */
export function buildFtsQuery(text: string): string | null {
  const terms = text
    .normalize('NFC')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length > 0)
  if (terms.length === 0) return null
  return terms.map((term) => `"${term}"*`).join(' ')
}

export function rebuildSearchIndex(db: { exec(sql: string): unknown }): void {
  db.exec(`INSERT INTO cards_fts(cards_fts) VALUES ('rebuild')`)
}
