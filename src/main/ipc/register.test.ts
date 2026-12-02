import { beforeEach, describe, expect, it, vi } from 'vitest'
import { allChannels, CHANNELS } from '../../shared/channels'
import { REQUEST_SCHEMAS } from '../../shared/contract'
import { AppError } from '../../shared/result'
import type { Card, Folder } from '../../shared/schemas'
import { openDatabase } from '../db/database'
import type { Db } from '../db/database'
import { createImageStore } from '../db/images'
import type { CatalogService } from '../services/catalog/service'
import type { IdentifyService } from '../services/identify'
import type { SettingsStore } from '../settings/store'
import { createSettingsStore } from '../settings/store'
import { registerIpcHandlers } from './register'
import { createFakeRegistrar } from './testing'
import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const SECRET = 'sk-ant-api03-NEVERLEAKTHISKEY-0000'
const REQUEST_UUID = '3f1c4a7e-6a1d-4c58-9d0e-3e0f5f0a9a11'

let db: Db
let settings: SettingsStore
let identify: { [K in keyof IdentifyService]: ReturnType<typeof vi.fn> }
let imagesDir: string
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
  imagesDir = join(dir, 'images')
  identify = {
    identifyCard: vi.fn(async () => ({
      status: 'not_a_card',
      reason: null,
      provider: 'anthropic',
      model: 'm'
    })),
    cancel: vi.fn(),
    testConnection: vi.fn(async (provider: string) => ({ provider, model: 'm' }))
  }
  const fake = createFakeRegistrar()
  invoke = fake.invoke
  channelsRegistered = [...fake.listeners.keys()]
  registerIpcHandlers(fake.registrar, {
    db,
    images: createImageStore(imagesDir),
    settings,
    camera: {
      platform: 'linux',
      getCameraStatus: () => 'granted',
      askForCameraAccess: async () => true
    },
    identify: identify as unknown as IdentifyService,
    catalog: {
      verify: vi.fn(),
      verifySaved: vi.fn(),
      cancel: vi.fn(),
      previewImage: vi.fn()
    } as unknown as CatalogService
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

    const stats = (await invoke(CHANNELS.folders.stats)) as {
      ok: true
      data: { id: number; direct_card_count: number; child_folder_count: number }[]
    }
    expect(stats.data).toEqual([
      { id: folder.data.id, direct_card_count: 1, child_folder_count: 0 }
    ])
  })

  it('bulk-moves cards atomically and fails without side effects', async () => {
    const folder = (await invoke(CHANNELS.folders.create, { name: 'Caja' })) as {
      ok: true
      data: Folder
    }
    const a = (await invoke(CHANNELS.cards.create, {
      game: 'mtg',
      name: 'A',
      position: '1'
    })) as { ok: true; data: Card }
    const b = (await invoke(CHANNELS.cards.create, {
      game: 'mtg',
      name: 'B',
      position: '2'
    })) as { ok: true; data: Card }

    const moved = (await invoke(CHANNELS.cards.bulkMove, {
      card_ids: [a.data.id, b.data.id],
      folder_id: folder.data.id
    })) as { ok: true; data: { moved: number; merged: number } }
    expect(moved.data).toEqual({ moved: 2, merged: 0 })
    const afterA = (await invoke(CHANNELS.cards.get, { id: a.data.id })) as { data: Card }
    expect(afterA.data).toMatchObject({ folder_id: folder.data.id, position: '1' })

    const failed = await invoke(CHANNELS.cards.bulkMove, {
      card_ids: [a.data.id, 9999],
      folder_id: null
    })
    expect(failed).toMatchObject({ ok: false, error: { code: 'not_found' } })
    const still = (await invoke(CHANNELS.cards.get, { id: a.data.id })) as { data: Card }
    expect(still.data.folder_id).toBe(folder.data.id)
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
    [CHANNELS.settings.clearApiKey, undefined],
    [CHANNELS.settings.setVerification, { enabled: 'yes' }],
    [CHANNELS.settings.setVerification, { currency: 'MXN' }],
    [CHANNELS.settings.setVerification, { enabled: true, baseUrl: 'https://evil.example' }],
    [CHANNELS.catalog.verify, { requestId: 'nope', game: 'mtg', name: 'x' }],
    [
      CHANNELS.catalog.verify,
      { requestId: REQUEST_UUID, game: 'mtg', name: 'x', url: 'https://x' }
    ],
    [CHANNELS.catalog.verifySaved, { requestId: REQUEST_UUID, id: 'x' }],
    [CHANNELS.catalog.cancel, { requestId: 'nope' }],
    [CHANNELS.catalog.previewImage, { requestId: REQUEST_UUID, url: 42 }],
    [CHANNELS.cards.bulkMove, { card_ids: [], folder_id: null }],
    [CHANNELS.cards.bulkMove, { card_ids: [1], folder_id: null, extra: true }]
  ])('rejects invalid payload on %s without side effects', async (channel, payload) => {
    const result = await invoke(channel, payload)
    expect(result).toMatchObject({ ok: false, error: { code: 'validation' } })
    expect(count('cards')).toBe(0)
    expect(count('folders')).toBe(0)
    expect(settings.view().providers.anthropic.hasApiKey).toBe(false)
    expect(settings.view().providers.openai.hasApiKey).toBe(false)
    expect(settings.view().activeProvider).toBe('anthropic')
    expect(settings.view().verification).toEqual({ enabled: true, currency: 'USD' })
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

  describe('scan and connection channels', () => {
    const REQUEST_ID = '3f1c4a7e-6a1d-4c58-9d0e-3e0f5f0a9a11'
    const jpeg = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1])
    const savedFiles = () => {
      try {
        return readdirSync(imagesDir)
      } catch {
        return []
      }
    }

    it.each([
      [CHANNELS.scan.identify, { requestId: 'nope', image: new Uint8Array([0xff, 0xd8, 0xff]) }],
      [CHANNELS.scan.identify, { requestId: REQUEST_ID, image: 'AAAA' }],
      [CHANNELS.scan.identify, { requestId: REQUEST_ID, image: new Uint8Array(0) }],
      [
        CHANNELS.scan.identify,
        { requestId: REQUEST_ID, image: new Uint8Array([0xff, 0xd8, 0xff]), provider: 'openai' }
      ],
      [
        CHANNELS.scan.identify,
        { requestId: REQUEST_ID, image: new Uint8Array([0xff, 0xd8, 0xff]), model: 'x' }
      ],
      [
        CHANNELS.scan.identify,
        { requestId: REQUEST_ID, image: new Uint8Array([0xff, 0xd8, 0xff]), prompt: 'x' }
      ],
      [CHANNELS.scan.cancel, { requestId: 'nope' }],
      [CHANNELS.scan.cancel, undefined],
      [CHANNELS.settings.testConnection, { provider: 'google' }],
      [CHANNELS.settings.testConnection, undefined]
    ])('rejects invalid payload on %s with no outbound call', async (channel, payload) => {
      expect(await invoke(channel, payload)).toMatchObject({
        ok: false,
        error: { code: 'validation' }
      })
      expect(identify.identifyCard).not.toHaveBeenCalled()
      expect(identify.cancel).not.toHaveBeenCalled()
      expect(identify.testConnection).not.toHaveBeenCalled()
    })

    it('routes identify, cancel and test connection to the service', async () => {
      const result = await invoke(CHANNELS.scan.identify, { requestId: REQUEST_ID, image: jpeg() })
      expect(result).toMatchObject({ ok: true, data: { status: 'not_a_card' } })
      expect(identify.identifyCard).toHaveBeenCalledWith({ requestId: REQUEST_ID, image: jpeg() })

      expect(await invoke(CHANNELS.scan.cancel, { requestId: REQUEST_ID })).toEqual({
        ok: true,
        data: null
      })
      expect(identify.cancel).toHaveBeenCalledWith(REQUEST_ID)

      expect(await invoke(CHANNELS.settings.testConnection, { provider: 'openai' })).toEqual({
        ok: true,
        data: { provider: 'openai', model: 'm' }
      })
    })

    it('returns provider failures with their stable code and details, never a key', async () => {
      settings.setApiKey('openai', SECRET)
      identify.identifyCard.mockRejectedValueOnce(
        new AppError('rate_limited', 'OpenAI está limitando.', {
          provider: 'openai',
          retryAfterSeconds: 20
        })
      )
      const response = await invoke(CHANNELS.scan.identify, {
        requestId: REQUEST_ID,
        image: jpeg()
      })
      expect(response).toEqual({
        ok: false,
        error: {
          code: 'rate_limited',
          message: 'OpenAI está limitando.',
          details: { provider: 'openai', retryAfterSeconds: 20 }
        }
      })
      expect(JSON.stringify(response)).not.toContain('NEVERLEAK')
    })

    it('saves a scanned card with its image and merges an identical one', async () => {
      const request = { card: { game: 'mtg', name: 'Bolt', qty: 2 }, image: jpeg() }
      const first = (await invoke(CHANNELS.scan.save, request)) as {
        ok: true
        data: { card: Card; merged: boolean }
      }
      expect(first.data.merged).toBe(false)
      expect(first.data.card.image_path).toMatch(/\.jpg$/)

      const second = (await invoke(CHANNELS.scan.save, request)) as typeof first
      expect(second.data).toMatchObject({ merged: true, card: { id: first.data.card.id, qty: 4 } })
      expect(savedFiles()).toEqual([first.data.card.image_path])
      expect(count('cards')).toBe(1)
    })

    it.each([
      [
        'an image path from the renderer',
        { card: { game: 'mtg', name: 'x', image_path: '../../x' }, image: jpeg() }
      ],
      ['an unknown key', { card: { game: 'mtg', name: 'x' }, image: jpeg(), extra: 1 }],
      ['no image', { card: { game: 'mtg', name: 'x' } }],
      ['an empty name', { card: { game: 'mtg', name: ' ' }, image: jpeg() }]
    ])('rejects a save with %s without side effects', async (_label, payload) => {
      expect(await invoke(CHANNELS.scan.save, payload)).toMatchObject({
        ok: false,
        error: { code: 'validation' }
      })
      expect(count('cards')).toBe(0)
      expect(savedFiles()).toEqual([])
    })

    it('rejects a PNG on save and a folder that does not exist, leaving no file', async () => {
      const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1])
      expect(
        await invoke(CHANNELS.scan.save, { card: { game: 'mtg', name: 'x' }, image: png })
      ).toMatchObject({ ok: false, error: { code: 'validation' } })
      expect(
        await invoke(CHANNELS.scan.save, {
          card: { game: 'mtg', name: 'x', folder_id: 99 },
          image: jpeg()
        })
      ).toMatchObject({ ok: false, error: { code: 'invalid_reference' } })
      expect(savedFiles()).toEqual([])
      expect(count('cards')).toBe(0)
    })
  })

  it('reports camera access', async () => {
    expect(await invoke(CHANNELS.camera.ensureAccess)).toEqual({
      ok: true,
      data: { status: 'granted', platform: 'linux' }
    })
  })
})
