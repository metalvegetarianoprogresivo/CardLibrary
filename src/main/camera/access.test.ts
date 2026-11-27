import { describe, expect, it, vi } from 'vitest'
import { ensureCameraAccess } from './access'
import type { CameraPlatformAdapter, MediaAccessStatus } from './access'

function adapter(
  platform: CameraPlatformAdapter['platform'],
  status: MediaAccessStatus,
  askResult = true
) {
  const ask = vi.fn(async () => askResult)
  const value: CameraPlatformAdapter = {
    platform,
    getCameraStatus: () => status,
    askForCameraAccess: ask
  }
  return { value, ask }
}

describe('ensureCameraAccess', () => {
  it('asks the OS when access is not determined on macOS and reports granted', async () => {
    const { value, ask } = adapter('darwin', 'not-determined', true)
    expect(await ensureCameraAccess(value)).toEqual({ status: 'granted', platform: 'darwin' })
    expect(ask).toHaveBeenCalledOnce()
  })

  it('reports denied when the user refuses the macOS prompt', async () => {
    const { value } = adapter('darwin', 'not-determined', false)
    expect(await ensureCameraAccess(value)).toEqual({ status: 'denied', platform: 'darwin' })
  })

  it('does not prompt again when already granted', async () => {
    const { value, ask } = adapter('darwin', 'granted')
    expect(await ensureCameraAccess(value)).toEqual({ status: 'granted', platform: 'darwin' })
    expect(ask).not.toHaveBeenCalled()
  })

  it.each(['denied', 'restricted'] as const)('reports %s without prompting', async (status) => {
    const { value, ask } = adapter('darwin', status)
    expect(await ensureCameraAccess(value)).toEqual({ status, platform: 'darwin' })
    expect(ask).not.toHaveBeenCalled()
  })

  it.each(['win32', 'linux'] as const)('reports granted on %s without asking', async (platform) => {
    const { value, ask } = adapter(platform, 'denied')
    expect(await ensureCameraAccess(value)).toEqual({ status: 'granted', platform })
    expect(ask).not.toHaveBeenCalled()
  })
})
