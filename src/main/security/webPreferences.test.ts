import { describe, expect, it } from 'vitest'
import { isNavigationAllowed } from './navigation'
import { secureWebPreferences } from './webPreferences'

describe('secureWebPreferences', () => {
  it('enables isolation and sandbox and disables node integration for packaged and unpackaged windows', () => {
    // Packaged builds create BrowserWindow with this same helper; flags must stay strict.
    expect(secureWebPreferences({ preloadPath: '/x/preload.js' })).toMatchObject({
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false
    })
  })
})

describe('isNavigationAllowed', () => {
  it('allows only the app origin', () => {
    expect(isNavigationAllowed('app://renderer/index.html', 'app://renderer')).toBe(true)
    expect(isNavigationAllowed('https://example.com', 'app://renderer')).toBe(false)
    expect(isNavigationAllowed('file:///etc/passwd', 'app://renderer')).toBe(false)
    expect(isNavigationAllowed('javascript:alert(1)', 'app://renderer')).toBe(false)
  })
})
