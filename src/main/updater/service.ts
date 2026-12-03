import type { AppUpdater, UpdateInfo } from 'electron-updater'
import type { UpdateState, UpdateStatus } from '../../shared/updates'

export interface UpdaterDialog {
  showUpdateAvailable(version: string): Promise<'download' | 'later'>
  showUpdateDownloaded(version: string): Promise<'install' | 'later'>
}

export interface UpdaterClock {
  setTimeout(callback: () => void, ms: number): unknown
}

export interface CreateAutoUpdateServiceOptions {
  isPackaged: boolean
  currentVersion: string
  autoUpdater: AppUpdater
  dialog?: UpdaterDialog
  clock?: UpdaterClock
  /** Delay before the first packaged background check. */
  startupDelayMs?: number
  /** Disable Windows Authenticode verification while builds are unsigned. */
  allowUnsignedWindowsUpdates?: boolean
}

export interface AutoUpdateService {
  getStatus(): UpdateStatus
  start(): void
  check(): Promise<UpdateStatus>
  install(): UpdateStatus
  dispose(): void
}

type InternalState = Exclude<UpdateState, 'disabled'>

function isNsisUpdater(updater: AppUpdater): updater is AppUpdater & {
  verifyUpdateCodeSignature: (publisherName: string[], path: string) => Promise<string | null>
} {
  return (
    typeof (updater as { verifyUpdateCodeSignature?: unknown }).verifyUpdateCodeSignature ===
    'function'
  )
}

/**
 * Main-process auto-update orchestration. Network work stays here; the renderer only reads status
 * through IPC. Unpackaged runs never touch the production feed.
 */
export function createAutoUpdateService(
  options: CreateAutoUpdateServiceOptions
): AutoUpdateService {
  const {
    isPackaged,
    currentVersion,
    autoUpdater,
    dialog,
    clock = { setTimeout },
    startupDelayMs = 5_000,
    allowUnsignedWindowsUpdates = true
  } = options

  let state: UpdateState = isPackaged ? 'idle' : 'disabled'
  let availableVersion: string | null = null
  let error: string | null = null
  let checkInFlight: Promise<UpdateStatus> | null = null
  let disposed = false
  let promptInFlight = false

  if (isPackaged && allowUnsignedWindowsUpdates && isNsisUpdater(autoUpdater)) {
    // Returning null means "signature OK" for electron-updater's Windows verifier.
    autoUpdater.verifyUpdateCodeSignature = async () => null
  }

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true

  const status = (): UpdateStatus => ({
    state,
    currentVersion,
    availableVersion,
    error,
    packaged: isPackaged
  })

  const setState = (
    next: InternalState,
    extras: { version?: string | null; error?: string | null } = {}
  ) => {
    state = next
    if ('version' in extras) availableVersion = extras.version ?? null
    if ('error' in extras) error = extras.error ?? null
  }

  const onChecking = () => {
    if (!isPackaged || disposed) return
    setState('checking', { error: null })
  }

  const onAvailable = (info: UpdateInfo) => {
    if (!isPackaged || disposed) return
    setState('available', { version: info.version, error: null })
  }

  const onNotAvailable = () => {
    if (!isPackaged || disposed) return
    setState('up-to-date', { version: null, error: null })
  }

  const onProgress = () => {
    if (!isPackaged || disposed) return
    if (state === 'available' || state === 'checking') setState('downloading')
  }

  const onDownloaded = (info: UpdateInfo) => {
    if (!isPackaged || disposed) return
    setState('downloaded', { version: info.version, error: null })
    if (!dialog || promptInFlight) return
    promptInFlight = true
    void dialog
      .showUpdateDownloaded(info.version)
      .then((choice) => {
        if (choice === 'install' && !disposed) autoUpdater.quitAndInstall()
      })
      .finally(() => {
        promptInFlight = false
      })
  }

  const onError = (err: Error) => {
    if (!isPackaged || disposed) return
    setState('error', { error: humanizeUpdateError(err) })
  }

  autoUpdater.on('checking-for-update', onChecking)
  autoUpdater.on('update-available', onAvailable)
  autoUpdater.on('update-not-available', onNotAvailable)
  autoUpdater.on('download-progress', onProgress)
  autoUpdater.on('update-downloaded', onDownloaded)
  autoUpdater.on('error', onError)

  async function runCheck(showAvailablePrompt: boolean): Promise<UpdateStatus> {
    if (!isPackaged) return status()
    if (checkInFlight) return checkInFlight

    checkInFlight = (async () => {
      try {
        setState('checking', { error: null })
        const result = await autoUpdater.checkForUpdates()
        if (!result) {
          setState('up-to-date', { version: null, error: null })
          return status()
        }
        const version = result.updateInfo.version
        // When autoDownload is on, available → downloading/downloaded is driven by events.
        if (state === 'checking') {
          setState('available', { version, error: null })
        } else if (availableVersion === null) {
          availableVersion = version
        }
        if (showAvailablePrompt && dialog && !promptInFlight) {
          promptInFlight = true
          try {
            await dialog.showUpdateAvailable(version)
          } finally {
            promptInFlight = false
          }
        }
        return status()
      } catch (err) {
        setState('error', { error: humanizeUpdateError(err) })
        return status()
      } finally {
        checkInFlight = null
      }
    })()

    return checkInFlight
  }

  return {
    getStatus: status,
    start() {
      if (!isPackaged || disposed) return
      clock.setTimeout(() => {
        if (!disposed) void runCheck(true)
      }, startupDelayMs)
    },
    check() {
      return runCheck(false)
    },
    install() {
      if (!isPackaged) return status()
      if (state !== 'downloaded') {
        setState('error', {
          error: 'Todavía no hay una actualización descargada para instalar.'
        })
        return status()
      }
      autoUpdater.quitAndInstall()
      return status()
    },
    dispose() {
      disposed = true
      autoUpdater.off('checking-for-update', onChecking)
      autoUpdater.off('update-available', onAvailable)
      autoUpdater.off('update-not-available', onNotAvailable)
      autoUpdater.off('download-progress', onProgress)
      autoUpdater.off('update-downloaded', onDownloaded)
      autoUpdater.off('error', onError)
    }
  }
}

export function humanizeUpdateError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|net::/i.test(message)) {
    return 'No se pudo conectar con el servidor de actualizaciones. Comprueba tu conexión e inténtalo de nuevo.'
  }
  if (/404|Not Found/i.test(message)) {
    return 'No hay una publicación de actualizaciones disponible todavía.'
  }
  if (/rate limit/i.test(message)) {
    return 'El servidor de actualizaciones ha limitado las consultas. Inténtalo más tarde.'
  }
  return 'No se pudo comprobar o descargar la actualización. Inténtalo de nuevo más tarde.'
}
