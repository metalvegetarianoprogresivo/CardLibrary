export interface WebPreferencesOptions {
  preloadPath: string
}

/** Single place that defines the renderer isolation settings required by the app-shell spec. */
export function secureWebPreferences({ preloadPath }: WebPreferencesOptions) {
  return {
    preload: preloadPath,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
    allowRunningInsecureContent: false,
    webviewTag: false,
    spellcheck: false
  } as const
}
