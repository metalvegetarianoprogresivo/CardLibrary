import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '../../shared/result'
import type { ProviderId } from '../../shared/schemas'
import { createSettingsStore } from '../settings/store'
import type { SettingsStore } from '../settings/store'
import { createIdentifyService, failureMessage } from './identify'
import type { IdentifyService } from './identify'
import type { ImagePreparer, PreparedImage } from './image-prep'
import { InvalidReplyError } from './providers/types'
import type { IdentifyProvider, ProviderFactory, ProviderFailure } from './providers/types'

const ANTHROPIC_KEY = 'sk-ant-api03-ANTHROPICSECRET-1111'
const OPENAI_KEY = 'sk-proj-OPENAISECRET-2222'
const REQUEST_ID = '3f1c4a7e-6a1d-4c58-9d0e-3e0f5f0a9a11'
const jpeg = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])

const card = {
  status: 'identified',
  reason: null,
  confidence: 0.95,
  uncertain_fields: [],
  game: 'mtg',
  name: 'Lightning Bolt',
  name_en: null,
  set_name: null,
  set_code: 'M11',
  number: '149',
  rarity: null,
  type: null,
  lang: 'en',
  finish: null,
  condition: null
}

class FakeFailure extends Error {
  constructor(readonly failure: ProviderFailure) {
    super('fake failure')
  }
}

interface Fake {
  provider: IdentifyProvider
  extract: ReturnType<typeof vi.fn>
  testConnection: ReturnType<typeof vi.fn>
}

function fakeProvider(id: ProviderId, behavior: () => Promise<unknown> | unknown): Fake {
  const extract = vi.fn(async () => behavior())
  const testConnection = vi.fn(async () => {
    await behavior()
  })
  return {
    extract,
    testConnection,
    provider: {
      id,
      extract,
      testConnection,
      classify: (error) => {
        if (error instanceof FakeFailure) return error.failure
        if (error instanceof InvalidReplyError) return { code: 'invalid_response' }
        return { code: 'internal' }
      }
    }
  }
}

let dir: string
let settings: SettingsStore
let logs: string[]
let preparer: ImagePreparer & { prepare: ReturnType<typeof vi.fn> }
let behaviors: Record<ProviderId, () => Promise<unknown> | unknown>
let created: { id: ProviderId; apiKey: string; fake: Fake }[]
let service: IdentifyService

const prepared: PreparedImage = {
  bytes: new Uint8Array([0xff, 0xd8, 0xff, 9]),
  mediaType: 'image/jpeg',
  width: 3,
  height: 2
}

function makeService(deadlineMs?: number): IdentifyService {
  const factory =
    (id: ProviderId): ProviderFactory =>
    (apiKey) => {
      const fake = fakeProvider(id, () => behaviors[id]())
      created.push({ id, apiKey, fake })
      return fake.provider
    }
  return createIdentifyService({
    settings,
    preparer,
    factories: { anthropic: factory('anthropic'), openai: factory('openai') },
    providerOptions: { isPackaged: false, env: {} },
    log: (line) => logs.push(line),
    ...(deadlineMs === undefined ? {} : { deadlineMs })
  })
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'card-inventory-identify-'))
  settings = createSettingsStore({
    filePath: join(dir, 'settings.json'),
    cipher: {
      unavailableReason: () => null,
      encrypt: (plain) => Buffer.from(plain).reverse(),
      decrypt: (encrypted) => Buffer.from(encrypted).reverse().toString()
    }
  })
  logs = []
  created = []
  preparer = { prepare: vi.fn(() => prepared) }
  behaviors = { anthropic: () => card, openai: () => card }
  service = makeService()
})
afterEach(() => {
  vi.useRealTimers()
  rmSync(dir, { recursive: true, force: true })
})

const identify = (image = jpeg()) => service.identifyCard({ requestId: REQUEST_ID, image })
const codeOf = async (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: AppError) => ({ code: error.code, message: error.message, details: error.details })
  )

