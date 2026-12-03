import { describe, expect, it, vi } from 'vitest'
import type { AppUpdater, UpdateInfo } from 'electron-updater'
import { createAutoUpdateService, humanizeUpdateError } from './service'

type Handler = (...args: unknown[]) => void

function createFakeUpdater() {
  const handlers = new Map<string, Set<Handler>>()
  const autoUpdater = {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    verifyUpdateCodeSignature: vi.fn(async () => 'signed'),
    checkForUpdates: vi.fn(),
    quitAndInstall: vi.fn(),
    on(event: string, handler: Handler) {
      const set = handlers.get(event) ?? new Set()
      set.add(handler)
      handlers.set(event, set)
      return autoUpdater
    },
    off(event: string, handler: Handler) {
      handlers.get(event)?.delete(handler)
      return autoUpdater
    },
    emit(event: string, ...args: unknown[]) {
      for (const handler of handlers.get(event) ?? []) handler(...args)
    }
  }
  return autoUpdater as typeof autoUpdater & AppUpdater
}

describe('createAutoUpdateService', () => {
  it('disables network checks when unpackaged', async () => {
    const autoUpdater = createFakeUpdater()
    const service = createAutoUpdateService({
      isPackaged: false,
      currentVersion: '0.1.0',
      autoUpdater
    })
    service.start()
    expect(service.getStatus().state).toBe('disabled')
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled()
    await expect(service.check()).resolves.toMatchObject({ state: 'disabled', packaged: false })
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled()
  })

  it('checks after startup delay when packaged and installs when downloaded', async () => {
    const autoUpdater = createFakeUpdater()
    const timers: Array<() => void> = []
    const dialog = {
      showUpdateAvailable: vi.fn(async () => 'download' as const),
      showUpdateDownloaded: vi.fn(async () => 'install' as const)
    }
    autoUpdater.checkForUpdates.mockResolvedValue({
      updateInfo: { version: '0.2.0' } as UpdateInfo,
      cancellationToken: {} as never,
      downloadPromise: Promise.resolve([])
    })

    const service = createAutoUpdateService({
      isPackaged: true,
      currentVersion: '0.1.0',
      autoUpdater,
      dialog,
      startupDelayMs: 10,
      clock: {
        setTimeout(callback) {
          timers.push(callback)
          return 0
        }
      }
    })

    const verify = autoUpdater.verifyUpdateCodeSignature as (
      publisherName: string[],
      path: string
    ) => Promise<string | null>
    expect(verify).toBeTypeOf('function')
    await expect(verify([], 'x.exe')).resolves.toBeNull()

    service.start()
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled()
    timers[0]!()
    await vi.waitFor(() => expect(autoUpdater.checkForUpdates).toHaveBeenCalled())
    await vi.waitFor(() => expect(dialog.showUpdateAvailable).toHaveBeenCalledWith('0.2.0'))

    autoUpdater.emit('update-downloaded', { version: '0.2.0' })
    await vi.waitFor(() => expect(dialog.showUpdateDownloaded).toHaveBeenCalledWith('0.2.0'))
    await vi.waitFor(() => expect(autoUpdater.quitAndInstall).toHaveBeenCalled())
    expect(service.getStatus().state).toBe('downloaded')
  })

  it('manual check reports up-to-date when the feed has nothing newer', async () => {
    const autoUpdater = createFakeUpdater()
    autoUpdater.checkForUpdates.mockResolvedValue(null)
    const service = createAutoUpdateService({
      isPackaged: true,
      currentVersion: '0.1.0',
      autoUpdater
    })
    await expect(service.check()).resolves.toMatchObject({
      state: 'up-to-date',
      availableVersion: null
    })
  })

  it('install without a downloaded update surfaces a Spanish error', () => {
    const autoUpdater = createFakeUpdater()
    const service = createAutoUpdateService({
      isPackaged: true,
      currentVersion: '0.1.0',
      autoUpdater
    })
    expect(service.install().error).toMatch(/descargada/i)
  })
})

describe('humanizeUpdateError', () => {
  it('maps network and missing-feed errors to Spanish copy', () => {
    expect(humanizeUpdateError(new Error('getaddrinfo ENOTFOUND'))).toMatch(/conectar/i)
    expect(humanizeUpdateError(new Error('404 Not Found'))).toMatch(/publicación/i)
    expect(humanizeUpdateError(new Error('API rate limit exceeded'))).toMatch(/limitado/i)
  })
})
