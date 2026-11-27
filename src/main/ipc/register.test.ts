import { beforeEach, describe, expect, it } from 'vitest'
import { allChannels, CHANNELS } from '../../shared/channels'
import { REQUEST_SCHEMAS } from '../../shared/contract'
import type { Card, Folder } from '../../shared/schemas'
import { openDatabase } from '../db/database'
import type { Db } from '../db/database'
import { createImageStore } from '../db/images'
import type { SettingsStore } from '../settings/store'
import { createSettingsStore } from '../settings/store'
import { registerIpcHandlers } from './register'
import { createFakeRegistrar } from './testing'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const SECRET = 'sk-ant-api03-NEVERLEAKTHISKEY-0000'

let db: Db
let settings: SettingsStore
let invoke: ReturnType<typeof createFakeRegistrar>['invoke']
let channelsRegistered: string[]

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), 'card-inventory-ipc-'))
  db = openDatabase(':memory:')
  settings = createSettingsStore({
    filePath: join(dir, 'settings.json'),
    cipher: {
      unavailableReason: () => null,
      encrypt: (plain) => Buffer.from(plain).reverse(),
      decrypt: (encrypted) => Buffer.from(encrypted).reverse().toString()
    }
  })
  const fake = createFakeRegistrar()
  invoke = fake.invoke
  channelsRegistered = [...fake.listeners.keys()]
  registerIpcHandlers(fake.registrar, {
    db,
    images: createImageStore(join(dir, 'images')),
    settings,
    camera: {
      platform: 'linux',
      getCameraStatus: () => 'granted',
      askForCameraAccess: async () => true
    }
  })
  channelsRegistered = [...fake.listeners.keys()]
})

const count = (table: string) =>
  (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n

describe('registerIpcHandlers', () => {
  it('registers exactly the channels defined in the shared contract', () => {
    expect([...channelsRegistered].sort()).toEqual([...allChannels()].sort())
    expect(Object.keys(REQUEST_SCHEMAS).sort()).toEqual([...allChannels()].sort())
  })

  it('creates and reads cards and folders end to end', async () => {
    const folder = (await invoke(CHANNELS.folders.create, { name: 'Binder' })) as {
      ok: true
      data: Folder
    }
    expect(folder.ok).toBe(true)

    const created = (await invoke(CHANNELS.cards.create, {
      game: 'mtg',
      name: 'Lightning Bolt',
      folder_id: folder.data.id
    })) as { ok: true; data: Card }
    expect(created.data).toMatchObject({ qty: 1, finish: 'Normal', condition: 'NM' })

    const listed = (await invoke(CHANNELS.cards.list)) as { ok: true; data: Card[] }
    expect(listed.data).toHaveLength(1)
    const searched = (await invoke(CHANNELS.cards.search, { query: 'lightn' })) as {
      ok: true
      data: Card[]
    }
    expect(searched.data).toHaveLength(1)
  })

  it.each([
    [CHANNELS.folders.create, { name: '   ' }],
    [CHANNELS.folders.update, { id: 'x', patch: {} }],
    [CHANNELS.cards.create, { game: 'yugioh', name: 'x' }],
    [CHANNELS.cards.create, { game: 'mtg', name: 'x', qty: -3 }],
    [CHANNELS.cards.update, { id: 1, patch: { condition: 'MINT' } }],
    [CHANNELS.cards.update, { id: 1, patch: { evil: true } }],
    [CHANNELS.cards.delete, { id: 1.5 }],
    [CHANNELS.cards.search, {}],
    [CHANNELS.settings.setApiKey, { provider: 'openai', apiKey: '   ' }],
    [CHANNELS.settings.setApiKey, { apiKey: 'sk-x' }],
    [CHANNELS.settings.setApiKey, { provider: 'google', apiKey: 'sk-x' }],
    [CHANNELS.settings.setModel, { provider: 'openai', model: '' }],
    [CHANNELS.settings.setActiveProvider, { provider: 'google' }],
    [CHANNELS.settings.clearApiKey, undefined]
  ])('rejects invalid payload on %s without side effects', async (channel, payload) => {
    const result = await invoke(channel, payload)
    expect(result).toMatchObject({ ok: false, error: { code: 'validation' } })
    expect(count('cards')).toBe(0)
    expect(count('folders')).toBe(0)
    expect(settings.view().providers.anthropic.hasApiKey).toBe(false)
    expect(settings.view().providers.openai.hasApiKey).toBe(false)
    expect(settings.view().activeProvider).toBe('anthropic')
  })

  it('returns a typed failure for unknown ids and missing folder references', async () => {
    expect(await invoke(CHANNELS.cards.get, { id: 99 })).toMatchObject({
      ok: false,
      error: { code: 'not_found' }
    })
    expect(await invoke(CHANNELS.folders.get, { id: 99 })).toMatchObject({
      ok: false,
      error: { code: 'not_found' }
    })
    expect(
      await invoke(CHANNELS.cards.create, { game: 'mtg', name: 'x', folder_id: 99 })
    ).toMatchObject({
      ok: false,
      error: { code: 'invalid_reference' }
    })
    expect(count('cards')).toBe(0)
  })

  it('rejects an invalid cards:update without changing the card', async () => {
    const created = (await invoke(CHANNELS.cards.create, { game: 'mtg', name: 'Bolt' })) as {
      data: Card
    }
    await invoke(CHANNELS.cards.update, { id: created.data.id, patch: { qty: 0 } })
    const after = (await invoke(CHANNELS.cards.get, { id: created.data.id })) as { data: Card }
    expect(after.data).toEqual(created.data)
  })

  it('never returns an API key from any settings channel', async () => {
    const OPENAI_SECRET = 'sk-proj-NEVERLEAKTHISKEY-1111'
    const responses = [
      await invoke(CHANNELS.settings.setApiKey, { provider: 'anthropic', apiKey: SECRET }),
      await invoke(CHANNELS.settings.setApiKey, { provider: 'openai', apiKey: OPENAI_SECRET }),
      await invoke(CHANNELS.settings.setActiveProvider, { provider: 'openai' }),
      await invoke(CHANNELS.settings.get),
      await invoke(CHANNELS.settings.setModel, { provider: 'openai', model: 'gpt-x' }),
      await invoke(CHANNELS.settings.setModel, { provider: 'openai', model: null }),
      await invoke(CHANNELS.settings.clearApiKey, { provider: 'anthropic' })
    ]
    for (const response of responses) {
      expect(JSON.stringify(response)).not.toContain('NEVERLEAK')
    }
    expect(responses[3]).toMatchObject({
      ok: true,
      data: {
        activeProvider: 'openai',
        providers: {
          anthropic: { hasApiKey: true, apiKeyHint: '••••0000' },
          openai: { hasApiKey: true, apiKeyHint: '••••1111' }
        }
      }
    })
    expect(responses[6]).toMatchObject({
      ok: true,
      data: { providers: { anthropic: { hasApiKey: false }, openai: { hasApiKey: true } } }
    })
  })

  it('reports camera access', async () => {
    expect(await invoke(CHANNELS.camera.ensureAccess)).toEqual({
      ok: true,
      data: { status: 'granted', platform: 'linux' }
    })
  })
})
