import { z } from 'zod'
import { CHANNELS } from './channels'
import type { Result } from './result'
import {
  CatalogCancelInputSchema,
  PreviewImageInputSchema,
  SetVerificationInputSchema,
  VerifyInputSchema,
  VerifySavedInputSchema
} from './catalog'
import type {
  PreviewImageInput,
  PreviewImageResult,
  SetVerificationInput,
  VerificationResult,
  VerifyInput,
  VerifySavedInput
} from './catalog'
import {
  BackupExportInputSchema,
  BackupImportInputSchema,
  BackupLegacyImportInputSchema
} from './backup'
import type {
  BackupExportResult,
  BackupImportResult,
  BackupLegacyImportResult
} from './backup'
import type { UpdateStatus } from './updates'
import { IdentifyRequestSchema, ScanCancelRequestSchema, ScanSaveRequestSchema } from './identify'
import type { IdentifyRequest, IdentifyResult, ScanSaveRequest, ScanSaveResult } from './identify'
import {
  CardBulkMoveInputSchema,
  CardCreateInputSchema,
  CardListInputSchema,
  CardSearchInputSchema,
  CardUpdateInputSchema,
  FolderCreateInputSchema,
  FolderUpdateInputSchema,
  IdRequestSchema,
  ProviderRequestSchema,
  SetActiveProviderInputSchema,
  SetApiKeyInputSchema,
  SetModelInputSchema
} from './schemas'
import type {
  CameraAccessResult,
  Card,
  CardBulkMoveRequest,
  CardBulkMoveResult,
  CardCreateRequest,
  CardListRequest,
  CardSearchRequest,
  CardUpdateInput,
  Folder,
  FolderStatsEntry,
  IdRequest,
  ProviderId,
  SettingsView,
  TestConnectionResult
} from './schemas'

const noPayload = z.undefined()

