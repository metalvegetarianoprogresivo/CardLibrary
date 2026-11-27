import { describe, expect, it } from 'vitest'
import { findRememberedCamera, loadRememberedCamera, saveRememberedCamera } from './cameraDevices'
import { classifyCameraError, describeCameraIssue } from './cameraIssues'

const domError = (name: string) => new DOMException('simulated', name)

describe('classifyCameraError', () => {
  it.each([
    ['NotAllowedError', 'blocked'],
    ['SecurityError', 'blocked'],
    ['NotFoundError', 'no-camera'],
    ['NotReadableError', 'busy'],
    ['AbortError', 'busy'],
    ['SomethingElse', 'unknown']
  ])('maps %s to %s', (name, kind) => {
    expect(classifyCameraError(domError(name)).kind).toBe(kind)
  })

  it('handles non-error values', () => {
    expect(classifyCameraError(undefined).kind).toBe('unknown')
    expect(classifyCameraError('boom').kind).toBe('unknown')
  })
})

describe('describeCameraIssue (Spanish copy per operating system)', () => {
  it('explains the macOS settings path when access is denied', () => {
    const message = describeCameraIssue({ kind: 'os-denied' }, 'darwin')
    expect(message.steps?.join(' ')).toContain('Configuración del Sistema')
    expect(message.steps?.join(' ')).toContain('Privacidad y seguridad > Cámara')
  })

  it('points to Configuración > Privacidad > Cámara on Windows', () => {
    const message = describeCameraIssue({ kind: 'blocked' }, 'win32')
    expect(message.steps?.join(' ')).toContain('Configuración > Privacidad > Cámara')
  })

  it('mentions device permissions on Linux', () => {
    const message = describeCameraIssue({ kind: 'blocked' }, 'linux')
    expect(`${message.body} ${message.steps?.join(' ')}`).toContain('video')
  })

  it('has Spanish copy for no camera and unplugged camera', () => {
    expect(describeCameraIssue({ kind: 'no-camera' }, 'linux').title).toMatch(
      /no se encontró ninguna cámara/i
    )
    expect(describeCameraIssue({ kind: 'unplugged' }, 'win32').title).toMatch(/desconect/i)
  })
})

describe('remembered camera', () => {
  const devices = [
    { deviceId: 'a', label: 'FaceTime HD' },
    { deviceId: 'b', label: 'Document Cam' }
  ]

  it('restores by id, then by label, and returns null when absent', () => {
    expect(findRememberedCamera(devices, { deviceId: 'b', label: 'x' })?.deviceId).toBe('b')
    expect(
      findRememberedCamera(devices, { deviceId: 'zzz', label: 'Document Cam' })?.deviceId
    ).toBe('b')
    expect(findRememberedCamera(devices, { deviceId: 'zzz', label: 'Gone' })).toBeNull()
    expect(findRememberedCamera(devices, null)).toBeNull()
  })

  it('round-trips through storage and ignores corrupt data', () => {
    const data = new Map<string, string>()
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value)
    }
    expect(loadRememberedCamera(storage)).toBeNull()
    saveRememberedCamera(storage, { deviceId: 'a', label: 'FaceTime HD' })
    expect(loadRememberedCamera(storage)).toEqual({ deviceId: 'a', label: 'FaceTime HD' })

    for (const key of data.keys()) data.set(key, '{not json')
    expect(loadRememberedCamera(storage)).toBeNull()
  })
})
