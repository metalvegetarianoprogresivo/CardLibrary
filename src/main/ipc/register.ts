import type { z } from 'zod'
import { CHANNELS } from '../../shared/channels'
import { REQUEST_SCHEMAS } from '../../shared/contract'
import type { CameraPlatformAdapter } from '../camera/access'
import { ensureCameraAccess } from '../camera/access'
import {
  bulkMoveCards,
  createCard,
  deleteCard,
  getCard,
  listCards,
  searchCards,
  updateCard
} from '../db/cards'
import type { Db } from '../db/database'
import {
  createFolder,
  deleteFolder,
  folderStats,
  getFolder,
  listFolders,
  updateFolder
} from '../db/folders'
import type { ImageStore } from '../db/images'
import type { BackupService } from '../services/backup/service'
import { createBackupService } from '../services/backup/service'
import type { CatalogService } from '../services/catalog/service'
import type { IdentifyService } from '../services/identify'
import { saveScannedCard } from '../services/save-scan'
import type { SettingsStore } from '../settings/store'
import type { AutoUpdateService } from '../updater/service'
import { handle } from './handle'
import type { HandleOptions, IpcRegistrar } from './handle'
import type { UpdateStatus } from '../../shared/updates'

export interface AppContext {
  db: Db
  images: ImageStore
  settings: SettingsStore
  camera: CameraPlatformAdapter
  identify: IdentifyService
  catalog: CatalogService
  backup?: BackupService
  updates?: AutoUpdateService
}

const DISABLED_UPDATE_STATUS: UpdateStatus = {
  state: 'disabled',
  currentVersion: '0.0.0',
  availableVersion: null,
  error: null,
  packaged: false
}

export function registerIpcHandlers(
  registrar: IpcRegistrar,
  context: AppContext,
  options: HandleOptions = {}
): void {
  const { db, images, settings, camera, identify, catalog } = context
  const backup = context.backup ?? createBackupService({ db })
  const updates = context.updates
  const on = <C extends keyof typeof REQUEST_SCHEMAS, R>(
    channel: C,
    fn: (input: z.output<(typeof REQUEST_SCHEMAS)[C]>) => R | Promise<R>
  ) => {
    const schema = REQUEST_SCHEMAS[channel] as unknown as z.ZodType<
      z.output<(typeof REQUEST_SCHEMAS)[C]>
    >
    handle(registrar, channel, schema, fn, options)
  }

  on(CHANNELS.folders.create, (input) => createFolder(db, input))
  on(CHANNELS.folders.list, () => listFolders(db))
  on(CHANNELS.folders.get, ({ id }) => getFolder(db, id))
  on(CHANNELS.folders.update, ({ id, patch }) => updateFolder(db, id, patch))
  on(CHANNELS.folders.delete, ({ id }) => {
    deleteFolder(db, id)
    return null
  })
  on(CHANNELS.folders.stats, () => folderStats(db))

  on(CHANNELS.cards.create, (input) => createCard(db, input))
  on(CHANNELS.cards.get, ({ id }) => getCard(db, id))
  on(CHANNELS.cards.list, (input) => listCards(db, input))
  on(CHANNELS.cards.update, ({ id, patch }) => updateCard(db, id, patch))
  on(CHANNELS.cards.delete, ({ id }) => {
    deleteCard(db, id, images)
    return null
  })
  on(CHANNELS.cards.search, (input) => searchCards(db, input))
  on(CHANNELS.cards.bulkMove, (input) => bulkMoveCards(db, input, images))

  on(CHANNELS.settings.get, () => settings.view())
  on(CHANNELS.settings.setActiveProvider, ({ provider }) => settings.setActiveProvider(provider))
  on(CHANNELS.settings.setApiKey, ({ provider, apiKey }) => settings.setApiKey(provider, apiKey))
  on(CHANNELS.settings.clearApiKey, ({ provider }) => settings.clearApiKey(provider))
  on(CHANNELS.settings.setModel, ({ provider, model }) => settings.setModel(provider, model))
  on(CHANNELS.settings.testConnection, ({ provider }) => identify.testConnection(provider))
  on(CHANNELS.settings.setVerification, (input) => settings.setVerification(input))

  on(CHANNELS.catalog.verify, (input) => catalog.verify(input))
  on(CHANNELS.catalog.verifySaved, (input) => catalog.verifySaved(input))
  on(CHANNELS.catalog.cancel, ({ requestId }) => {
    catalog.cancel(requestId)
    return null
  })
  on(CHANNELS.catalog.previewImage, (input) => catalog.previewImage(input))

  on(CHANNELS.scan.identify, (input) => identify.identifyCard(input))
  on(CHANNELS.scan.cancel, ({ requestId }) => {
    identify.cancel(requestId)
    return null
  })
  on(CHANNELS.scan.save, (input) => saveScannedCard({ db, images }, input))

  on(CHANNELS.camera.ensureAccess, () => ensureCameraAccess(camera))

  on(CHANNELS.backup.exportCsv, (input) => backup.exportCsv(input))
  on(CHANNELS.backup.exportJson, (input) => backup.exportJson(input))
  on(CHANNELS.backup.importJson, (input) => backup.importJson(input))
  on(CHANNELS.backup.importLegacy, (input) => backup.importLegacy(input))

  on(CHANNELS.updates.getStatus, () => updates?.getStatus() ?? DISABLED_UPDATE_STATUS)
  on(CHANNELS.updates.check, () => updates?.check() ?? DISABLED_UPDATE_STATUS)
  on(CHANNELS.updates.install, () => updates?.install() ?? DISABLED_UPDATE_STATUS)
}
