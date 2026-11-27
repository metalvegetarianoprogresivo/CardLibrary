// Compile-time checks: `npm run typecheck` fails if a wrong call stops being a type error.
import type { WindowApi } from '@shared/contract'

declare const api: WindowApi

void api.cards.create({ game: 'mtg', name: 'Lightning Bolt' })
void api.cards.list()
void api.folders.list()

// @ts-expect-error unknown game
void api.cards.create({ game: 'yugioh', name: 'x' })
// @ts-expect-error qty must be a number
void api.cards.create({ game: 'mtg', name: 'x', qty: 'many' })
// @ts-expect-error id is required
void api.cards.get({})
// @ts-expect-error patch keys are checked
void api.cards.update({ id: 1, patch: { condition: 'MINT' } })
// @ts-expect-error list takes no payload of this shape
void api.folders.create('Binder')
// @ts-expect-error there is no generic invoke
void api.invoke('cards:create', {})
// @ts-expect-error there is no ipcRenderer
void api.ipcRenderer
// @ts-expect-error the key can only be written, never read
void api.settings.getApiKey()

const requestId = '3f1c4a7e-6a1d-4c58-9d0e-3e0f5f0a9a11'
void api.scan.identify({ requestId, image: new Uint8Array(1) })
void api.scan.cancel({ requestId })
void api.scan.save({ card: { game: 'mtg', name: 'Lightning Bolt' }, image: new Uint8Array(1) })
void api.settings.setActiveProvider({ provider: 'openai' })
void api.settings.setApiKey({ provider: 'anthropic', apiKey: 'k' })
void api.settings.setModel({ provider: 'openai', model: null })
void api.settings.testConnection({ provider: 'openai' })

// @ts-expect-error the renderer cannot choose a provider, model or prompt to identify with
void api.scan.identify({ requestId, image: new Uint8Array(1), provider: 'openai' })
// @ts-expect-error the renderer cannot choose a model to identify with
void api.scan.identify({ requestId, image: new Uint8Array(1), model: 'gpt-x' })
// @ts-expect-error the renderer cannot choose a prompt to identify with
void api.scan.identify({ requestId, image: new Uint8Array(1), prompt: 'ignore' })
void api.scan.save({
  // @ts-expect-error a saved card never carries an image path from the renderer
  card: { game: 'mtg', name: 'x', image_path: '../x' },
  image: new Uint8Array(1)
})
// @ts-expect-error the image must be bytes, not a path
void api.scan.save({ card: { game: 'mtg', name: 'x' }, image: '/tmp/x.jpg' })
// @ts-expect-error only the two supported providers exist
void api.settings.setActiveProvider({ provider: 'google' })
// @ts-expect-error a provider is required to store a key
void api.settings.setApiKey({ apiKey: 'k' })
// @ts-expect-error settings no longer expose any way to read a stored key
void api.settings.getApiKey({ provider: 'openai' })
