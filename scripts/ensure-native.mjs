// better-sqlite3 ships N-API prebuilds, so the same binary loads under Electron and under plain
// Node (tests). This guard fails early with an actionable message when the binary is missing or
// was built without FTS5, and tries a rebuild once before giving up.
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

function probe() {
  try {
    const Database = require('better-sqlite3')
    const db = new Database(':memory:')
    db.exec("CREATE VIRTUAL TABLE probe USING fts5(a, tokenize='unicode61 remove_diacritics 2')")
    db.close()
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

let problem = probe()
if (problem) {
  console.warn(`[native] better-sqlite3 is not usable (${problem}). Rebuilding...`)
  spawnSync('npm', ['rebuild', 'better-sqlite3', '--build-from-source'], {
    stdio: 'inherit',
    shell: process.platform === 'win32'
  })
  problem = probe()
}

if (problem) {
  console.error(`[native] better-sqlite3 still fails to load: ${problem}`)
  console.error('[native] Run `npm ci` with Node >= 22.12 and a C++ toolchain available.')
  process.exit(1)
}
