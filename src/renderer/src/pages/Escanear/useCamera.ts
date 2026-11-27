import type { CameraPlatform } from '@shared/schemas'
import { useCallback, useEffect, useRef, useState } from 'react'
import { unwrap } from '../../api'
import {
  findRememberedCamera,
  loadRememberedCamera,
  saveRememberedCamera,
  toCameraDevices
} from './cameraDevices'
import type { CameraDevice } from './cameraDevices'
import { classifyCameraError } from './cameraIssues'
import type { CameraIssue } from './cameraIssues'

export type CameraState =
  { kind: 'checking' } | { kind: 'live' } | { kind: 'issue'; issue: CameraIssue }

export interface UseCamera {
  state: CameraState
  platform: CameraPlatform
  devices: CameraDevice[]
  selectedId: string
  stream: MediaStream | null
  select: (deviceId: string) => void
  retry: () => void
}

const VIDEO_CONSTRAINTS = { width: { ideal: 4096 }, height: { ideal: 2160 } }

export function useCamera(): UseCamera {
  const [state, setState] = useState<CameraState>({ kind: 'checking' })
  const [platform, setPlatform] = useState<CameraPlatform>('linux')
  const [devices, setDevices] = useState<CameraDevice[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [stream, setStream] = useState<MediaStream | null>(null)

  const streamRef = useRef<MediaStream | null>(null)
  const generationRef = useRef(0)
  const stateRef = useRef<CameraState>(state)
  const startRef = useRef<(deviceId?: string, exact?: boolean) => Promise<void>>(async () => {})
  const mountedRef = useRef(false)

  const updateState = useCallback((next: CameraState) => {
    stateRef.current = next
    setState(next)
  }, [])

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setStream(null)
  }, [])

  const refreshDevices = useCallback(async (): Promise<CameraDevice[]> => {
    const list = toCameraDevices(await navigator.mediaDevices.enumerateDevices())
    if (mountedRef.current) setDevices(list)
    return list
  }, [])

  const handleDisconnected = useCallback(
    (kind: 'unplugged' | 'no-camera') => {
      generationRef.current += 1
      stopStream()
      updateState({ kind: 'issue', issue: { kind } })
    },
    [stopStream, updateState]
  )

  const start = useCallback(
    async (deviceId?: string, exact = false) => {
      const generation = ++generationRef.current
      stopStream()
      updateState({ kind: 'checking' })

      try {
        const video: MediaTrackConstraints = { ...VIDEO_CONSTRAINTS }
        if (deviceId) video.deviceId = exact ? { exact: deviceId } : { ideal: deviceId }
        const opened = await navigator.mediaDevices.getUserMedia({ audio: false, video })

        if (generation !== generationRef.current) {
          opened.getTracks().forEach((track) => track.stop())
          return
        }

        const [track] = opened.getVideoTracks()
        streamRef.current = opened
        setStream(opened)
        setSelectedId(track?.getSettings().deviceId ?? deviceId ?? '')
        updateState({ kind: 'live' })

        track?.addEventListener('ended', () => {
          if (streamRef.current === opened) handleDisconnected('unplugged')
        })

        const list = await refreshDevices()
        if (generation !== generationRef.current) return

        const remembered = loadRememberedCamera(window.localStorage)
        const match = findRememberedCamera(list, remembered)
        const actual = track?.getSettings().deviceId
        if (!deviceId && match && match.deviceId !== actual) {
          void startRef.current(match.deviceId)
        }
      } catch (error) {
        if (generation !== generationRef.current) return
        updateState({ kind: 'issue', issue: classifyCameraError(error) })
        void refreshDevices().catch(() => undefined)
      }
    },
    [handleDisconnected, refreshDevices, stopStream, updateState]
  )

  useEffect(() => {
    startRef.current = start
  }, [start])

  const begin = useCallback(
    async (announce: boolean) => {
      const generation = ++generationRef.current
      if (announce) updateState({ kind: 'checking' })

      let resolvedPlatform: CameraPlatform = 'linux'
      try {
        const access = unwrap(await window.api.camera.ensureAccess())
        if (generation !== generationRef.current) return
        resolvedPlatform = access.platform
        setPlatform(access.platform)
        if (access.status !== 'granted') {
          updateState({ kind: 'issue', issue: { kind: 'os-denied' } })
          return
        }
      } catch {
        if (generation !== generationRef.current) return
        setPlatform(resolvedPlatform)
      }

      if (!navigator.mediaDevices) {
        updateState({ kind: 'issue', issue: { kind: 'no-camera' } })
        return
      }
      const remembered = loadRememberedCamera(window.localStorage)
      await start(remembered?.deviceId)
    },
    [start, updateState]
  )

  useEffect(() => {
    mountedRef.current = true
    // begin() only sets state after awaiting the OS access check, never synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void begin(false)
    return () => {
      mountedRef.current = false
      generationRef.current += 1
      stopStream()
    }
  }, [begin, stopStream])

  useEffect(() => {
    const mediaDevices = navigator.mediaDevices
    if (!mediaDevices) return

    const onDeviceChange = () => {
      void (async () => {
        const list = await refreshDevices()
        const current = stateRef.current
        if (list.length === 0) {
          handleDisconnected('no-camera')
          return
        }
        if (streamRef.current) {
          const activeId = streamRef.current.getVideoTracks()[0]?.getSettings().deviceId
          if (activeId && !list.some((device) => device.deviceId === activeId)) {
            handleDisconnected('unplugged')
          }
          return
        }
        if (current.kind === 'issue' && current.issue.kind === 'no-camera') {
          void startRef.current()
        }
      })()
    }

    mediaDevices.addEventListener('devicechange', onDeviceChange)
    return () => mediaDevices.removeEventListener('devicechange', onDeviceChange)
  }, [handleDisconnected, refreshDevices])

  const select = useCallback(
    (deviceId: string) => {
      const device = devices.find((candidate) => candidate.deviceId === deviceId)
      if (device) saveRememberedCamera(window.localStorage, device)
      void start(deviceId, true)
    },
    [devices, start]
  )

  const retry = useCallback(() => {
    void begin(true)
  }, [begin])

  return { state, platform, devices, selectedId, stream, select, retry }
}
