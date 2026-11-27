import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'
import { runMigrations } from './migrate'
import type { Migration } from './migrate'
import { MIGRATIONS } from './migrations'

export type Db = Database.Database

/** Lowercases and strips diacritics so ordering ignores accents and case. */
export function foldText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/**
 * Opens (creating if needed) the database, applies pragmas and runs pending migrations.
 * Pass `:memory:` for tests. Throws when a migration fails so callers can report a startup error.
 */
export function openDatabase(file: string, migrations: readonly Migration[] = MIGRATIONS): Db {
  if (file !== ':memory:') {
    mkdirSync(dirname(file), { recursive: true })
  }
  const db = new Database(file)
  try {
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')
    db.function('fold', { deterministic: true }, (value) => foldText(value))
    runMigrations(db, migrations)
    return db
  } catch (error) {
    db.close()
    throw error
  }
}
