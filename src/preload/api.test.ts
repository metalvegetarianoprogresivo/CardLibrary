import { describe, expect, it, vi } from 'vitest'
import { allChannels } from '../shared/channels'
import { createApi } from './api'

describe('createApi', () => {
  it('exposes only typed domain groups with named functions', () => {
    const api = createApi(vi.fn())
    expect(Object.keys(api).sort()).toEqual([
      'backup',
      'camera',
      'cards',
      'catalog',
      'folders',
      'scan',
      'settings',
      'updates'
    ])

    const forbidden = ['ipcRenderer', 'send', 'on', 'invoke', 'once', 'removeListener', 'sendSync']
    for (const key of forbidden) {
      expect(api).not.toHaveProperty(key)
      for (const group of Object.values(api)) {
        expect(group).not.toHaveProperty(key)
      }
    }
    for (const group of Object.values(api)) {
      for (const fn of Object.values(group)) expect(typeof fn).toBe('function')
    }
  })

  it('maps each function onto exactly one registered channel', () => {
    const invoke = vi.fn(async () => ({ ok: true, data: null }))
    const api = createApi(invoke)
    const calls = [
      api.folders.create,
      api.folders.list,
      api.folders.get,
      api.folders.update,
      api.folders.delete,
      api.folders.stats,
      api.cards.create,
      api.cards.get,
      api.cards.list,
      api.cards.update,
      api.cards.delete,
      api.cards.search,
      api.cards.bulkMove,
      api.settings.get,
      api.settings.setActiveProvider,
      api.settings.setApiKey,
      api.settings.clearApiKey,
      api.settings.setModel,
      api.settings.testConnection,
      api.settings.setVerification,
      api.catalog.verify,
      api.catalog.verifySaved,
      api.catalog.cancel,
      api.catalog.previewImage,
      api.scan.identify,
      api.scan.cancel,
      api.scan.save,
      api.camera.ensureAccess,
      api.backup.exportCsv,
      api.backup.exportJson,
      api.backup.importJson,
      api.backup.importLegacy,
      api.updates.getStatus,
      api.updates.check,
      api.updates.install
    ]
    for (const fn of calls) (fn as (payload?: unknown) => unknown)({})

    const used = invoke.mock.calls.map((call) => (call as unknown as [string])[0])
    expect([...used].sort()).toEqual([...allChannels()].sort())
  })

  it('forwards the payload untouched', async () => {
    const invoke = vi.fn(async () => ({ ok: true, data: null }))
    await createApi(invoke).cards.update({ id: 3, patch: { name: 'X' } })
    expect(invoke).toHaveBeenCalledWith('cards:update', { id: 3, patch: { name: 'X' } })
  })
})