/** Request schema for every channel. Handlers in main must be registered with these. */
export const REQUEST_SCHEMAS = {
  [CHANNELS.folders.create]: FolderCreateInputSchema,
  [CHANNELS.folders.list]: noPayload,
  [CHANNELS.folders.get]: IdRequestSchema,
  [CHANNELS.folders.update]: FolderUpdateInputSchema,
  [CHANNELS.folders.delete]: IdRequestSchema,
  [CHANNELS.folders.stats]: noPayload,
  [CHANNELS.cards.create]: CardCreateInputSchema,
  [CHANNELS.cards.get]: IdRequestSchema,
  [CHANNELS.cards.list]: CardListInputSchema.optional().transform((value) =>
    CardListInputSchema.parse(value ?? {})
  ),
  [CHANNELS.cards.update]: CardUpdateInputSchema,
  [CHANNELS.cards.delete]: IdRequestSchema,
  [CHANNELS.cards.search]: CardSearchInputSchema,
  [CHANNELS.cards.bulkMove]: CardBulkMoveInputSchema,
  [CHANNELS.settings.get]: noPayload,
  [CHANNELS.settings.setActiveProvider]: SetActiveProviderInputSchema,
  [CHANNELS.settings.setApiKey]: SetApiKeyInputSchema,
  [CHANNELS.settings.clearApiKey]: ProviderRequestSchema,
  [CHANNELS.settings.setModel]: SetModelInputSchema,
  [CHANNELS.settings.testConnection]: ProviderRequestSchema,
  [CHANNELS.settings.setVerification]: SetVerificationInputSchema,
  [CHANNELS.catalog.verify]: VerifyInputSchema,
  [CHANNELS.catalog.verifySaved]: VerifySavedInputSchema,
  [CHANNELS.catalog.cancel]: CatalogCancelInputSchema,
  [CHANNELS.catalog.previewImage]: PreviewImageInputSchema,
  [CHANNELS.scan.identify]: IdentifyRequestSchema,
  [CHANNELS.scan.cancel]: ScanCancelRequestSchema,
  [CHANNELS.scan.save]: ScanSaveRequestSchema,
  [CHANNELS.camera.ensureAccess]: noPayload,
  [CHANNELS.backup.exportCsv]: BackupExportInputSchema,
  [CHANNELS.backup.exportJson]: BackupExportInputSchema,
  [CHANNELS.backup.importJson]: BackupImportInputSchema,
  [CHANNELS.backup.importLegacy]: BackupLegacyImportInputSchema,
  [CHANNELS.updates.getStatus]: noPayload,
  [CHANNELS.updates.check]: noPayload,
  [CHANNELS.updates.install]: noPayload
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
  [CHANNELS.folders.stats]: { request: undefined; response: FolderStatsEntry[] }
  [CHANNELS.cards.create]: { request: CardCreateRequest; response: Card }
  [CHANNELS.cards.get]: { request: IdRequest; response: Card }
  [CHANNELS.cards.list]: { request: CardListRequest | undefined; response: Card[] }
  [CHANNELS.cards.update]: { request: CardUpdateInput; response: Card }
  [CHANNELS.cards.delete]: { request: IdRequest; response: null }
  [CHANNELS.cards.search]: { request: CardSearchRequest; response: Card[] }
  [CHANNELS.cards.bulkMove]: { request: CardBulkMoveRequest; response: CardBulkMoveResult }
  [CHANNELS.settings.get]: { request: undefined; response: SettingsView }
  [CHANNELS.settings.setActiveProvider]: {
    request: { provider: ProviderId }
    response: SettingsView
  }
  [CHANNELS.settings.setApiKey]: {
    request: { provider: ProviderId; apiKey: string }
    response: SettingsView
  }
  [CHANNELS.settings.clearApiKey]: { request: { provider: ProviderId }; response: SettingsView }
  [CHANNELS.settings.setModel]: {
    request: { provider: ProviderId; model: string | null }
    response: SettingsView
  }
  [CHANNELS.settings.testConnection]: {
    request: { provider: ProviderId }
    response: TestConnectionResult
  }
  [CHANNELS.settings.setVerification]: {
    request: SetVerificationInput
    response: SettingsView
  }
  [CHANNELS.catalog.verify]: { request: VerifyInput; response: VerificationResult }
  [CHANNELS.catalog.verifySaved]: { request: VerifySavedInput; response: VerificationResult }
  [CHANNELS.catalog.cancel]: { request: { requestId: string }; response: null }
  [CHANNELS.catalog.previewImage]: { request: PreviewImageInput; response: PreviewImageResult }
  [CHANNELS.scan.identify]: { request: IdentifyRequest; response: IdentifyResult }
  [CHANNELS.scan.cancel]: { request: { requestId: string }; response: null }
  [CHANNELS.scan.save]: { request: ScanSaveRequest; response: ScanSaveResult }
  [CHANNELS.camera.ensureAccess]: { request: undefined; response: CameraAccessResult }
  [CHANNELS.backup.exportCsv]: {
    request: z.input<typeof BackupExportInputSchema> | undefined
    response: BackupExportResult
  }
  [CHANNELS.backup.exportJson]: {
    request: z.input<typeof BackupExportInputSchema> | undefined
    response: BackupExportResult
  }
  [CHANNELS.backup.importJson]: {
    request: z.input<typeof BackupImportInputSchema>
    response: BackupImportResult
  }
  [CHANNELS.backup.importLegacy]: {
    request: z.input<typeof BackupLegacyImportInputSchema>
    response: BackupLegacyImportResult
  }
  [CHANNELS.updates.getStatus]: { request: undefined; response: UpdateStatus }
  [CHANNELS.updates.check]: { request: undefined; response: UpdateStatus }
  [CHANNELS.updates.install]: { request: undefined; response: UpdateStatus }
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
    stats: ApiFn<typeof CHANNELS.folders.stats>
  }
  cards: {
    create: ApiFn<typeof CHANNELS.cards.create>
    get: ApiFn<typeof CHANNELS.cards.get>
    list: ApiFn<typeof CHANNELS.cards.list>
    update: ApiFn<typeof CHANNELS.cards.update>
    delete: ApiFn<typeof CHANNELS.cards.delete>
    search: ApiFn<typeof CHANNELS.cards.search>
    bulkMove: ApiFn<typeof CHANNELS.cards.bulkMove>
  }
  settings: {
    get: ApiFn<typeof CHANNELS.settings.get>
    setActiveProvider: ApiFn<typeof CHANNELS.settings.setActiveProvider>
    setApiKey: ApiFn<typeof CHANNELS.settings.setApiKey>
    clearApiKey: ApiFn<typeof CHANNELS.settings.clearApiKey>
    setModel: ApiFn<typeof CHANNELS.settings.setModel>
    testConnection: ApiFn<typeof CHANNELS.settings.testConnection>
    setVerification: ApiFn<typeof CHANNELS.settings.setVerification>
  }
  catalog: {
    verify: ApiFn<typeof CHANNELS.catalog.verify>
    verifySaved: ApiFn<typeof CHANNELS.catalog.verifySaved>
    cancel: ApiFn<typeof CHANNELS.catalog.cancel>
    previewImage: ApiFn<typeof CHANNELS.catalog.previewImage>
  }
  scan: {
    identify: ApiFn<typeof CHANNELS.scan.identify>
    cancel: ApiFn<typeof CHANNELS.scan.cancel>
    save: ApiFn<typeof CHANNELS.scan.save>
  }
  camera: {
    ensureAccess: ApiFn<typeof CHANNELS.camera.ensureAccess>
  }
  backup: {
    exportCsv: ApiFn<typeof CHANNELS.backup.exportCsv>
    exportJson: ApiFn<typeof CHANNELS.backup.exportJson>
    importJson: ApiFn<typeof CHANNELS.backup.importJson>
    importLegacy: ApiFn<typeof CHANNELS.backup.importLegacy>
  }
  updates: {
    getStatus: ApiFn<typeof CHANNELS.updates.getStatus>
    check: ApiFn<typeof CHANNELS.updates.check>
    install: ApiFn<typeof CHANNELS.updates.install>
  }
}
