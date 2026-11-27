import { stat } from 'node:fs/promises'
import { join, normalize, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { net, protocol } from 'electron'
import { buildCsp } from '../../shared/csp'

export const APP_SCHEME = 'app'
export const APP_HOST = 'renderer'
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`

/** Must run before the app is ready. */
export function registerAppScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
    }
  ])
}

/**
 * Serves the built renderer from `app://renderer/` so the page has a real, checkable origin
 * (unlike `file://`) and attaches the strict CSP as a response header.
 */
export function serveRendererFiles(rendererDir: string): void {
  const root = resolve(rendererDir)
  const csp = buildCsp({ dev: false })

  protocol.handle(APP_SCHEME, async (request) => {
    const url = new URL(request.url)
    if (url.host !== APP_HOST) return new Response('Not found', { status: 404 })

    const pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)
    const target = resolve(join(root, normalize(pathname)))
    if (target !== root && !target.startsWith(root + sep)) {
      return new Response('Forbidden', { status: 403 })
    }
    const info = await stat(target).catch(() => null)
    if (!info?.isFile()) return new Response('Not found', { status: 404 })

    const upstream = await net.fetch(pathToFileURL(target).toString())
    const headers = new Headers(upstream.headers)
    headers.set('Content-Security-Policy', csp)
    headers.set('X-Content-Type-Options', 'nosniff')
    return new Response(upstream.body, { status: upstream.status, headers })
  })
}
