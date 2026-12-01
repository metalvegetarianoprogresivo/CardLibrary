import type { Db } from '../../db/database'
import type { CatalogHttp, Spacing } from './http'
import type { CatalogSource } from '../../../shared/catalog'

export type CacheKind = 'card' | 'set' | 'not_found'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

export const CACHE_TTL_MS: Record<CacheKind, number> = {
  card: DAY,
  set: 7 * DAY,
  not_found: HOUR
}
/** Entries older than this are deleted at startup; they can never be served again. */
export const CACHE_RETENTION_MS = 30 * DAY
/** A user-requested refresh may bypass the cache only for entries older than this. */
export const REFRESH_MIN_AGE_MS = HOUR

export interface CacheEntry {
  body: string
  kind: CacheKind
  fetchedAt: number
}

export interface CatalogCache {
  read(key: string): CacheEntry | null
  write(key: string, kind: CacheKind, body: string, now: number): void
  /** Deletes entries older than the retention window and returns how many were removed. */
  prune(now: number): number
  clear(): void
}

/** Holds only catalog response bodies, never keys, images or inventory data. */
export function createCatalogCache(db: Db): CatalogCache {
  const select = db.prepare<[string], { body: string; kind: CacheKind; fetched_at: number }>(
    'SELECT body, kind, fetched_at FROM catalog_cache WHERE key = ?'
  )
  const upsert = db.prepare(
    `INSERT INTO catalog_cache (key, body, kind, fetched_at) VALUES (@key, @body, @kind, @fetched_at)
     ON CONFLICT(key) DO UPDATE SET body = excluded.body, kind = excluded.kind, fetched_at = excluded.fetched_at`
  )
  const prune = db.prepare('DELETE FROM catalog_cache WHERE fetched_at < ?')
  const clear = db.prepare('DELETE FROM catalog_cache')

  return {
    read(key) {
      const row = select.get(key)
      return row ? { body: row.body, kind: row.kind, fetchedAt: row.fetched_at } : null
    },
    write(key, kind, body, now) {
      upsert.run({ key, body, kind, fetched_at: now })
    },
    prune(now) {
      return Number(prune.run(now - CACHE_RETENTION_MS).changes)
    },
    clear() {
      clear.run()
    }
  }
}

export interface CatalogClientReply {
  found: boolean
  data: unknown
  /** True when a refresh was requested and the entry is recent enough to serve as is. */
  recent: boolean
}

export interface CatalogClient {
  get(
    path: string,
    query: Record<string, string>,
    options: {
      signal: AbortSignal
      spacing: Spacing
      kind: Exclude<CacheKind, 'not_found'>
      refresh?: boolean
    }
  ): Promise<CatalogClientReply>
}

/**
 * Serves fresh entries from the cache and fetches the rest. Errors and 429s are never stored;
 * a 404 is stored as `not_found` for an hour so a missing print is not asked for repeatedly.
 */
export function createCatalogClient(args: {
  service: CatalogSource
  http: CatalogHttp
  cache: CatalogCache
  now: () => number
}): CatalogClient {
  const { service, http, cache, now } = args

  return {
    async get(path, query, options) {
      const key = cacheKey(service, path, query)
      const entry = cache.read(key)
      const age = entry ? now() - entry.fetchedAt : Number.POSITIVE_INFINITY
      const fresh = entry !== null && age < CACHE_TTL_MS[entry.kind]
      const bypass = options.refresh === true && age >= REFRESH_MIN_AGE_MS

      if (entry && fresh && !bypass) {
        const data = parseEntry(entry)
        if (data !== undefined) {
          return {
            found: entry.kind !== 'not_found',
            data,
            recent: options.refresh === true
          }
        }
      }

      const reply = await http.get(path, query, {
        signal: options.signal,
        spacing: options.spacing
      })
      const kind = reply.found ? options.kind : 'not_found'
      cache.write(key, kind, JSON.stringify(reply.data ?? null), now())
      return { found: reply.found, data: reply.data, recent: false }
    }
  }
}

function parseEntry(entry: CacheEntry): unknown {
  try {
    return JSON.parse(entry.body) as unknown
  } catch {
    return undefined
  }
}

export function cacheKey(
  service: CatalogSource,
  path: string,
  query: Record<string, string>
): string {
  const sorted = new URLSearchParams(Object.entries(query).sort(([a], [b]) => a.localeCompare(b)))
  return `${service}|${path}|${sorted.toString()}`
}
