import { describe, expect, it } from 'vitest'
import { buildCsp } from './csp'

describe('buildCsp', () => {
  it('production policy forbids remote scripts, eval, and external connect-src', () => {
    const csp = buildCsp({ dev: false })
    expect(csp).toContain("script-src 'self'")
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-eval'/)
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/)
    expect(csp).toContain("connect-src 'self'")
    expect(csp).not.toMatch(/connect-src[^;]*https?:/)
    expect(csp).toContain("default-src 'none'")
    expect(csp).toContain("object-src 'none'")
  })

  it('dev policy still blocks remote origins while allowing local HMR', () => {
    const csp = buildCsp({ dev: true })
    expect(csp).toContain("script-src 'self' 'unsafe-inline'")
    expect(csp).toContain('ws://localhost:*')
    expect(csp).not.toMatch(/connect-src[^;]*https?:\/\//)
  })
})
