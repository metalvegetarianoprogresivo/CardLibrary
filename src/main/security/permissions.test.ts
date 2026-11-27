import { describe, expect, it } from 'vitest'
import { isPermissionCheckAllowed, isPermissionRequestAllowed } from './permissions'

const APP = 'app://renderer'
const DEV = 'http://localhost:5173'

describe('isPermissionRequestAllowed', () => {
  it('grants video from the app origin (production and dev)', () => {
    expect(
      isPermissionRequestAllowed(
        'media',
        { requestingUrl: 'app://renderer/index.html', mediaTypes: ['video'] },
        APP
      )
    ).toBe(true)
    expect(
      isPermissionRequestAllowed(
        'media',
        { requestingUrl: 'http://localhost:5173/', mediaTypes: ['video'] },
        DEV
      )
    ).toBe(true)
  })

  it('denies media from any other origin', () => {
    for (const requestingUrl of [
      'https://evil.example/',
      'http://localhost:5173/',
      'app://other/index.html',
      'file:///etc/passwd',
      'not a url',
      undefined
    ]) {
      expect(
        isPermissionRequestAllowed('media', { requestingUrl, mediaTypes: ['video'] }, APP)
      ).toBe(false)
    }
  })

  it('denies audio, mixed and unspecified media types', () => {
    const requestingUrl = 'app://renderer/index.html'
    expect(isPermissionRequestAllowed('media', { requestingUrl, mediaTypes: ['audio'] }, APP)).toBe(
      false
    )
    expect(
      isPermissionRequestAllowed('media', { requestingUrl, mediaTypes: ['video', 'audio'] }, APP)
    ).toBe(false)
    expect(isPermissionRequestAllowed('media', { requestingUrl, mediaTypes: [] }, APP)).toBe(false)
    expect(isPermissionRequestAllowed('media', { requestingUrl }, APP)).toBe(false)
  })

  it.each([
    'notifications',
    'geolocation',
    'clipboard-read',
    'display-capture',
    'midi',
    'fullscreen',
    'openExternal'
  ])('denies the unrelated permission %s', (permission) => {
    expect(
      isPermissionRequestAllowed(
        permission,
        { requestingUrl: 'app://renderer/index.html', mediaTypes: ['video'] },
        APP
      )
    ).toBe(false)
  })
})

describe('isPermissionCheckAllowed', () => {
  it('allows video checks from the app origin', () => {
    expect(isPermissionCheckAllowed('media', 'app://renderer', { mediaType: 'video' }, APP)).toBe(
      true
    )
    expect(
      isPermissionCheckAllowed('media', 'app://renderer/', { mediaType: 'unknown' }, APP)
    ).toBe(true)
  })

  it('denies audio, other origins and other permissions', () => {
    expect(isPermissionCheckAllowed('media', 'app://renderer', { mediaType: 'audio' }, APP)).toBe(
      false
    )
    expect(
      isPermissionCheckAllowed('media', 'https://evil.example', { mediaType: 'video' }, APP)
    ).toBe(false)
    expect(isPermissionCheckAllowed('geolocation', 'app://renderer', {}, APP)).toBe(false)
  })
})
