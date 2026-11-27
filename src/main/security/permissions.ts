/**
 * Permission policy: deny everything except video capture requested by the app's own origin.
 * Kept free of Electron imports so it can be unit tested.
 */
export interface PermissionRequestDetails {
  requestingUrl?: string
  mediaTypes?: readonly string[]
}

export interface PermissionCheckDetails {
  requestingUrl?: string
  mediaType?: string
}

function originOf(url: string | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.origin === 'null' ? `${parsed.protocol}//${parsed.host}` : parsed.origin
  } catch {
    return null
  }
}

export function isOriginAllowed(candidate: string | undefined, appOrigin: string): boolean {
  const origin = originOf(candidate)
  return origin !== null && origin === appOrigin
}

export function isPermissionRequestAllowed(
  permission: string,
  details: PermissionRequestDetails,
  appOrigin: string
): boolean {
  if (permission !== 'media') return false
  if (!isOriginAllowed(details.requestingUrl, appOrigin)) return false
  const types = details.mediaTypes ?? []
  return types.length > 0 && types.every((type) => type === 'video')
}

/**
 * Checks are used by the renderer to decide whether device labels may be shown. Audio is never
 * allowed; `unknown` is what enumerateDevices reports and cannot open any stream by itself.
 */
export function isPermissionCheckAllowed(
  permission: string,
  requestingOrigin: string,
  details: PermissionCheckDetails,
  appOrigin: string
): boolean {
  if (permission !== 'media') return false
  const origin = originOf(requestingOrigin) ?? originOf(details.requestingUrl)
  if (origin !== appOrigin) return false
  return details.mediaType === 'video' || details.mediaType === 'unknown'
}
