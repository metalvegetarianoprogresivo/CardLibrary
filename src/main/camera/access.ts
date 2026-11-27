import type { CameraAccessResult, CameraPlatform } from '../../shared/schemas'

export type MediaAccessStatus = 'not-determined' | 'granted' | 'denied' | 'restricted' | 'unknown'

/** Thin seam over Electron's systemPreferences so the logic can be unit tested. */
export interface CameraPlatformAdapter {
  platform: CameraPlatform
  getCameraStatus(): MediaAccessStatus
  askForCameraAccess(): Promise<boolean>
}

/**
 * macOS needs an explicit OS-level prompt before the camera can open. Other platforms have no
 * prompt to trigger from the app, so the renderer discovers blocks when it opens the stream.
 */
export async function ensureCameraAccess(
  adapter: CameraPlatformAdapter
): Promise<CameraAccessResult> {
  const { platform } = adapter
  if (platform !== 'darwin') return { status: 'granted', platform }

  const status = adapter.getCameraStatus()
  switch (status) {
    case 'granted':
      return { status: 'granted', platform }
    case 'denied':
    case 'restricted':
      return { status, platform }
    case 'not-determined':
    case 'unknown': {
      const granted = await adapter.askForCameraAccess()
      return { status: granted ? 'granted' : 'denied', platform }
    }
  }
}
