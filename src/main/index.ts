import { join } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, systemPreferences } from 'electron'
import { autoUpdater } from 'electron-updater'
import { createCameraAdapter } from './camera/adapter'
import { openDatabase } from './db/database'
import type { Db } from './db/database'
import { createImageStore } from './db/images'
import { registerIpcHandlers } from './ipc/register'
import { resolveCatalogConfig } from './services/catalog/config'
import { createCatalogService } from './services/catalog/service'
import { createIdentifyService } from './services/identify'
import { createNativeImagePreparer } from './services/image-prep-electron'
import { anthropicFactory } from './services/providers/anthropic'
import { openaiFactory } from './services/providers/openai'
import { APP_ORIGIN, registerAppScheme, serveRendererFiles } from './security/protocol'
import { isOriginAllowed } from './security/permissions'
import { createSafeStorageCipher } from './settings/cipher'
import { createSettingsStore } from './settings/store'
import { createUpdaterDialogs } from './updater/dialogs'
import { createAutoUpdateService } from './updater/service'
import { createMainWindow, installPermissionPolicy, lockDownWebContents } from './window'

const devServerUrl = process.env['ELECTRON_RENDERER_URL']
const appOrigin = devServerUrl ? new URL(devServerUrl).origin : APP_ORIGIN

const dataDirOverride = process.env['CARD_INVENTORY_DATA_DIR']
if (dataDirOverride) app.setPath('userData', dataDirOverride)

registerAppScheme()

let database: Db | null = null

function fatal(message: string, error: unknown): void {
  console.error(message, error)
  dialog.showErrorBox(
    'Card Inventory no pudo iniciar',
    `${message}\n\nCierra la aplicación e inténtalo de nuevo.`
  )
  app.exit(1)
}

function openWindow(): void {
  createMainWindow({ devServerUrl, appUrl: `${APP_ORIGIN}/index.html` })
}

const hasLock = app.requestSingleInstanceLock()
if (!hasLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [existing] = BrowserWindow.getAllWindows()
    if (existing) {
      if (existing.isMinimized()) existing.restore()
      existing.focus()
    }
  })

  app.on(
    'web-contents-created',
    lockDownWebContents(appOrigin, (url) => url.startsWith('devtools://'))
  )

  app.whenReady().then(() => {
    const userData = app.getPath('userData')

    try {
      database = openDatabase(join(userData, 'card-inventory.db'))
    } catch (error) {
      fatal('No se pudo abrir o actualizar la base de datos local.', error)
      return
    }

    const settings = createSettingsStore({
      filePath: join(userData, 'settings.json'),
      cipher: createSafeStorageCipher()
    })

    const updates = createAutoUpdateService({
      isPackaged: app.isPackaged,
      currentVersion: app.getVersion(),
      autoUpdater,
      dialog: createUpdaterDialogs()
    })

    registerIpcHandlers(
      ipcMain,
      {
        db: database,
        images: createImageStore(join(userData, 'images')),
        settings,
        camera: createCameraAdapter(systemPreferences),
        identify: createIdentifyService({
          settings,
          preparer: createNativeImagePreparer(),
          factories: { anthropic: anthropicFactory, openai: openaiFactory },
          providerOptions: { isPackaged: app.isPackaged, env: process.env }
        }),
        catalog: createCatalogService({
          db: database,
          settings,
          config: resolveCatalogConfig({
            isPackaged: app.isPackaged,
            env: process.env,
            version: app.getVersion()
          }),
          fetch: (url, init) => fetch(url, init)
        }),
        updates
      },
      {
        isTrustedSender: (event) => isOriginAllowed(event.senderFrame?.url, appOrigin)
      }
    )

    installPermissionPolicy(appOrigin)
    if (!devServerUrl) serveRendererFiles(join(__dirname, '../renderer'))
    openWindow()
    updates.start()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) openWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('before-quit', () => {
    database?.close()
    database = null
  })
}
