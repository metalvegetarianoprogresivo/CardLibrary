import { isOriginAllowed } from './permissions'

export function isNavigationAllowed(url: string, appOrigin: string): boolean {
  return isOriginAllowed(url, appOrigin)
}
