import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_MODELS } from '../../shared/schemas'
import { createSettingsStore } from './store'
import type { Cipher } from './store'

const SECRET = 'sk-ant-api03-SUPERSECRETVALUE-1234'
const OPENAI_SECRET = 'sk-proj-OPENAISECRETVALUE-5678'

function fakeCipher(unavailable: string | null = null): Cipher {
  return {
    unavailableReason: () => unavailable,
    encrypt: (plain) =>
      Buffer.from(Buffer.from(plain, 'utf8').toString('hex').split('').reverse().join('')),
    decrypt: (encrypted) =>
      Buffer.from(encrypted.toString().split('').reverse().join(''), 'hex').toString('utf8')
  }
}

let dir: string
const filePath = () => join(dir, 'settings.json')
const open = (cipher = fakeCipher()) => createSettingsStore({ filePath: filePath(), cipher })
const diskText = () =>
  readdirSync(dir)
    .map((file) => readFileSync(join(dir, file), 'utf8'))
    .join('\n')

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'card-inventory-settings-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('settings store', () => {
  it('starts with Anthropic active, no keys and the documented default models', () => {
    expect(open().view()).toEqual({
      activeProvider: 'anthropic',
      providers: {
        anthropic: {
          hasApiKey: false,
          apiKeyHint: null,
          model: DEFAULT_MODELS.anthropic,
          defaultModel: DEFAULT_MODELS.anthropic
        },
        openai: {
          hasApiKey: false,
          apiKeyHint: null,
          model: DEFAULT_MODELS.openai,
          defaultModel: DEFAULT_MODELS.openai
        }
      },
      verification: { enabled: true, currency: 'USD' }
    })
    expect(DEFAULT_MODELS).toEqual({ anthropic: 'claude-sonnet-5-5', openai: 'gpt-6.1-terra' })
  })

  it('saves each key encrypted with a masked hint and no plaintext on disk', () => {
    const store = open()
    store.setApiKey('anthropic', `  ${SECRET}  `)
    const view = store.setApiKey('openai', OPENAI_SECRET)

    expect(view.providers.anthropic).toMatchObject({ hasApiKey: true, apiKeyHint: '••••1234' })
    expect(view.providers.openai).toMatchObject({ hasApiKey: true, apiKeyHint: '••••5678' })
    expect(diskText()).not.toContain(SECRET)
    expect(diskText()).not.toContain(OPENAI_SECRET)
    expect(JSON.stringify(view)).not.toContain('SECRETVALUE')
    expect(store.readProviderConfig('anthropic').apiKey).toBe(SECRET)
    expect(store.readProviderConfig('openai').apiKey).toBe(OPENAI_SECRET)
  })

  it('does not reveal any characters of short keys', () => {
    expect(open().setApiKey('openai', 'short').providers.openai.apiKeyHint).toBe('••••')
  })

  it('keeps the two providers independent when replacing and removing keys', () => {
    const store = open()
    store.setApiKey('anthropic', SECRET)
    store.setApiKey('openai', OPENAI_SECRET)

    store.setApiKey('openai', 'sk-proj-REPLACEDVALUE-9876')
    expect(store.readProviderConfig('openai').apiKey).toBe('sk-proj-REPLACEDVALUE-9876')
    expect(store.readProviderConfig('anthropic').apiKey).toBe(SECRET)

    const view = store.clearApiKey('anthropic')
    expect(view.providers.anthropic).toMatchObject({ hasApiKey: false, apiKeyHint: null })
    expect(view.providers.openai.hasApiKey).toBe(true)
    expect(store.readProviderConfig('anthropic').apiKey).toBeNull()
    expect(readFileSync(filePath(), 'utf8')).not.toContain(SECRET)
  })

  it('rejects empty keys and stores nothing', () => {
    const store = open()
    expect(() => store.setApiKey('openai', '   ')).toThrow(/vacía/)
    expect(store.view().providers.openai.hasApiKey).toBe(false)
  })

  it('refuses to store any key when encryption is unavailable', () => {
    const store = open(fakeCipher('Sin llavero disponible.'))
    expect(() => store.setApiKey('anthropic', SECRET)).toThrow('Sin llavero disponible.')
    expect(() => store.setApiKey('openai', OPENAI_SECRET)).toThrow('Sin llavero disponible.')
    expect(store.view().providers.anthropic.hasApiKey).toBe(false)
    expect(() => readFileSync(filePath(), 'utf8')).toThrow()
  })

  it('persists the active provider and defaults to the active one when reading config', () => {
    const store = open()
    store.setApiKey('openai', OPENAI_SECRET)
    expect(store.setActiveProvider('openai').activeProvider).toBe('openai')

    const reopened = open()
    expect(reopened.view().activeProvider).toBe('openai')
    expect(reopened.readProviderConfig()).toEqual({
      provider: 'openai',
      apiKey: OPENAI_SECRET,
      model: DEFAULT_MODELS.openai
    })
  })

  it('allows selecting a provider that has no key', () => {
    const view = open().setActiveProvider('openai')
    expect(view.activeProvider).toBe('openai')
    expect(view.providers.openai.hasApiKey).toBe(false)
  })

  it('rejects an unknown provider and leaves the choice unchanged', () => {
    const store = open()
    expect(() => store.setActiveProvider('google' as never)).toThrow(/proveedor/)
    expect(store.view().activeProvider).toBe('anthropic')
  })

  it('stores a model per provider, trims it and keeps keys when it changes', () => {
    const store = open()
    store.setApiKey('anthropic', SECRET)
    store.setModel('anthropic', ' claude-custom ')
    store.setModel('openai', 'gpt-custom')

    const reopened = open()
    expect(reopened.readProviderConfig('anthropic')).toMatchObject({
      model: 'claude-custom',
      apiKey: SECRET
    })
    expect(reopened.readProviderConfig('openai').model).toBe('gpt-custom')
    expect(() => reopened.setModel('openai', '  ')).toThrow(/vacío/)
    expect(reopened.readProviderConfig('openai').model).toBe('gpt-custom')
  })

  it('restores the default model by removing the stored value', () => {
    const store = open()
    store.setModel('openai', 'gpt-custom')
    store.setModel('anthropic', 'claude-custom')
    const view = store.setModel('openai', null)

    expect(view.providers.openai.model).toBe(DEFAULT_MODELS.openai)
    expect(view.providers.anthropic.model).toBe('claude-custom')
    expect(readFileSync(filePath(), 'utf8')).not.toContain('gpt-custom')
  })

  it('writes the settings file readable only by the owner', () => {
    open().setActiveProvider('openai')
    if (process.platform !== 'win32') {
      expect(statSync(filePath()).mode & 0o077).toBe(0)
    }
  })
})