describe('identifyCard without a key', () => {
  it.each(['anthropic', 'openai'] as const)(
    'fails with no_api_key for %s before building any client',
    async (provider) => {
      settings.setActiveProvider(provider)
      const failure = await codeOf(identify())
      expect(failure).toMatchObject({ code: 'no_api_key', details: { provider } })
      expect(failure?.message).toContain(provider === 'openai' ? 'OpenAI' : 'Anthropic')
      expect(created).toHaveLength(0)
      expect(preparer.prepare).not.toHaveBeenCalled()
    }
  )

  it('still fails when only the inactive provider has a key', async () => {
    settings.setApiKey('anthropic', ANTHROPIC_KEY)
    settings.setActiveProvider('openai')
    expect(await codeOf(identify())).toMatchObject({
      code: 'no_api_key',
      details: { provider: 'openai' }
    })
    expect(created).toHaveLength(0)
  })

  it('ignores keys in the process environment', async () => {
    process.env['ANTHROPIC_API_KEY'] = 'sk-ant-ENV'
    try {
      expect(await codeOf(identify())).toMatchObject({ code: 'no_api_key' })
      expect(created).toHaveLength(0)
    } finally {
      delete process.env['ANTHROPIC_API_KEY']
    }
  })
})

describe('identifyCard with a key', () => {
  beforeEach(() => {
    settings.setApiKey('anthropic', ANTHROPIC_KEY)
    settings.setApiKey('openai', OPENAI_KEY)
  })

  it('identifies a card with the default provider and model, and names its source', async () => {
    const result = await identify()
    expect(result).toMatchObject({
      status: 'identified',
      card: { game: 'mtg', name: 'Lightning Bolt', set_code: 'M11', number: '149' },
      confidence: 0.95,
      low_confidence: false,
      provider: 'anthropic',
      model: 'claude-sonnet-5-5'
    })
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({ id: 'anthropic', apiKey: ANTHROPIC_KEY })
  })

  it('sends the prepared copy and leaves the original bytes untouched', async () => {
    const original = jpeg()
    const snapshot = [...original]
    await service.identifyCard({ requestId: REQUEST_ID, image: original })

    expect(preparer.prepare).toHaveBeenCalledWith(original)
    expect(created[0]!.fake.extract.mock.calls[0]![0]).toMatchObject({ image: prepared })
    expect([...original]).toEqual(snapshot)
  })

  it('reads provider, key and model on every call', async () => {
    await identify()
    settings.setActiveProvider('openai')
    expect(await identify()).toMatchObject({ provider: 'openai', model: 'gpt-6.1-terra' })

    settings.setModel('openai', 'gpt-custom')
    expect(await identify()).toMatchObject({ provider: 'openai', model: 'gpt-custom' })
    settings.setActiveProvider('anthropic')
    settings.setModel('anthropic', 'claude-custom')
    expect(await identify()).toMatchObject({ provider: 'anthropic', model: 'claude-custom' })

    expect(created.map((entry) => [entry.id, entry.apiKey])).toEqual([
      ['anthropic', ANTHROPIC_KEY],
      ['openai', OPENAI_KEY],
      ['openai', OPENAI_KEY],
      ['anthropic', ANTHROPIC_KEY]
    ])
    expect(created[2]!.fake.extract.mock.calls[0]![0]).toMatchObject({ model: 'gpt-custom' })
  })

  it('flags low confidence', async () => {
    behaviors.anthropic = () => ({ ...card, confidence: 0.4 })
    expect(await identify()).toMatchObject({ status: 'identified', low_confidence: true })
  })

  it.each(['not_a_card', 'unreadable'] as const)(
    'returns %s as a result, not an error',
    async (status) => {
      behaviors.anthropic = () => ({
        ...card,
        status,
        reason: 'No se ve ninguna carta.',
        game: null,
        name: null
      })
      expect(await identify()).toEqual({
        status,
        reason: 'No se ve ninguna carta.',
        provider: 'anthropic',
        model: 'claude-sonnet-5-5'
      })
    }
  )

  it.each([
    ['missing name', { ...card, name: null }],
    ['not an object', 'Lightning Bolt'],
    ['out-of-range confidence', { ...card, confidence: 3 }],
    ['oversized text', { ...card, name: 'x'.repeat(500) }]
  ])('rejects a reply with %s as invalid_response', async (_label, reply) => {
    behaviors.anthropic = () => reply
    expect(await codeOf(identify())).toMatchObject({
      code: 'invalid_response',
      details: { provider: 'anthropic' }
    })
  })

  it('rejects data that is not a JPEG before any outbound call', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2])
    expect(await codeOf(identify(png))).toMatchObject({ code: 'validation' })
    expect(await codeOf(identify(new Uint8Array(0)))).toMatchObject({ code: 'validation' })
    expect(created).toHaveLength(0)
    expect(preparer.prepare).not.toHaveBeenCalled()
  })

  it('fails with a validation error when the image cannot be decoded', async () => {
    preparer.prepare.mockImplementation(() => {
      throw new Error('boom')
    })
    expect(await codeOf(identify())).toMatchObject({ code: 'validation' })
    expect(created).toHaveLength(0)
  })

  it('rejects a second request that reuses an id in flight', async () => {
    let release: (value: unknown) => void = () => undefined
    behaviors.anthropic = () => new Promise((resolve) => (release = resolve))
    const first = identify()
    await vi.waitFor(() => expect(created).toHaveLength(1))
    expect(await codeOf(identify())).toMatchObject({ code: 'validation' })
    release(card)
    expect(await first).toMatchObject({ status: 'identified' })
  })
})

