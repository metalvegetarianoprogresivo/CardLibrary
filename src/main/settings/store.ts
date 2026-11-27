import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { z } from 'zod'
import { AppError } from '../../shared/result'
import { DEFAULT_MODEL } from '../../shared/schemas'
import type { SettingsView } from '../../shared/schemas'

/** Abstraction over the OS secure storage so the store can be tested with a fake. */
export interface Cipher {
  /** Returns null when encryption can be used, otherwise a Spanish reason. */
  unavailableReason(): string | null
  encrypt(plain: string): Buffer
  decrypt(encrypted: Buffer): string
}

const FileSchema = z.object({
  model: z.string().min(1).optional(),
  apiKey: z.string().optional(),
  apiKeyHint: z.string().nullable().optional()
})
type SettingsFile = z.infer<typeof FileSchema>

export interface SettingsStore {
  /** Safe view for the renderer: never contains the key. */
  view(): SettingsView
  setApiKey(apiKey: string): SettingsView
  clearApiKey(): SettingsView
  setModel(model: string): SettingsView
  getModel(): string
  /** Main-process only. Decrypts the key for an outgoing service call. */
  readApiKey(): string | null
}

function buildHint(apiKey: string): string {
  return apiKey.length >= 16 ? `••••${apiKey.slice(-4)}` : '••••'
}

export function createSettingsStore(options: { filePath: string; cipher: Cipher }): SettingsStore {
  const { filePath, cipher } = options

  function load(): SettingsFile {
    if (!existsSync(filePath)) return {}
    try {
      return FileSchema.parse(JSON.parse(readFileSync(filePath, 'utf8')))
    } catch {
      return {}
    }
  }

  function save(next: SettingsFile): void {
    mkdirSync(dirname(filePath), { recursive: true })
    const temp = `${filePath}.tmp`
    writeFileSync(temp, JSON.stringify(next, null, 2), { mode: 0o600 })
    renameSync(temp, filePath)
  }

  function view(): SettingsView {
    const file = load()
    const hasApiKey = typeof file.apiKey === 'string' && file.apiKey.length > 0
    return {
      hasApiKey,
      apiKeyHint: hasApiKey ? (file.apiKeyHint ?? null) : null,
      model: file.model ?? DEFAULT_MODEL
    }
  }

  return {
    view,

    setApiKey(apiKey) {
      const trimmed = apiKey.trim()
      if (trimmed.length === 0) {
        throw new AppError('validation', 'La clave no puede estar vacía.')
      }
      const reason = cipher.unavailableReason()
      if (reason) throw new AppError('unavailable', reason)

      const encrypted = cipher.encrypt(trimmed).toString('base64')
      save({ ...load(), apiKey: encrypted, apiKeyHint: buildHint(trimmed) })
      return view()
    },

    clearApiKey() {
      const next = load()
      delete next.apiKey
      delete next.apiKeyHint
      save(next)
      return view()
    },

    setModel(model) {
      const trimmed = model.trim()
      if (trimmed.length === 0) {
        throw new AppError('validation', 'El modelo no puede estar vacío.')
      }
      save({ ...load(), model: trimmed })
      return view()
    },

    getModel() {
      return load().model ?? DEFAULT_MODEL
    },

    readApiKey() {
      const file = load()
      if (!file.apiKey) return null
      const reason = cipher.unavailableReason()
      if (reason) throw new AppError('unavailable', reason)
      return cipher.decrypt(Buffer.from(file.apiKey, 'base64'))
    }
  }
}
