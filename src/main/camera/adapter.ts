import type { SystemPreferences } from 'electron'
import type { CameraPlatform } from '../../shared/schemas'
import type { CameraPlatformAdapter } from './access'

function currentPlatform(): CameraPlatform {
  if (process.platform === 'darwin' || process.platform === 'win32') return process.platform
  return 'linux'
}

export function createCameraAdapter(
  preferences: Pick<SystemPreferences, 'getMediaAccessStatus' | 'askForMediaAccess'>
): CameraPlatformAdapter {
  return {
    platform: currentPlatform(),
    getCameraStatus: () => preferences.getMediaAccessStatus('camera'),
    askForCameraAccess: () => preferences.askForMediaAccess('camera')
  }
}