describe('failures', () => {
  beforeEach(() => {
    settings.setApiKey('anthropic', ANTHROPIC_KEY)
    settings.setApiKey('openai', OPENAI_KEY)
  })

  it.each([
    ['network', 'No hay conexión con Anthropic'],
    ['timeout', 'Anthropic tardó demasiado'],
    ['auth_failed', 'rechazó la clave'],
    ['model_not_found', 'no encontró el modelo'],
    ['rate_limited', 'limitando las solicitudes'],
    ['quota_exceeded', 'crédito o cuota'],
    ['unavailable', 'problema temporal'],
    ['internal', 'Revisa el modelo']
  ] as const)('maps %s to a Spanish message naming the provider', async (code, fragment) => {
    behaviors.anthropic = () => {
      throw new FakeFailure({ code, httpStatus: 400 })
    }
    const failure = await codeOf(identify())
    expect(failure).toMatchObject({ code, details: { provider: 'anthropic' } })
    expect(failure?.message).toContain(fragment)
    expect(failure?.message).toContain('Anthropic')
  })

  it('names OpenAI for the same failure', async () => {
    settings.setActiveProvider('openai')
    behaviors.openai = () => {
      throw new FakeFailure({ code: 'rate_limited' })
    }
    const failure = await codeOf(identify())
    expect(failure).toMatchObject({ code: 'rate_limited', details: { provider: 'openai' } })
    expect(failure?.message).toContain('OpenAI')
  })

  it('propagates the retry-after wait in details and in the message', async () => {
    behaviors.anthropic = () => {
      throw new FakeFailure({ code: 'rate_limited', httpStatus: 429, retryAfterSeconds: 25 })
    }
    const failure = await codeOf(identify())
    expect(failure?.details).toEqual({ provider: 'anthropic', retryAfterSeconds: 25 })
    expect(failure?.message).toContain('25 s')
  })

  it('names the configured model when it is unknown', async () => {
    settings.setModel('anthropic', 'claude-typo')
    behaviors.anthropic = () => {
      throw new FakeFailure({ code: 'model_not_found', httpStatus: 404 })
    }
    expect((await codeOf(identify()))?.message).toContain('claude-typo')
  })

  it('logs only provider, category and status, never keys or image data', async () => {
    behaviors.anthropic = () => {
      throw new FakeFailure({ code: 'auth_failed', httpStatus: 401 })
    }
    const failure = await codeOf(identify())
    expect(logs).toEqual(['[identify] provider=anthropic category=auth_failed status=401'])
    for (const text of [...logs, failure?.message ?? '', JSON.stringify(failure)]) {
      expect(text).not.toContain('ANTHROPICSECRET')
      expect(text).not.toContain('OPENAISECRET')
      expect(text).not.toContain('/9j/')
    }
  })
})

