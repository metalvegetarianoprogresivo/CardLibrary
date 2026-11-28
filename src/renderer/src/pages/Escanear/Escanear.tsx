import { PROVIDER_LABELS } from '@shared/schemas'
import type { Folder, SettingsView } from '@shared/schemas'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { ApiRequestError, errorMessage, unwrap } from '../../api'
import { Button } from '../../components/Button'
import { Notice } from '../../components/Notice'
import { PageHeader } from '../../components/PageHeader'
import type { PageId } from '../../pages'
import { describeCameraIssue } from './cameraIssues'
import styles from './Escanear.module.css'
import { ReviewForm } from './ReviewForm'
import { validateForm } from './formModel'
import { describeFailure, describeNotRecognized } from './scanErrors'
import { hasUnsavedCapture, initialScanState, pendingRequestId, scanReducer } from './scanFlow'
import type { Failure } from './scanFlow'
import { useCamera } from './useCamera'
import { VerificationPanel } from '../../verification/VerificationPanel'
import {
  INITIAL_VERIFICATION,
  applyCandidate,
  comparableFrom,
  verificationReducer,
  verifyInputFromForm
} from '../../verification/verificationFlow'
import type { FormField, FormValues } from './formModel'
import { canVerifyGame } from '../../verification/games'
import type { Candidate } from '@shared/catalog'

const CONTINUOUS_KEY = 'card-inventory.continuousScan'

interface EscanearProps {
  onNavigate: (page: PageId) => void
  onDirtyChange: (dirty: boolean) => void
}

function readContinuous(): boolean {
  try {
    return window.localStorage.getItem(CONTINUOUS_KEY) === '1'
  } catch {
    return false
  }
}

function toFailure(error: unknown): Failure {
  if (error instanceof ApiRequestError) {
    return { code: error.code, message: error.message, details: error.details }
  }
  return { code: 'internal', message: errorMessage(error) }
}

