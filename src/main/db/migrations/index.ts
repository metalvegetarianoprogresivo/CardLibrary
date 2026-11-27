import type { Migration } from '../migrate'
import { catalogCache } from './003_catalog_cache'
import { initialSchema } from './001_initial_schema'
import { cardsFts } from './002_cards_fts'

/** Append-only. Never edit a migration that has shipped; add a new numbered one instead. */
export const MIGRATIONS: readonly Migration[] = [
  { version: 1, name: 'initial_schema', sql: initialSchema },
  { version: 2, name: 'cards_fts', sql: cardsFts },
  { version: 3, name: 'catalog_cache', sql: catalogCache }
]