describe('deadline and cancellation', () => {
  beforeEach(() => {
    settings.setApiKey('anthropic', ANTHROPIC_KEY)
    settings.setApiKey('openai', OPENAI_KEY)
  })

  it('aborts with timeout when the overall deadline passes', async () => {
    vi.useFakeTimers()
    service = makeService(60_000)
    let signal: AbortSignal | undefined
    behaviors.anthropic = () => new Promise(() => undefined)
    const pending = codeOf(identify())
    await vi.advanceTimersByTimeAsync(0)
    signal = (created[0]!.fake.extract.mock.calls[0]![0] as { signal: AbortSignal }).signal
    expect(signal.aborted).toBe(false)

    await vi.advanceTimersByTimeAsync(60_000)
    expect(signal.aborted).toBe(true)
    expect(await pending).toMatchObject({ code: 'timeout', details: { provider: 'anthropic' } })
  })

  it.each(['anthropic', 'openai'] as const)(
    'cancel aborts the request in flight for %s and the late result is dropped',
    async (provider) => {
      settings.setActiveProvider(provider)
      let deliver: (value: unknown) => void = () => undefined
      behaviors[provider] = () => new Promise((resolve) => (deliver = resolve))
      const pending = codeOf(identify())
      await vi.waitFor(() => expect(created).toHaveLength(1))
      const { signal } = created[0]!.fake.extract.mock.calls[0]![0] as { signal: AbortSignal }

      service.cancel(REQUEST_ID)
      expect(signal.aborted).toBe(true)
      deliver(card)
      expect(await pending).toMatchObject({ code: 'cancelled', details: { provider } })
    }
  )

  it('treats cancelling an unknown id as a no-op and frees the id afterwards', async () => {
    expect(() => service.cancel('00000000-0000-4000-8000-000000000000')).not.toThrow()
    await identify()
    service.cancel(REQUEST_ID)
    expect(await identify()).toMatchObject({ status: 'identified' })
  })

  it('cancelled requests are not logged as provider failures with secrets', async () => {
    let deliver: (value: unknown) => void = () => undefined
    behaviors.anthropic = () => new Promise((resolve) => (deliver = resolve))
    const pending = codeOf(identify())
    await vi.waitFor(() => expect(created).toHaveLength(1))
    service.cancel(REQUEST_ID)
    deliver(card)
    await pending
    expect(logs.join('\n')).not.toContain('SECRET')
  })
})

describe('testConnection', () => {
  it('fails with no_api_key without building a client', async () => {
    expect(await codeOf(service.testConnection('openai'))).toMatchObject({
      code: 'no_api_key',
      details: { provider: 'openai' }
    })
    expect(created).toHaveLength(0)
  })

  it('reports the provider and model when the connection works, without sending an image', async () => {
    settings.setApiKey('openai', OPENAI_KEY)
    settings.setModel('openai', 'gpt-custom')
    expect(await service.testConnection('openai')).toEqual({
      provider: 'openai',
      model: 'gpt-custom'
    })
    expect(created[0]!.fake.testConnection).toHaveBeenCalledTimes(1)
    expect(created[0]!.fake.extract).not.toHaveBeenCalled()
    expect(preparer.prepare).not.toHaveBeenCalled()
  })

  it.each([
    ['auth_failed', 401],
    ['model_not_found', 404]
  ] as const)('maps %s from the provider', async (code, httpStatus) => {
    settings.setApiKey('anthropic', ANTHROPIC_KEY)
    behaviors.anthropic = () => {
      throw new FakeFailure({ code, httpStatus })
    }
    expect(await codeOf(service.testConnection('anthropic'))).toMatchObject({
      code,
      details: { provider: 'anthropic' }
    })
    expect(logs).toEqual([`[identify] provider=anthropic category=${code} status=${httpStatus}`])
  })

  it('tests a provider that is not the active one', async () => {
    settings.setApiKey('openai', OPENAI_KEY)
    expect(settings.view().activeProvider).toBe('anthropic')
    await service.testConnection('openai')
    expect(created[0]).toMatchObject({ id: 'openai', apiKey: OPENAI_KEY })
  })
})

describe('failureMessage', () => {
  it('names each provider and never mentions waiting for exhausted quota', () => {
    expect(failureMessage('quota_exceeded', 'openai')).toContain('OpenAI')
    expect(failureMessage('quota_exceeded', 'openai')).not.toMatch(/espera/i)
    expect(failureMessage('rate_limited', 'anthropic', { retryAfterSeconds: 120 })).toContain(
      '2 min'
    )
  })
})
