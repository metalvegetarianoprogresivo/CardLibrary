// Runs before `dev`, `preview`, `test` and `seed`. Keep this file loadable by old Node releases:
// its whole job is to explain, instead of crash, when the wrong Node is on PATH.
//
// better-sqlite3 ships N-API prebuilds (NAPI_VERSION 10, Node >= 22). An older Node loads the
// binary but segfaults on first use, so the binary is only ever exercised in a child process.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const REQUIRED_NAPI = 10

function parseVersion(text) {
  const match = /(\d+)\.(\d+)\.(\d+)/.exec(text)
  return match ? match.slice(1, 4).map(Number) : null
}

function isAtLeast(actual, minimum) {
  for (let i = 0; i < 3; i++) {
    if (actual[i] !== minimum[i]) return actual[i] > minimum[i]
  }
  return true
}

function fail(lines) {
  console.error('')
  for (const line of lines) console.error(`[native] ${line}`)
  console.error('')
  process.exit(1)
}

const switchNode = [
  'Cambia a Node 22 en esta terminal (nvm lee .nvmrc) y vuelve a ejecutar el comando:',
  '    nvm install && nvm use',
  'Para que las terminales nuevas usen Node 22 por defecto:',
  '    nvm alias default 22',
  'Si instalaste node_modules con otra versión de Node, reinstálalos después: npm ci'
]

const minimum = parseVersion(pkg.engines?.node ?? '')
const current = parseVersion(process.versions.node)
const napi = Number(process.versions.napi ?? 0)

if (minimum && current && (!isAtLeast(current, minimum) || napi < REQUIRED_NAPI)) {
  fail([
    `Node ${process.versions.node} (${process.execPath}) no es compatible.`,
    `Este proyecto requiere Node ${pkg.engines.node} (N-API ${REQUIRED_NAPI}); better-sqlite3 se cierra`,
    'con "Segmentation fault" en versiones anteriores.',
    '',
    ...switchNode
  ])
}

const probe = `
const Database = require('better-sqlite3')
const db = new Database(':memory:')
db.exec("CREATE VIRTUAL TABLE probe USING fts5(a, tokenize='unicode61 remove_diacritics 2')")
db.close()
`
const result = spawnSync(process.execPath, ['-e', probe], { cwd: root, encoding: 'utf8' })

if (result.error || result.signal || result.status !== 0) {
  const reason = result.signal
    ? `el proceso de prueba terminó con la señal ${result.signal}`
    : (result.error?.message ?? result.stderr.trim().split('\n').slice(0, 6).join('\n'))
  fail([
    `better-sqlite3 no funciona con Node ${process.versions.node} (${process.arch}): ${reason}`,
    'Suele deberse a node_modules instalados con otra versión o arquitectura de Node.',
    'Reinstala las dependencias con Node 22 en esta misma terminal:',
    '    nvm use 22 && rm -rf node_modules && npm ci'
  ])
}
