import type Database from 'better-sqlite3'

export interface Migration {
  version: number
  name: string
  sql: string
}

export interface MigrationReport {
  from: number
  to: number
  applied: number[]
}

function assertOrdered(migrations: readonly Migration[]): void {
  migrations.forEach((migration, index) => {
    if (migration.version !== index + 1) {
      throw new Error(
        `Migrations must be numbered 1..N without gaps (found ${migration.version} at position ${index + 1})`
      )
    }
  })
}

/**
 * Applies pending migrations in ascending order. Each one runs in its own transaction together
 * with the `user_version` bump, so a failure leaves both the schema and the recorded version
 * untouched.
 */
export function runMigrations(
  db: Database.Database,
  migrations: readonly Migration[]
): MigrationReport {
  assertOrdered(migrations)
  const from = Number(db.pragma('user_version', { simple: true }))
  const applied: number[] = []

  for (const migration of migrations) {
    if (migration.version <= from) continue
    const apply = db.transaction(() => {
      db.exec(migration.sql)
      db.pragma(`user_version = ${migration.version}`)
    })
    try {
      apply()
    } catch (error) {
      throw new Error(`Migration ${migration.version} (${migration.name}) failed`, {
        cause: error
      })
    }
    applied.push(migration.version)
  }

  return { from, to: Number(db.pragma('user_version', { simple: true })), applied }
}
