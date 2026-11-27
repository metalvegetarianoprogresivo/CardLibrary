import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_MODEL } from '../../shared/schemas'
import { createSettingsStore } from './store'
import type { Cipher } from './store'

const SECRET = 'sk-ant-api03-SUPERSECRETVALUE-1234'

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

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'card-inventory-settings-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('settings store', () => {
  it('reports no key and the default model initially', () => {
    const store = createSettingsStore({ filePath: filePath(), cipher: fakeCipher() })
    expect(store.view()).toEqual({ hasApiKey: false, apiKeyHint: null, model: DEFAULT_MODEL })
  })

  it('saves the key encrypted, with a masked hint and no plaintext on disk', () => {
    const store = createSettingsStore({ filePath: filePath(), cipher: fakeCipher() })
    const view = store.setApiKey(`  ${SECRET}  `)

    expect(view).toEqual({ hasApiKey: true, apiKeyHint: '••••1234', model: DEFAULT_MODEL })
    for (const file of readdirSync(dir)) {
      expect(readFileSync(join(dir, file), 'utf8')).not.toContain(SECRET)
    }
    expect(JSON.stringify(view)).not.toContain(SECRET)
    expect(store.readApiKey()).toBe(SECRET)
  })

  it('does not reveal any characters of short keys', () => {
    const store = createSettingsStore({ filePath: filePath(), cipher: fakeCipher() })
    expect(store.setApiKey('short').apiKeyHint).toBe('••••')
  })

  it('replaces an existing key', () => {
    const store = createSettingsStore({ filePath: filePath(), cipher: fakeCipher() })
    store.setApiKey(SECRET)
    store.setApiKey('sk-ant-api03-ANOTHERVALUE-9876')
    expect(store.readApiKey()).toBe('sk-ant-api03-ANOTHERVALUE-9876')
    expect(store.view().apiKeyHint).toBe('••••9876')
  })

  it('removes the key', () => {
    const store = createSettingsStore({ filePath: filePath(), cipher: fakeCipher() })
    store.setApiKey(SECRET)
    expect(store.clearApiKey()).toEqual({
      hasApiKey: false,
      apiKeyHint: null,
      model: DEFAULT_MODEL
    })
    expect(store.readApiKey()).toBeNull()
    expect(readFileSync(filePath(), 'utf8')).not.toContain('apiKey')
  })

  it('rejects empty keys and stores nothing', () => {
    const store = createSettingsStore({ filePath: filePath(), cipher: fakeCipher() })
    expect(() => store.setApiKey('   ')).toThrow(/vacía/)
    expect(store.view().hasApiKey).toBe(false)
  })

  it('refuses to store the key when encryption is unavailable', () => {
    const store = createSettingsStore({
      filePath: filePath(),
      cipher: fakeCipher('Sin llavero disponible.')
    })
    expect(() => store.setApiKey(SECRET)).toThrow('Sin llavero disponible.')
    expect(store.view().hasApiKey).toBe(false)
    expect(() => readFileSync(filePath(), 'utf8')).toThrow()
  })

  it('persists the model and keeps the key when the model changes', () => {
    const store = createSettingsStore({ filePath: filePath(), cipher: fakeCipher() })
    store.setApiKey(SECRET)
    expect(store.setModel(' claude-custom ').model).toBe('claude-custom')

    const reopened = createSettingsStore({ filePath: filePath(), cipher: fakeCipher() })
    expect(reopened.getModel()).toBe('claude-custom')
    expect(reopened.readApiKey()).toBe(SECRET)
    expect(() => reopened.setModel('  ')).toThrow(/vacío/)
  })

  it('recovers from a corrupted settings file', () => {
    const store = createSettingsStore({ filePath: filePath(), cipher: fakeCipher() })
    store.setModel('x')
    rmSync(filePath())
    expect(store.view().model).toBe(DEFAULT_MODEL)
  })
})
