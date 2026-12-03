import { readFileSync } from 'node:fs'
import { getConfig } from 'app-builder-lib/out/util/config/config'
import { describe, expect, it } from 'vitest'

const config = await getConfig(process.cwd(), null, null)
const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as {
  scripts: Record<string, string>
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}

describe('electron-builder configuration', () => {
  it('builds a mac dmg and zip for arm64 and x64 with hardened runtime and camera declarations', () => {
    const mac = config.mac!
    expect(mac.hardenedRuntime).toBe(true)
    expect(mac.entitlements).toBe('build/entitlements.mac.plist')
    expect(mac.entitlementsInherit).toBe('build/entitlements.mac.plist')
    expect(mac.extendInfo).toMatchObject({
      NSCameraUsageDescription: expect.stringContaining('cámara')
    })
    const targets = mac.target as { target: string; arch: string[] }[]
    const dmg = targets.find((entry) => entry.target === 'dmg')
    const zip = targets.find((entry) => entry.target === 'zip')
    expect(dmg).toBeDefined()
    expect(zip).toBeDefined()
    expect([...dmg!.arch].sort()).toEqual(['arm64', 'x64'])
    expect([...zip!.arch].sort()).toEqual(['arm64', 'x64'])
  })

  it('declares the camera entitlement in the plist', () => {
    const plist = readFileSync('build/entitlements.mac.plist', 'utf8')
    expect(plist).toMatch(/<key>com\.apple\.security\.device\.camera<\/key>\s*<true\/>/)
  })

  it('targets nsis on Windows and AppImage on Linux with x64', () => {
    const win = (config.win!.target as { target: string; arch?: string[] }[])[0]!
    const linux = (config.linux!.target as { target: string; arch?: string[] }[])[0]!
    expect(win.target).toBe('nsis')
    expect([...(win.arch ?? [])]).toEqual(['x64'])
    expect(linux.target).toBe('AppImage')
    expect([...(linux.arch ?? [])]).toEqual(['x64'])
  })

  it('writes artifacts to release/ and does not rebuild native modules at package time', () => {
    expect(config.directories?.output).toBe('release')
    expect(config.npmRebuild).toBe(false)
  })

  it('unpacks better-sqlite3 from the asar archive', () => {
    expect(config.asarUnpack).toContain('**/node_modules/better-sqlite3/**')
  })

  it('packages only the build output, never the seed script or sources', () => {
    const entries = (config.files as { filter: string[] }[]).flatMap((entry) => entry.filter)
    expect(entries).toContain('out/**')
    for (const entry of entries) {
      expect(entry).not.toMatch(/scripts|seed|src\/|openspec/)
    }
  })

  it('publishes to public GitHub Releases with unsigned update manifests', () => {
    const publish = config.publish as
      | { provider?: string; owner?: string; repo?: string }
      | Array<{ provider?: string; owner?: string; repo?: string }>
      | undefined
    const providers = Array.isArray(publish) ? publish : publish ? [publish] : []
    expect(providers[0]).toMatchObject({
      provider: 'github',
      owner: 'metalvegetarianoprogresivo',
      repo: 'CardLibrary'
    })
    expect((config as { updateManifest?: unknown }).updateManifest).toBe(false)
    expect((config as { afterSign?: unknown }).afterSign).toBeUndefined()
  })
})

describe('unsigned dist scripts', () => {
  it('exposes matching-host dist scripts and includes electron-updater', () => {
    expect(packageJson.scripts['dist:mac']).toContain('electron-builder --mac')
    expect(packageJson.scripts['dist:win']).toContain('electron-builder --win')
    expect(packageJson.scripts['dist:linux']).toContain('electron-builder --linux')
    expect(packageJson.scripts['dist:mac']).not.toContain('--publish')
    expect(packageJson.scripts['dist:win']).not.toContain('--publish')
    expect(packageJson.scripts['dist:linux']).not.toContain('--publish')
    const deps = {
      ...packageJson.dependencies,
      ...packageJson.devDependencies
    }
    expect(deps['electron-updater']).toBeDefined()
  })
})
