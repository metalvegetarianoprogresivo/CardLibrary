import { homedir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from '../src/main/db/database'
import { seedDatabase } from './seed-data'

const APP_NAME = 'Card Inventory'

/** Mirrors where Electron puts `userData` so the seed fills the database the dev app opens. */
function defaultDataDir(): string {
  switch (process.platform) {
    case 'darwin':
      return join(homedir(), 'Library', 'Application Support', APP_NAME)
    case 'win32':
      return join(process.env['APPDATA'] ?? join(homedir(), 'AppData', 'Roaming'), APP_NAME)
    default:
      return join(process.env['XDG_CONFIG_HOME'] ?? join(homedir(), '.config'), APP_NAME)
  }
}

const dataDir = process.env['CARD_INVENTORY_DATA_DIR'] ?? defaultDataDir()
const file = join(dataDir, 'card-inventory.db')
const force = process.argv.includes('--force')

const db = openDatabase(file)
try {
  const existing = db.prepare('SELECT COUNT(*) AS n FROM cards').get() as { n: number }
  if (existing.n > 0 && !force) {
    console.error(
      `[seed] ${file} already has ${existing.n} cards. Nothing was changed.\n` +
        '[seed] Run `npm run seed -- --force` to delete ALL cards and folders and insert the samples.'
    )
    process.exitCode = 1
  } else {
    if (force) {
      db.exec('DELETE FROM cards; UPDATE folders SET parent_id = NULL; DELETE FROM folders;')
    }
    const summary = seedDatabase(db)
    console.log(
      `[seed] Inserted ${summary.folders} folders and ${summary.cards} cards into ${file}`
    )
  }
} finally {
  db.close()
}
