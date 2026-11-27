import { z } from 'zod'
import { CHANNELS } from './channels'
import type { Result } from './result'
import {
  CardCreateInputSchema,
  CardListInputSchema,
  CardSearchInputSchema,
  CardUpdateInputSchema,
  FolderCreateInputSchema,
  FolderUpdateInputSchema,
  IdRequestSchema,
  SetApiKeyInputSchema,
  SetModelInputSchema
} from './schemas'
import type {
  CameraAccessResult,
  Card,
  CardCreateRequest,
  CardListRequest,
  CardSearchRequest,
  CardUpdateInput,
  Folder,
  IdRequest,
  SettingsView
} from './schemas'

const noPayload = z.undefined()

/** Request schema for every channel. Handlers in main must be registered with these. */
export const REQUEST_SCHEMAS = {
  [CHANNELS.folders.create]: FolderCreateInputSchema,
  [CHANNELS.folders.list]: noPayload,
  [CHANNELS.folders.get]: IdRequestSchema,
  [CHANNELS.folders.update]: FolderUpdateInputSchema,
  [CHANNELS.folders.delete]: IdRequestSchema,
  [CHANNELS.cards.create]: CardCreateInputSchema,
  [CHANNELS.cards.get]: IdRequestSchema,
  [CHANNELS.cards.list]: CardListInputSchema.optional().transform((value) =>
    CardListInputSchema.parse(value ?? {})
  ),
  [CHANNELS.cards.update]: CardUpdateInputSchema,
  [CHANNELS.cards.delete]: IdRequestSchema,
  [CHANNELS.cards.search]: CardSearchInputSchema,
  [CHANNELS.settings.get]: noPayload,
  [CHANNELS.settings.setApiKey]: SetApiKeyInputSchema,
  [CHANNELS.settings.clearApiKey]: noPayload,
  [CHANNELS.settings.setModel]: SetModelInputSchema,
  [CHANNELS.camera.ensureAccess]: noPayload
} as const

/** Single source of truth for what each channel accepts and returns. */
export interface ApiContract {
  [CHANNELS.folders.create]: {
    request: z.input<typeof FolderCreateInputSchema>
    response: Folder
  }
  [CHANNELS.folders.list]: { request: undefined; response: Folder[] }
  [CHANNELS.folders.get]: { request: IdRequest; response: Folder }
  [CHANNELS.folders.update]: {
    request: z.input<typeof FolderUpdateInputSchema>
    response: Folder
  }
  [CHANNELS.folders.delete]: { request: IdRequest; response: null }
  [CHANNELS.cards.create]: { request: CardCreateRequest; response: Card }
  [CHANNELS.cards.get]: { request: IdRequest; response: Card }
  [CHANNELS.cards.list]: { request: CardListRequest | undefined; response: Card[] }
  [CHANNELS.cards.update]: { request: CardUpdateInput; response: Card }
  [CHANNELS.cards.delete]: { request: IdRequest; response: null }
  [CHANNELS.cards.search]: { request: CardSearchRequest; response: Card[] }
  [CHANNELS.settings.get]: { request: undefined; response: SettingsView }
  [CHANNELS.settings.setApiKey]: { request: { apiKey: string }; response: SettingsView }
  [CHANNELS.settings.clearApiKey]: { request: undefined; response: SettingsView }
  [CHANNELS.settings.setModel]: { request: { model: string }; response: SettingsView }
  [CHANNELS.camera.ensureAccess]: { request: undefined; response: CameraAccessResult }
}

export type ApiFn<C extends keyof ApiContract> = undefined extends ApiContract[C]['request']
  ? (request?: ApiContract[C]['request']) => Promise<Result<ApiContract[C]['response']>>
  : (request: ApiContract[C]['request']) => Promise<Result<ApiContract[C]['response']>>

/** The typed surface exposed to the renderer as `window.api`. */
export interface WindowApi {
  folders: {
    create: ApiFn<typeof CHANNELS.folders.create>
    list: ApiFn<typeof CHANNELS.folders.list>
    get: ApiFn<typeof CHANNELS.folders.get>
    update: ApiFn<typeof CHANNELS.folders.update>
    delete: ApiFn<typeof CHANNELS.folders.delete>
  }
  cards: {
    create: ApiFn<typeof CHANNELS.cards.create>
    get: ApiFn<typeof CHANNELS.cards.get>
    list: ApiFn<typeof CHANNELS.cards.list>
    update: ApiFn<typeof CHANNELS.cards.update>
    delete: ApiFn<typeof CHANNELS.cards.delete>
    search: ApiFn<typeof CHANNELS.cards.search>
  }
  settings: {
    get: ApiFn<typeof CHANNELS.settings.get>
    setApiKey: ApiFn<typeof CHANNELS.settings.setApiKey>
    clearApiKey: ApiFn<typeof CHANNELS.settings.clearApiKey>
    setModel: ApiFn<typeof CHANNELS.settings.setModel>
  }
  camera: {
    ensureAccess: ApiFn<typeof CHANNELS.camera.ensureAccess>
  }
}
