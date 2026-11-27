import { describe, expect, it } from 'vitest'
import { isNavigationAllowed } from './navigation'
import { secureWebPreferences } from './webPreferences'

describe('secureWebPreferences', () => {
  it('enables isolation and sandbox and disables node integration', () => {
    expect(secureWebPreferences({ preloadPath: '/x/preload.js' })).toMatchObject({
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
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