export function Escanear({ onNavigate, onDirtyChange }: EscanearProps) {
  const camera = useCamera()
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [state, dispatch] = useReducer(scanReducer, undefined, initialScanState)
  const stateRef = useRef(state)
  const savingRef = useRef(false)
  const [captureError, setCaptureError] = useState<string | null>(null)
  const [settings, setSettings] = useState<SettingsView | null>(null)
  const [folders, setFolders] = useState<Folder[]>([])
  const [continuous, setContinuous] = useState(readContinuous)
  const [verification, verifyDispatch] = useReducer(verificationReducer, INITIAL_VERIFICATION)
  const pendingVerifyRef = useRef<string | null>(null)
  const autoVerifiedFor = useRef<string | null>(null)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    let cancelled = false
    window.api.settings
      .get()
      .then((result) => {
        if (!cancelled) setSettings(unwrap(result))
      })
      .catch(() => undefined)
    window.api.folders
      .list()
      .then((result) => {
        if (!cancelled) setFolders(unwrap(result))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const reviewing = state.step === 'review'
  useEffect(() => {
    if (!reviewing) return
    let cancelled = false
    window.api.folders
      .list()
      .then((result) => {
        if (!cancelled) setFolders(unwrap(result))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [reviewing])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.srcObject = camera.stream
    if (camera.stream) void video.play().catch(() => undefined)
  }, [camera.stream])

  useEffect(() => {
    const url = state.capture?.url
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [state.capture?.url])

  const dirty = hasUnsavedCapture(state)
  useEffect(() => {
    onDirtyChange(dirty)
  }, [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])

  useEffect(
    () => () => {
      const requestId = pendingRequestId(stateRef.current)
      if (requestId) void window.api.scan.cancel({ requestId }).catch(() => undefined)
    },
    []
  )

  const identify = useCallback(async (requestId: string, bytes: Uint8Array<ArrayBuffer>) => {
    try {
      const result = unwrap(await window.api.scan.identify({ requestId, image: bytes }))
      dispatch({ type: 'identified', requestId, result })
    } catch (error) {
      dispatch({ type: 'identifyFailed', requestId, failure: toFailure(error) })
    }
  }, [])

  const startVerification = useCallback(async (values: FormValues) => {
    const requestId = crypto.randomUUID()
    const input = verifyInputFromForm(values, requestId)
    if (input === null) return
    pendingVerifyRef.current = requestId
    verifyDispatch({ type: 'start', requestId, sent: comparableFrom(values) })
    try {
      const result = unwrap(await window.api.catalog.verify(input))
      if (pendingVerifyRef.current === requestId) pendingVerifyRef.current = null
      verifyDispatch({ type: 'resolved', requestId, result })
    } catch (error) {
      if (pendingVerifyRef.current === requestId) pendingVerifyRef.current = null
      verifyDispatch({ type: 'rejected', requestId, message: errorMessage(error) })
    }
  }, [])

  const resetVerification = useCallback(() => {
    const requestId = pendingVerifyRef.current
    pendingVerifyRef.current = null
    if (requestId) void window.api.catalog.cancel({ requestId }).catch(() => undefined)
    verifyDispatch({ type: 'reset' })
  }, [])

  useEffect(
    () => () => {
      const requestId = pendingVerifyRef.current
      if (requestId) void window.api.catalog.cancel({ requestId }).catch(() => undefined)
    },
    []
  )

  const verifyEnabled = settings?.verification.enabled ?? false
  const identifiedUrl =
    state.step === 'review' && state.source !== null ? (state.capture?.url ?? null) : null
  const identifiedGame = state.form.game

  useEffect(() => {
    if (identifiedUrl === null || !verifyEnabled || !canVerifyGame(identifiedGame)) return
    if (autoVerifiedFor.current === identifiedUrl) return
    autoVerifiedFor.current = identifiedUrl
    void startVerification(stateRef.current.form)
  }, [identifiedUrl, identifiedGame, verifyEnabled, startVerification])

  function editField(field: FormField, value: string) {
    dispatch({ type: 'edit', field, value })
    verifyDispatch({ type: 'edit', field })
  }

  function applyVerified(candidate: Candidate) {
    const applied = applyCandidate(stateRef.current.form, candidate)
    dispatch({
      type: 'apply',
      values: applied.values,
      catalog: applied.catalog,
      updated: applied.changed
    })
    verifyDispatch({ type: 'applied', externalId: candidate.external_id })
  }

  function ignoreVerification() {
    dispatch({ type: 'dropCatalog' })
    resetVerification()
  }

  const live = camera.state.kind === 'live'
  const activeProvider = settings?.activeProvider ?? null
  const providerName = activeProvider ? PROVIDER_LABELS[activeProvider] : 'el proveedor activo'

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
        void blob.arrayBuffer().then((buffer) => {
          const bytes = new Uint8Array(buffer)
          const requestId = crypto.randomUUID()
          dispatch({
            type: 'capture',
            capture: {
              url: URL.createObjectURL(blob),
              bytes,
              width: canvas.width,
              height: canvas.height
            },
            requestId
          })
          void identify(requestId, bytes)
        })
      },
      'image/jpeg',
      0.92
    )
  }

  function cancel() {
    const requestId = pendingRequestId(state)
    dispatch({ type: 'cancel' })
    if (requestId) void window.api.scan.cancel({ requestId }).catch(() => undefined)
  }

  function retry() {
    if (!state.capture) return
    const requestId = crypto.randomUUID()
    dispatch({ type: 'retry', requestId })
    void identify(requestId, state.capture.bytes)
  }

  async function save(another: boolean) {
    if (savingRef.current || !state.capture) return
    const outcome = validateForm(state.form)
    dispatch({ type: 'submit', another })
    if (!outcome.ok) return
    const card = { ...outcome.card, ...(state.catalog ?? {}) }
    resetVerification()
    savingRef.current = true
    try {
      const result = unwrap(await window.api.scan.save({ card, image: state.capture.bytes }))
      dispatch({ type: 'saved', result })
    } catch (error) {
      dispatch({ type: 'saveFailed', message: errorMessage(error) })
    } finally {
      savingRef.current = false
    }
  }

  function toggleContinuous(value: boolean) {
    setContinuous(value)
    try {
      window.localStorage.setItem(CONTINUOUS_KEY, value ? '1' : '0')
    } catch {
      // The preference is a convenience; losing it is harmless.
    }
  }

  const issue =
    camera.state.kind === 'issue' ? describeCameraIssue(camera.state.issue, camera.platform) : null
  const noCamera = camera.state.kind === 'issue' && camera.state.issue.kind === 'no-camera'
  const showVideo = state.step === 'live'
  const showReview = state.step === 'review' || state.step === 'saving'

  return (
    <section>
      <PageHeader
        title="Escanear"
        subtitle="Coloca la carta frente a la cámara y pulsa Capturar. La carta se identifica automáticamente y la revisas antes de guardarla."
      />

      <Notice>
        <span data-testid="provider-notice">
          Al capturar, la foto se envía a {providerName} para identificar la carta y consume
          créditos de tu cuenta de API.
        </span>
      </Notice>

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
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={continuous}
            onChange={(event) => toggleContinuous(event.target.checked)}
          />
          Escaneo continuo
        </label>
        {state.sessionCount > 0 ? (
          <span className={styles.counter} data-testid="session-counter">
            Guardadas en esta sesión: {state.sessionCount}
          </span>
        ) : null}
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

      {state.step === 'live' && state.saved ? <SavedNotice saved={state.saved} /> : null}

      <div className={showReview ? styles.reviewLayout : undefined}>
        <div className={styles.stage}>
          <video
            ref={videoRef}
            className={showVideo && live ? styles.video : `${styles.video} ${styles.hidden}`}
            autoPlay
            playsInline
            muted
            aria-label="Vista previa de la cámara"
          />
          {showVideo && camera.state.kind === 'checking' ? (
            <p className={styles.placeholder}>Iniciando cámara…</p>
          ) : null}
          {state.capture ? (
            <figure className={styles.captured}>
              <img src={state.capture.url} alt="Imagen capturada" className={styles.image} />
              <figcaption className={styles.caption}>
                Imagen capturada: {state.capture.width} × {state.capture.height} px (JPEG)
              </figcaption>
            </figure>
          ) : null}
        </div>

        {showReview ? (
          <ReviewForm
            state={state}
            folders={folders}
            saving={state.step === 'saving'}
            continuous={continuous}
            panel={
              <VerificationPanel
                state={verification}
                enabled={verifyEnabled}
                canVerify={canVerifyGame(state.form.game)}
                capturedUrl={state.capture?.url ?? null}
                onVerify={() => void startVerification(stateRef.current.form)}
                onRetry={() => void startVerification(stateRef.current.form)}
                onCancel={resetVerification}
                onSelect={(externalId) => verifyDispatch({ type: 'select', externalId })}
                onApply={applyVerified}
                onIgnore={ignoreVerification}
                onOpenSettings={() => onNavigate('ajustes')}
              />
            }
            onEdit={editField}
            onSave={(another) => void save(another)}
            onDiscard={() => {
              resetVerification()
              dispatch({ type: 'discard' })
            }}
          />
        ) : null}
      </div>

      {captureError ? <Notice tone="error">{captureError}</Notice> : null}

      {state.step === 'identifying' ? (
        <div className={styles.loading} role="status" data-testid="identifying">
          <span className={styles.spinner} aria-hidden="true" />
          <span>Identificando la carta con {providerName}…</span>
          <Button variant="secondary" onClick={cancel}>
            Cancelar
          </Button>
        </div>
      ) : null}

      {state.step === 'notRecognized' && state.notRecognized ? (
        <NotRecognized
          view={describeNotRecognized(state.notRecognized.status, state.notRecognized.reason)}
          onRetry={retry}
          onRepeat={() => dispatch({ type: 'discard' })}
          onManual={() => dispatch({ type: 'manual' })}
        />
      ) : null}

      {state.step === 'failed' && state.failure ? (
        <FailureScreen
          failure={state.failure}
          settings={settings}
          onSettings={() => onNavigate('ajustes')}
          onRetry={retry}
          onRepeat={() => dispatch({ type: 'discard' })}
          onManual={() => dispatch({ type: 'manual' })}
        />
      ) : null}

      {state.step === 'saved' && state.saved ? (
        <div className={styles.result}>
          <SavedNotice saved={state.saved} />
          <div className={styles.actions}>
            <Button onClick={() => dispatch({ type: 'scanAnother' })}>Escanear otra carta</Button>
          </div>
        </div>
      ) : null}

      {state.step === 'live' ? (
        <div className={styles.actions}>
          <Button onClick={capture} disabled={!live}>
            Capturar
          </Button>
        </div>
      ) : null}
    </section>
  )
}

function SavedNotice({
  saved
}: {
  saved: { card: { name: string; qty: number }; merged: boolean }
}) {
  return (
    <Notice tone="success" title={saved.merged ? 'Ya tenías esta carta' : 'Carta guardada'}>
      <span data-testid="saved-message">
        {saved.merged
          ? `Se sumó a «${saved.card.name}»: ahora tienes ${saved.card.qty} en total.`
          : `«${saved.card.name}» se guardó en tu colección (cantidad: ${saved.card.qty}).`}
      </span>
    </Notice>
  )
}

interface ActionsProps {
  onRetry: () => void
  onRepeat: () => void
  onManual: () => void
}

function NotRecognized({
  view,
  ...actions
}: ActionsProps & { view: { title: string; body: string } }) {
  return (
    <div className={styles.result}>
      <Notice tone="warning" title={view.title}>
        <p className={styles.noticeText} data-testid="not-recognized">
          {view.body}
        </p>
      </Notice>
      <FailureActions {...actions} />
    </div>
  )
}

function FailureScreen({
  failure,
  settings,
  onSettings,
  ...actions
}: ActionsProps & { failure: Failure; settings: SettingsView | null; onSettings: () => void }) {
  const [latest, setLatest] = useState<SettingsView | null>(settings)

  useEffect(() => {
    if (failure.code !== 'no_api_key') return
    let cancelled = false
    window.api.settings
      .get()
      .then((result) => {
        if (!cancelled) setLatest(unwrap(result))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [failure.code])

  const activeProvider = failure.details?.provider ?? latest?.activeProvider ?? 'anthropic'
  const otherProvider = activeProvider === 'anthropic' ? 'openai' : 'anthropic'
  const view = describeFailure(failure, {
    activeProvider,
    otherProviderHasKey: latest?.providers[otherProvider].hasApiKey ?? false
  })

  return (
    <div className={styles.result} data-testid="failure" data-code={failure.code}>
      <Notice tone={failure.code === 'cancelled' ? 'info' : 'error'} title={view.title}>
        <p className={styles.noticeText}>{view.body}</p>
        {view.hint ? <p className={styles.noticeText}>{view.hint}</p> : null}
        {view.showSettingsLink ? (
          <Button variant="secondary" onClick={onSettings}>
            Ir a Ajustes
          </Button>
        ) : null}
      </Notice>
      <FailureActions {...actions} />
    </div>
  )
}

function FailureActions({ onRetry, onRepeat, onManual }: ActionsProps) {
  return (
    <div className={styles.actions}>
      <Button onClick={onRetry}>Reintentar</Button>
      <Button variant="secondary" onClick={onManual}>
        Rellenar a mano
      </Button>
      <Button variant="secondary" onClick={onRepeat}>
        Repetir
      </Button>
    </div>
  )
}
