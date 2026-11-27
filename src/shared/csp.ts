const base = {
  'default-src': ["'none'"],
  'img-src': ["'self'", 'blob:', 'data:'],
  'font-src': ["'self'"],
  'media-src': ["'self'", 'blob:'],
  'object-src': ["'none'"],
  'frame-src': ["'none'"],
  'base-uri': ["'none'"],
  'form-action': ["'none'"]
} satisfies Record<string, string[]>

/**
 * Production policy is fully strict. The dev server needs inline styles/scripts for HMR and a
 * websocket back to itself; nothing remote is ever allowed in either mode.
 */
export function buildCsp(options: { dev: boolean }): string {
  const directives: Record<string, string[]> = {
    ...base,
    'script-src': options.dev ? ["'self'", "'unsafe-inline'"] : ["'self'"],
    'style-src': options.dev ? ["'self'", "'unsafe-inline'"] : ["'self'"],
    'connect-src': options.dev ? ["'self'", 'ws://localhost:*', 'ws://127.0.0.1:*'] : ["'self'"]
  }
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(' ')}`)
    .join('; ')
}
