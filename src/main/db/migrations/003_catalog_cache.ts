export const catalogCache = `
CREATE TABLE catalog_cache (
  key TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('card', 'set', 'not_found')),
  fetched_at INTEGER NOT NULL
);

CREATE INDEX catalog_cache_fetched_at ON catalog_cache (fetched_at);
`
