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
