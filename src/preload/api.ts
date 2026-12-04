import { CHANNELS } from '../shared/channels'
import type { ApiContract, WindowApi } from '../shared/contract'
import type { Result } from '../shared/result'

export type Invoke = (channel: string, payload?: unknown) => Promise<unknown>

/**
 * Builds the `window.api` object. Every method is a fixed, named channel call; nothing generic
 * (no `send`, `on` or raw `invoke`) is exposed. `invoke` is injected so this stays testable.
 */
export function createApi(invoke: Invoke): WindowApi {
  const call =
    <C extends keyof ApiContract>(channel: C) =>
    (payload?: ApiContract[C]['request']) =>
      invoke(channel, payload) as Promise<Result<ApiContract[C]['response']>>

  return {
    folders: {
      create: call(CHANNELS.folders.create),
      list: call(CHANNELS.folders.list),
      get: call(CHANNELS.folders.get),
      update: call(CHANNELS.folders.update),
      delete: call(CHANNELS.folders.delete),
      stats: call(CHANNELS.folders.stats)
    },
    cards: {
      create: call(CHANNELS.cards.create),
      get: call(CHANNELS.cards.get),
      list: call(CHANNELS.cards.list),
      update: call(CHANNELS.cards.update),
      delete: call(CHANNELS.cards.delete),
      search: call(CHANNELS.cards.search),
      bulkMove: call(CHANNELS.cards.bulkMove)
    },
    settings: {
      get: call(CHANNELS.settings.get),
      setActiveProvider: call(CHANNELS.settings.setActiveProvider),
      setApiKey: call(CHANNELS.settings.setApiKey),
      clearApiKey: call(CHANNELS.settings.clearApiKey),
      setModel: call(CHANNELS.settings.setModel),
      testConnection: call(CHANNELS.settings.testConnection),
      setVerification: call(CHANNELS.settings.setVerification)
    },
    catalog: {
      verify: call(CHANNELS.catalog.verify),
      verifySaved: call(CHANNELS.catalog.verifySaved),
      cancel: call(CHANNELS.catalog.cancel),
      previewImage: call(CHANNELS.catalog.previewImage)
    },
    scan: {
      identify: call(CHANNELS.scan.identify),
      cancel: call(CHANNELS.scan.cancel),
      save: call(CHANNELS.scan.save)
    },
    camera: {
      ensureAccess: call(CHANNELS.camera.ensureAccess)
    },
    backup: {
      exportCsv: call(CHANNELS.backup.exportCsv),
      exportJson: call(CHANNELS.backup.exportJson),
      importJson: call(CHANNELS.backup.importJson),
      importLegacy: call(CHANNELS.backup.importLegacy)
    },
    updates: {
      getStatus: call(CHANNELS.updates.getStatus),
      check: call(CHANNELS.updates.check),
      install: call(CHANNELS.updates.install)
    }
  }
}
