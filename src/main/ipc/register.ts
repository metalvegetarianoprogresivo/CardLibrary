import type { z } from 'zod'
import { CHANNELS } from '../../shared/channels'
import { REQUEST_SCHEMAS } from '../../shared/contract'
import type { CameraPlatformAdapter } from '../camera/access'
import { ensureCameraAccess } from '../camera/access'
import { createCard, deleteCard, getCard, listCards, searchCards, updateCard } from '../db/cards'
import type { Db } from '../db/database'
import { createFolder, deleteFolder, getFolder, listFolders, updateFolder } from '../db/folders'
import type { ImageStore } from '../db/images'
import type { SettingsStore } from '../settings/store'
import { handle } from './handle'
import type { HandleOptions, IpcRegistrar } from './handle'

export interface AppContext {
  db: Db
  images: ImageStore
  settings: SettingsStore
  camera: CameraPlatformAdapter
}

export function registerIpcHandlers(
  registrar: IpcRegistrar,
  context: AppContext,
  options: HandleOptions = {}
): void {
  const { db, images, settings, camera } = context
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

  on(CHANNELS.cards.create, (input) => createCard(db, input))
  on(CHANNELS.cards.get, ({ id }) => getCard(db, id))
  on(CHANNELS.cards.list, (input) => listCards(db, input))
  on(CHANNELS.cards.update, ({ id, patch }) => updateCard(db, id, patch))
  on(CHANNELS.cards.delete, ({ id }) => {
    deleteCard(db, id, images)
    return null
  })
  on(CHANNELS.cards.search, (input) => searchCards(db, input))

  on(CHANNELS.settings.get, () => settings.view())
  on(CHANNELS.settings.setActiveProvider, ({ provider }) => settings.setActiveProvider(provider))
  on(CHANNELS.settings.setApiKey, ({ provider, apiKey }) => settings.setApiKey(provider, apiKey))
  on(CHANNELS.settings.clearApiKey, ({ provider }) => settings.clearApiKey(provider))
  on(CHANNELS.settings.setModel, ({ provider, model }) => settings.setModel(provider, model))

  on(CHANNELS.camera.ensureAccess, () => ensureCameraAccess(camera))
}
