import { join } from 'node:path'
import { BrowserWindow, session } from 'electron'
import { isNavigationAllowed } from './security/navigation'
import { isPermissionCheckAllowed, isPermissionRequestAllowed } from './security/permissions'
import { secureWebPreferences } from './security/webPreferences'

export function installPermissionPolicy(appOrigin: string): void {
  const ses = session.defaultSession
  ses.setPermissionRequestHandler((_contents, permission, callback, details) => {
    callback(
      isPermissionRequestAllowed(
        permission,
        {
          requestingUrl: details.requestingUrl,
          mediaTypes: 'mediaTypes' in details ? details.mediaTypes : undefined
        },
        appOrigin
      )
    )
  })
  ses.setPermissionCheckHandler((_contents, permission, requestingOrigin, details) =>
    isPermissionCheckAllowed(
      permission,
      requestingOrigin,
      {
        requestingUrl: details.requestingUrl,
        mediaType: 'mediaType' in details ? details.mediaType : undefined
      },
      appOrigin
    )
  )
}

/** Applies to every web contents the app ever creates, not only the main window. */
export function lockDownWebContents(appOrigin: string, isDevToolsUrl: (url: string) => boolean) {
  return (_event: unknown, contents: Electron.WebContents) => {
    const guard = (event: Electron.Event, url: string) => {
      if (isDevToolsUrl(url)) return
      if (!isNavigationAllowed(url, appOrigin)) event.preventDefault()
    }
    contents.on('will-navigate', (event, url) => guard(event, url))
    contents.on('will-redirect', (event, url) => guard(event, url))
    contents.on('will-attach-webview', (event) => event.preventDefault())
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  }
}

export interface MainWindowOptions {
  devServerUrl: string | undefined
  appUrl: string
}

export function createMainWindow({ devServerUrl, appUrl }: MainWindowOptions): BrowserWindow {
  const window = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'Card Inventory',
    webPreferences: secureWebPreferences({ preloadPath: join(__dirname, '../preload/index.js') })
  })

  window.once('ready-to-show', () => window.show())
  void window.loadURL(devServerUrl ?? appUrl)
  return window
}
