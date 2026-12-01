export const OFFICIAL_CATALOG_URLS = {
  scryfall: 'https://api.scryfall.com',
  tcgdex: 'https://api.tcgdex.net/v2'
} as const

export interface CatalogConfig {
  scryfallBaseUrl: string
  tcgdexBaseUrl: string
  /** Origin the image preview may also load from; only set by a development override. */
  imageDevOrigin: string | null
  userAgent: string
}

export interface CatalogConfigOptions {
  isPackaged: boolean
  env: Record<string, string | undefined>
  version: string
}

/**
 * Base-URL overrides are honored only outside a packaged build, and only when they are http(s)
 * URLs. Any other value falls back to the official address.
 */
export function resolveCatalogConfig(options: CatalogConfigOptions): CatalogConfig {
  const scryfallOverride = options.isPackaged
    ? undefined
    : overrideFor(options.env['SCRYFALL_BASE_URL'])
  const tcgdexOverride = options.isPackaged
    ? undefined
    : overrideFor(options.env['TCGDEX_BASE_URL'])
  const overrideOrigins = [scryfallOverride, tcgdexOverride]
    .filter((value): value is string => value !== undefined)
    .map((value) => new URL(value).origin)

  return {
    scryfallBaseUrl: scryfallOverride ?? OFFICIAL_CATALOG_URLS.scryfall,
    tcgdexBaseUrl: tcgdexOverride ?? OFFICIAL_CATALOG_URLS.tcgdex,
    imageDevOrigin: overrideOrigins[0] ?? null,
    userAgent: `CardInventory/${options.version} (+personal inventory app)`
  }
}

function overrideFor(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  if (!trimmed) return undefined
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
    return trimmed.replace(/\/$/, '')
  } catch {
    return undefined
  }
}
