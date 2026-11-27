import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { Notice } from '../../components/Notice'
import { PageHeader } from '../../components/PageHeader'
import { describeCameraIssue } from './cameraIssues'
import styles from './Escanear.module.css'
import { useCamera } from './useCamera'

interface Captured {
  url: string
  width: number
  height: number
}

export function Escanear() {
  const camera = useCamera()
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [captured, setCaptured] = useState<Captured | null>(null)
  const [captureError, setCaptureError] = useState<string | null>(null)
  const capturedUrlRef = useRef<string | null>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.srcObject = camera.stream
    if (camera.stream) void video.play().catch(() => undefined)
  }, [camera.stream])

  useEffect(
    () => () => {
      if (capturedUrlRef.current) URL.revokeObjectURL(capturedUrlRef.current)
    },
    []
  )

  const live = camera.state.kind === 'live'

  function discard() {
    if (capturedUrlRef.current) URL.revokeObjectURL(capturedUrlRef.current)
    capturedUrlRef.current = null
    setCaptured(null)
  }

  function capture() {
    const video = videoRef.current
    setCaptureError(null)
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCaptureError('La cámara todavía no está lista. Espera un momento e inténtalo de nuevo.')
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (!context) {
      setCaptureError('No se pudo procesar la imagen.')
      return
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCaptureError('No se pudo capturar la imagen.')
          return
        }
        if (capturedUrlRef.current) URL.revokeObjectURL(capturedUrlRef.current)
        const url = URL.createObjectURL(blob)
        capturedUrlRef.current = url
        setCaptured({ url, width: canvas.width, height: canvas.height })
      },
      'image/jpeg',
      0.92
    )
  }

  const issue =
    camera.state.kind === 'issue' ? describeCameraIssue(camera.state.issue, camera.platform) : null
  const noCamera = camera.state.kind === 'issue' && camera.state.issue.kind === 'no-camera'

  return (
    <section>
      <PageHeader
        title="Escanear"
        subtitle="Coloca la carta frente a la cámara y pulsa Capturar. Por ahora la imagen solo se muestra; no se guarda."
      />

      <div className={styles.toolbar}>
        <label className={styles.label} htmlFor="camera-select">
          Cámara
        </label>
        <select
          id="camera-select"
          className={styles.select}
          value={camera.selectedId}
          disabled={camera.devices.length === 0}
          onChange={(event) => camera.select(event.target.value)}
        >
          {camera.devices.length === 0 ? <option value="">Sin cámaras</option> : null}
          {camera.devices.map((device) => (
            <option key={device.deviceId} value={device.deviceId}>
              {device.label}
            </option>
          ))}
        </select>
      </div>

      {issue ? (
        <Notice tone={noCamera ? 'warning' : 'error'} title={issue.title}>
          <p className={styles.noticeText}>{issue.body}</p>
          {issue.steps ? (
            <ol className={styles.steps}>
              {issue.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          ) : null}
          {noCamera ? null : (
            <Button variant="secondary" onClick={camera.retry}>
              Reintentar
            </Button>
          )}
        </Notice>
      ) : null}

      <div className={styles.stage}>
        <video
          ref={videoRef}
          className={captured || !live ? `${styles.video} ${styles.hidden}` : styles.video}
          autoPlay
          playsInline
          muted
          aria-label="Vista previa de la cámara"
        />
        {camera.state.kind === 'checking' ? (
          <p className={styles.placeholder}>Iniciando cámara…</p>
        ) : null}
        {captured ? (
          <figure className={styles.captured}>
            <img src={captured.url} alt="Imagen capturada" className={styles.image} />
            <figcaption className={styles.caption}>
              Imagen capturada: {captured.width} × {captured.height} px (JPEG)
            </figcaption>
          </figure>
        ) : null}
      </div>

      {captureError ? <Notice tone="error">{captureError}</Notice> : null}

      <div className={styles.actions}>
        {captured ? (
          <Button variant="secondary" onClick={discard}>
            Repetir
          </Button>
        ) : (
          <Button onClick={capture} disabled={!live}>
            Capturar
          </Button>
        )}
      </div>
    </section>
  )
}
