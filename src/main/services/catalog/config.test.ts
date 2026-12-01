import { describe, expect, it } from 'vitest'
import { OFFICIAL_CATALOG_URLS, resolveCatalogConfig } from './config'

const base = { isPackaged: false, env: {}, version: '1.2.3' }

describe('resolveCatalogConfig', () => {
  it('uses the official addresses without overrides', () => {
    expect(resolveCatalogConfig(base)).toEqual({
      scryfallBaseUrl: OFFICIAL_CATALOG_URLS.scryfall,
      tcgdexBaseUrl: OFFICIAL_CATALOG_URLS.tcgdex,
      imageDevOrigin: null,
      userAgent: 'CardInventory/1.2.3 (+personal inventory app)'
    })
  })

  it('honors development overrides and trims a trailing slash', () => {
    const config = resolveCatalogConfig({
      ...base,
      env: {
        SCRYFALL_BASE_URL: 'http://127.0.0.1:4010/scryfall/',
        TCGDEX_BASE_URL: 'http://127.0.0.1:4010/tcgdex'
      }
    })
    expect(config.scryfallBaseUrl).toBe('http://127.0.0.1:4010/scryfall')
    expect(config.tcgdexBaseUrl).toBe('http://127.0.0.1:4010/tcgdex')
    expect(config.imageDevOrigin).toBe('http://127.0.0.1:4010')
  })

  it('ignores every override in a packaged build', () => {
    const config = resolveCatalogConfig({
      ...base,
      isPackaged: true,
      env: {
        SCRYFALL_BASE_URL: 'http://127.0.0.1:4010/scryfall',
        TCGDEX_BASE_URL: 'http://127.0.0.1:4010/tcgdex'
      }
    })
    expect(config.scryfallBaseUrl).toBe(OFFICIAL_CATALOG_URLS.scryfall)
    expect(config.tcgdexBaseUrl).toBe(OFFICIAL_CATALOG_URLS.tcgdex)
    expect(config.imageDevOrigin).toBeNull()
  })

  it('falls back to the official address for a value that is not http or https', () => {
    const config = resolveCatalogConfig({
      ...base,
      env: { SCRYFALL_BASE_URL: 'file:///etc/passwd', TCGDEX_BASE_URL: 'javascript:alert(1)' }
    })
    expect(config.scryfallBaseUrl).toBe(OFFICIAL_CATALOG_URLS.scryfall)
    expect(config.tcgdexBaseUrl).toBe(OFFICIAL_CATALOG_URLS.tcgdex)
    expect(config.imageDevOrigin).toBeNull()
  })

  it('falls back to the official address for a blank or malformed value', () => {
    const config = resolveCatalogConfig({
      ...base,
      env: { SCRYFALL_BASE_URL: '   ', TCGDEX_BASE_URL: 'not a url' }
    })
    expect(config.scryfallBaseUrl).toBe(OFFICIAL_CATALOG_URLS.scryfall)
    expect(config.tcgdexBaseUrl).toBe(OFFICIAL_CATALOG_URLS.tcgdex)
  })
})
