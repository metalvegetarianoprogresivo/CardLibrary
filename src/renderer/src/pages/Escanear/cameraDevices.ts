export interface CameraDevice {
  deviceId: string
  label: string
}

export interface RememberedCamera {
  deviceId: string
  label: string
}

export interface DeviceInfoLike {
  kind: string
  deviceId: string
  label: string
}

export function toCameraDevices(devices: readonly DeviceInfoLike[]): CameraDevice[] {
  return devices
    .filter((device) => device.kind === 'videoinput')
    .map((device, index) => ({
      deviceId: device.deviceId,
      label: device.label.trim() !== '' ? device.label : `Cámara ${index + 1}`
    }))
}

/** Finds the remembered camera: first by id, then by label. Returns null when it is gone. */
export function findRememberedCamera(
  devices: readonly CameraDevice[],
  remembered: RememberedCamera | null
): CameraDevice | null {
  if (!remembered) return null
  return (
    devices.find((device) => device.deviceId === remembered.deviceId) ??
    (remembered.label !== ''
      ? devices.find((device) => device.label === remembered.label)
      : undefined) ??
    null
  )
}

const STORAGE_KEY = 'card-inventory:last-camera'

export function loadRememberedCamera(storage: Pick<Storage, 'getItem'>): RememberedCamera | null {
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return null
    const value: unknown = JSON.parse(raw)
    if (
      typeof value === 'object' &&
      value !== null &&
      'deviceId' in value &&
      'label' in value &&
      typeof value.deviceId === 'string' &&
      typeof value.label === 'string'
    ) {
      return { deviceId: value.deviceId, label: value.label }
    }
  } catch {
    // Corrupt storage is treated as "nothing remembered".
  }
  return null
}

export function saveRememberedCamera(
  storage: Pick<Storage, 'setItem'>,
  camera: RememberedCamera
): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(camera))
  } catch {
    // Persisting the choice is best effort.
  }
}
