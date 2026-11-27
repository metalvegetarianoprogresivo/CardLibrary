import Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import { openDatabase } from './database'
import { runMigrations } from './migrate'
import type { Migration } from './migrate'
import { MIGRATIONS } from './migrations'

const version = (db: Database.Database) => Number(db.pragma('user_version', { simple: true }))

describe('runMigrations', () => {
  it('applies every migration to a fresh database in order', () => {
    const db = new Database(':memory:')
    const report = runMigrations(db, MIGRATIONS)
    expect(report.applied).toEqual(MIGRATIONS.map((m) => m.version))
    expect(version(db)).toBe(MIGRATIONS.length)
  })

  it('does nothing and keeps data on an up-to-date database', () => {
    const db = openDatabase(':memory:')
    db.prepare(`INSERT INTO folders (name, created_at) VALUES ('Caja', 'now')`).run()

    const report = runMigrations(db, MIGRATIONS)
    expect(report.applied).toEqual([])
    expect(db.prepare('SELECT COUNT(*) AS n FROM folders').get()).toEqual({ n: 1 })
  })

  it('applies only the pending migrations', () => {
    const db = new Database(':memory:')
    const first = MIGRATIONS.slice(0, 1)
    runMigrations(db, first)
    const report = runMigrations(db, MIGRATIONS)
    expect(report.from).toBe(1)
    expect(report.applied).toEqual(MIGRATIONS.slice(1).map((m) => m.version))
  })

  it('rolls a failing migration back and keeps the recorded version', () => {
    const db = new Database(':memory:')
    const migrations: Migration[] = [
      { version: 1, name: 'ok', sql: 'CREATE TABLE a (id INTEGER PRIMARY KEY);' },
      {
        version: 2,
        name: 'broken',
        sql: 'CREATE TABLE b (id INTEGER PRIMARY KEY); INSERT INTO missing_table VALUES (1);'
      }
    ]

    expect(() => runMigrations(db, migrations)).toThrow(/Migration 2 \(broken\) failed/)
    expect(version(db)).toBe(1)
    const tables = db
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('a', 'b')`)
      .all()
    expect(tables).toEqual([{ name: 'a' }])
  })

  it('rejects migrations that are not numbered consecutively', () => {
    const db = new Database(':memory:')
    expect(() => runMigrations(db, [{ version: 2, name: 'gap', sql: 'SELECT 1' }])).toThrow(
      /numbered/
    )
  })

  it('makes openDatabase fail instead of running on a partial schema', () => {
    expect(() =>
      openDatabase(':memory:', [{ version: 1, name: 'broken', sql: 'NOT SQL AT ALL' }])
    ).toThrow(/failed/)
  })
})