describe('settings migration from the first release', () => {
  const v1 = (extra: Record<string, unknown>) =>
    writeFileSync(
      filePath(),
      JSON.stringify({
        apiKey: fakeCipher().encrypt(SECRET).toString('base64'),
        apiKeyHint: '••••1234',
        ...extra
      })
    )

  it('keeps the existing Anthropic key and hint and makes Anthropic active, without any write', () => {
    v1({ model: 'claude-sonnet-4-5' })
    const before = readFileSync(filePath(), 'utf8')
    const store = open()

    const view = store.view()
    expect(view.activeProvider).toBe('anthropic')
    expect(view.providers.anthropic).toMatchObject({ hasApiKey: true, apiKeyHint: '••••1234' })
    expect(view.providers.openai.hasApiKey).toBe(false)
    expect(store.readProviderConfig('anthropic').apiKey).toBe(SECRET)
    expect(readFileSync(filePath(), 'utf8')).toBe(before)
  })

  it('treats the retired default model as not configured', () => {
    v1({ model: 'claude-sonnet-4-5' })
    expect(open().view().providers.anthropic.model).toBe(DEFAULT_MODELS.anthropic)
  })

  it('preserves a custom model', () => {
    v1({ model: 'claude-opus-4-1' })
    expect(open().readProviderConfig('anthropic').model).toBe('claude-opus-4-1')
  })

  it('migrates a model-only file and writes the v2 layout on the next save', () => {
    writeFileSync(filePath(), JSON.stringify({ model: 'claude-custom' }))
    const store = open()
    expect(store.view().providers.anthropic.model).toBe('claude-custom')

    store.setActiveProvider('openai')
    const written = JSON.parse(readFileSync(filePath(), 'utf8'))
    expect(written).toMatchObject({
      version: 2,
      activeProvider: 'openai',
      providers: { anthropic: { model: 'claude-custom' } }
    })
    expect(written).not.toHaveProperty('model')
    expect(written).not.toHaveProperty('apiKey')
  })

  it('moves the ciphertext as is and never stores it in plaintext after the next save', () => {
    v1({})
    const store = open()
    store.setApiKey('openai', OPENAI_SECRET)
    expect(diskText()).not.toContain(SECRET)
    expect(store.readProviderConfig('anthropic').apiKey).toBe(SECRET)
  })

  it('does not decrypt anything just to migrate', () => {
    v1({})
    let decrypts = 0
    const cipher = fakeCipher()
    const counting: Cipher = {
      ...cipher,
      decrypt: (encrypted) => {
        decrypts += 1
        return cipher.decrypt(encrypted)
      }
    }
    const store = open(counting)
    store.view()
    expect(decrypts).toBe(0)
  })
})

describe('unreadable settings', () => {
  it.each([
    ['invalid JSON', '{not json'],
    ['an unknown version', JSON.stringify({ version: 3, providers: {} })],
    ['an unknown active provider', JSON.stringify({ version: 2, activeProvider: 'google' })]
  ])('starts with defaults for %s and leaves the file untouched until a save', (_label, text) => {
    writeFileSync(filePath(), text)
    const store = open()

    expect(store.view().activeProvider).toBe('anthropic')
    expect(store.view().providers.anthropic.hasApiKey).toBe(false)
    expect(store.readProviderConfig().apiKey).toBeNull()
    expect(readFileSync(filePath(), 'utf8')).toBe(text)

    store.setModel('openai', 'gpt-custom')
    expect(JSON.parse(readFileSync(filePath(), 'utf8'))).toMatchObject({ version: 2 })
  })

  it('recovers when the file is removed', () => {
    const store = open()
    store.setModel('openai', 'x')
    rmSync(filePath())
    expect(store.view().providers.openai.model).toBe(DEFAULT_MODELS.openai)
  })
})
