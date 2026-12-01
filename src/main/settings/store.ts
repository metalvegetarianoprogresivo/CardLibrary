import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { z } from 'zod'
import { SetVerificationInputSchema } from '../../shared/catalog'
import type { SetVerificationInput } from '../../shared/catalog'
import { AppError } from '../../shared/result'
import {
  DEFAULT_MODELS,
  DEFAULT_PROVIDER,
  DEFAULT_VERIFICATION,
  ProviderIdSchema,
  VerificationSettingsSchema
} from '../../shared/schemas'
import type { ProviderId, ProviderView, SettingsView } from '../../shared/schemas'

/** Abstraction over the OS secure storage so the store can be tested with a fake. */
export interface Cipher {
  /** Returns null when encryption can be used, otherwise a Spanish reason. */
  unavailableReason(): string | null
  encrypt(plain: string): Buffer
  decrypt(encrypted: Buffer): string
}

/** The default of the first release; Anthropic retires it on 2026-11-30. */
const RETIRED_ANTHROPIC_DEFAULT = 'claude-sonnet-4-5'

const ProviderEntrySchema = z.object({
  apiKey: z.string().min(1).optional(),
  apiKeyHint: z.string().nullable().optional(),
  model: z.string().min(1).optional()
})
type ProviderEntry = z.infer<typeof ProviderEntrySchema>

const FileV2Schema = z.object({
  version: z.literal(2),
  activeProvider: ProviderIdSchema,
  providers: z.object({
    anthropic: ProviderEntrySchema.default({}),
    openai: ProviderEntrySchema.default({})
  }),
  verification: VerificationSettingsSchema.partial().optional().catch(undefined)
})
type SettingsFile = z.infer<typeof FileV2Schema>

/** Layout written by the first release: one Anthropic key and model at the top level. */
const FileV1Schema = z.object({
  model: z.string().min(1).optional(),
  apiKey: z.string().optional(),
  apiKeyHint: z.string().nullable().optional()
})

export interface ProviderConfig {
  provider: ProviderId
  apiKey: string | null
  model: string
}

export interface SettingsStore {
  /** Safe view for the renderer: never contains a key. */
  view(): SettingsView
  setActiveProvider(provider: ProviderId): SettingsView
  setApiKey(provider: ProviderId, apiKey: string): SettingsView
  clearApiKey(provider: ProviderId): SettingsView
  /** A null model restores the provider's default. */
  setModel(provider: ProviderId, model: string | null): SettingsView
  setVerification(change: SetVerificationInput): SettingsView
  /** Main-process only. Decrypts the key for an outgoing service call. Defaults to the active provider. */
  readProviderConfig(provider?: ProviderId): ProviderConfig
}

function buildHint(apiKey: string): string {
  return apiKey.length >= 16 ? `••••${apiKey.slice(-4)}` : '••••'
}

function emptyFile(): SettingsFile {
  return {
    version: 2,
    activeProvider: DEFAULT_PROVIDER,
    providers: { anthropic: {}, openai: {} }
  }
}

/** Reads either layout. Nothing is written here: the v2 file appears on the next save. */
function parseFile(raw: unknown): SettingsFile {
  const v2 = FileV2Schema.safeParse(raw)
  if (v2.success) return v2.data

  const v1 = FileV1Schema.safeParse(raw)
  if (v1.success && !(typeof raw === 'object' && raw !== null && 'version' in raw)) {
    const file = emptyFile()
    const entry: ProviderEntry = {}
    if (v1.data.apiKey) {
      entry.apiKey = v1.data.apiKey
      entry.apiKeyHint = v1.data.apiKeyHint ?? null
    }
    if (v1.data.model && v1.data.model !== RETIRED_ANTHROPIC_DEFAULT) entry.model = v1.data.model
    file.providers.anthropic = entry
    return file
  }
  return emptyFile()
}

export function createSettingsStore(options: { filePath: string; cipher: Cipher }): SettingsStore {
  const { filePath, cipher } = options

  function load(): SettingsFile {
    if (!existsSync(filePath)) return emptyFile()
    try {
      return parseFile(JSON.parse(readFileSync(filePath, 'utf8')))
    } catch {
      return emptyFile()
    }
  }

  function save(next: SettingsFile): void {
    mkdirSync(dirname(filePath), { recursive: true })
    const temp = `${filePath}.tmp`
    writeFileSync(temp, JSON.stringify(next, null, 2), { mode: 0o600 })
    renameSync(temp, filePath)
  }

  function providerView(file: SettingsFile, provider: ProviderId): ProviderView {
    const entry = file.providers[provider]
    const hasApiKey = typeof entry.apiKey === 'string' && entry.apiKey.length > 0
    return {
      hasApiKey,
      apiKeyHint: hasApiKey ? (entry.apiKeyHint ?? null) : null,
      model: entry.model ?? DEFAULT_MODELS[provider],
      defaultModel: DEFAULT_MODELS[provider]
    }
  }

  function view(): SettingsView {
    const file = load()
    return {
      activeProvider: file.activeProvider,
      providers: {
        anthropic: providerView(file, 'anthropic'),
        openai: providerView(file, 'openai')
      },
      verification: { ...DEFAULT_VERIFICATION, ...file.verification }
    }
  }

  function update(provider: ProviderId, change: (entry: ProviderEntry) => ProviderEntry): void {
    const file = load()
    file.providers[provider] = change({ ...file.providers[provider] })
    save(file)
  }

  return {
    view,

    setActiveProvider(provider) {
      const parsed = ProviderIdSchema.safeParse(provider)
      if (!parsed.success) throw new AppError('validation', 'El proveedor no es válido.')
      save({ ...load(), activeProvider: parsed.data })
      return view()
    },

    setApiKey(provider, apiKey) {
      const trimmed = apiKey.trim()
      if (trimmed.length === 0) {
        throw new AppError('validation', 'La clave no puede estar vacía.')
      }
      const reason = cipher.unavailableReason()
      if (reason) throw new AppError('unavailable', reason)

      const encrypted = cipher.encrypt(trimmed).toString('base64')
      update(provider, (entry) => ({
        ...entry,
        apiKey: encrypted,
        apiKeyHint: buildHint(trimmed)
      }))
      return view()
    },

    clearApiKey(provider) {
      update(provider, (entry) => {
        const rest = { ...entry }
        delete rest.apiKey
        delete rest.apiKeyHint
        return rest
      })
      return view()
    },

    setModel(provider, model) {
      if (model === null) {
        update(provider, (entry) => {
          const rest = { ...entry }
          delete rest.model
          return rest
        })
        return view()
      }
      const trimmed = model.trim()
      if (trimmed.length === 0) {
        throw new AppError('validation', 'El modelo no puede estar vacío.')
      }
      update(provider, (entry) => ({ ...entry, model: trimmed }))
      return view()
    },

    setVerification(change) {
      const parsed = SetVerificationInputSchema.safeParse(change)
      if (!parsed.success)
        throw new AppError('validation', 'La configuración de verificación no es válida.')
      const file = load()
      save({ ...file, verification: { ...file.verification, ...parsed.data } })
      return view()
    },

    readProviderConfig(requested) {
      const file = load()
      const provider = requested ?? file.activeProvider
      const entry = file.providers[provider]
      const model = entry.model ?? DEFAULT_MODELS[provider]
      if (!entry.apiKey) return { provider, apiKey: null, model }
      const reason = cipher.unavailableReason()
      if (reason) throw new AppError('unavailable', reason)
      return { provider, apiKey: cipher.decrypt(Buffer.from(entry.apiKey, 'base64')), model }
    }
  }
}
