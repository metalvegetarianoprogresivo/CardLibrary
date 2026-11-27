// Electron 45 no longer downloads its binary in a postinstall hook; `require('electron')` fetches it
// on first use. electron-vite looks for the binary directly, so make sure it is present before
// `dev` and `preview`.
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

try {
  const executable = require('electron')
  console.log(`[electron] binary ready at ${executable}`)
} catch (error) {
  console.error('[electron] could not download the Electron binary.')
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
