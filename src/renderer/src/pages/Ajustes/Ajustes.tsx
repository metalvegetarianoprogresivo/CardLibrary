import type { ProviderId, ProviderView, SettingsView } from '@shared/schemas'
import { PROVIDERS, PROVIDER_LABELS } from '@shared/schemas'
import type { UpdateStatus } from '@shared/updates'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { errorMessage, unwrap } from '../../api'
import { Button } from '../../components/Button'
import { Notice } from '../../components/Notice'
import { PageHeader } from '../../components/PageHeader'
import styles from './Ajustes.module.css'

type Feedback = { tone: 'success' | 'error'; text: string } | null

const KEY_PLACEHOLDERS: Record<ProviderId, string> = { anthropic: 'sk-ant-…', openai: 'sk-…' }

export function Ajustes() {
  const [settings, setSettings] = useState<SettingsView | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [providerFeedback, setProviderFeedback] = useState<Feedback>(null)

  useEffect(() => {
    let cancelled = false
    window.api.settings
      .get()
      .then((result) => {
        if (!cancelled) setSettings(unwrap(result))
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(errorMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function chooseProvider(provider: ProviderId) {
    setProviderFeedback(null)
    try {
      setSettings(unwrap(await window.api.settings.setActiveProvider({ provider })))
    } catch (error) {
      setProviderFeedback({ tone: 'error', text: errorMessage(error) })
    }
  }

  const active = settings?.activeProvider ?? null
  const activeNeedsKey = settings !== null && !settings.providers[settings.activeProvider].hasApiKey

  return (
    <section>
      <PageHeader
        title="Ajustes"
        subtitle="Elige el proveedor que identifica tus cartas y configura sus claves de API."
      />

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      <div className={styles.card}>
        <h2 className={styles.heading}>Proveedor de identificación</h2>
        <p className={styles.help}>
          Cada foto que captures se envía al proveedor activo para reconocer la carta.
        </p>
        <div role="radiogroup" aria-label="Proveedor activo" className={styles.choices}>
          {PROVIDERS.map((provider) => (
            <label key={provider} className={styles.choice}>
              <input
                type="radio"
                name="active-provider"
                value={provider}
                checked={active === provider}
                disabled={settings === null}
                onChange={() => void chooseProvider(provider)}
              />
              {PROVIDER_LABELS[provider]}
            </label>
          ))}
        </div>
        {settings !== null && activeNeedsKey ? (
          <Notice tone="warning">
            Todavía falta la clave de {PROVIDER_LABELS[settings.activeProvider]}. La identificación
            no funcionará hasta que la agregues abajo.
          </Notice>
        ) : null}
        {providerFeedback ? (
          <Notice tone={providerFeedback.tone}>{providerFeedback.text}</Notice>
        ) : null}
      </div>

      {PROVIDERS.map((provider) => (
        <ProviderSection
          key={provider}
          provider={provider}
          view={settings?.providers[provider] ?? null}
          isActive={active === provider}
          onSettings={setSettings}
        />
      ))}

      <VerificationSection verification={settings?.verification ?? null} onSettings={setSettings} />

      <UpdatesSection />
    </section>
  )
}

function updateStatusText(status: UpdateStatus): string {
  switch (status.state) {
    case 'disabled':
      return 'Las actualizaciones automáticas solo están disponibles en la aplicación empaquetada.'
    case 'checking':
      return 'Buscando actualizaciones…'
    case 'available':
      return `Hay una nueva versión disponible (${status.availableVersion}). Descargando…`
    case 'downloading':
      return `Descargando la versión ${status.availableVersion ?? ''}…`.trim()
    case 'downloaded':
      return `La versión ${status.availableVersion} está lista para instalar.`
    case 'up-to-date':
      return 'Ya tienes la última versión.'
    case 'error':
      return status.error ?? 'No se pudo comprobar la actualización.'
    case 'idle':
    default:
      return 'Aún no se ha comprobado si hay actualizaciones.'
  }
}

function UpdatesSection() {
  const [status, setStatus] = useState<UpdateStatus | null>(null)
  const [feedback, setFeedback] = useState<Feedback>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    window.api.updates
      .getStatus()
      .then((result) => {
        if (!cancelled) setStatus(unwrap(result))
      })
      .catch((error: unknown) => {
        if (!cancelled) setFeedback({ tone: 'error', text: errorMessage(error) })
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function check() {
    setFeedback(null)
    setBusy(true)
    try {
      setStatus(unwrap(await window.api.updates.check()))
    } catch (error) {
      setFeedback({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  async function install() {
    setFeedback(null)
    setBusy(true)
    try {
      setStatus(unwrap(await window.api.updates.install()))
    } catch (error) {
      setFeedback({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  const canInstall = status?.state === 'downloaded'
  const canCheck =
    status !== null &&
    status.packaged &&
    status.state !== 'checking' &&
    status.state !== 'downloading'

  return (
    <div className={styles.card} data-testid="updates-settings">
      <h2 className={styles.heading}>Actualizaciones</h2>
      <p className={styles.help}>
        Card Inventory busca nuevas versiones en las publicaciones de GitHub Releases. Mientras no
        haya firma de código, las actualizaciones llegan sin firmar; confía solo en este canal
        oficial del proyecto.
      </p>
      <p className={styles.status} data-testid="update-version">
        Versión instalada: {status?.currentVersion ?? '…'}
      </p>
      <p className={styles.help} data-testid="update-status">
        {status ? updateStatusText(status) : 'Cargando estado de actualizaciones…'}
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" disabled={!canCheck || busy} onClick={() => void check()}>
          {busy && status?.state === 'checking' ? 'Buscando…' : 'Buscar actualizaciones'}
        </Button>
        <Button disabled={!canInstall || busy} onClick={() => void install()}>
          Reiniciar e instalar
        </Button>
      </div>
      {feedback ? <Notice tone={feedback.tone}>{feedback.text}</Notice> : null}
      {status?.state === 'error' && status.error ? (
        <Notice tone="error">{status.error}</Notice>
      ) : null}
    </div>
  )
}

function VerificationSection({
  verification,
  onSettings
}: {
  verification: SettingsView['verification'] | null
  onSettings: (settings: SettingsView) => void
}) {
  const [feedback, setFeedback] = useState<Feedback>(null)
  const [busy, setBusy] = useState(false)

  async function update(patch: { enabled?: boolean; currency?: 'USD' | 'EUR' }) {
    setFeedback(null)
    setBusy(true)
    try {
      onSettings(unwrap(await window.api.settings.setVerification(patch)))
    } catch (error) {
      setFeedback({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.card} data-testid="verification-settings">
      <h2 className={styles.heading}>Verificación de cartas</h2>
      <p className={styles.help}>
        Tras identificar una carta de Magic o Pokémon, se consulta su edición y precio de referencia
        en Scryfall (Magic) y TCGdex (Pokémon). Solo se envían el nombre, la edición, el número y el
        idioma de la carta; nunca la foto ni tus datos de inventario. No necesitas clave para estos
        servicios.
      </p>
      <p className={styles.help}>
        Los precios son de referencia, no una valoración, y no se convierten entre monedas.
      </p>

      <label className={styles.choice}>
        <input
          type="checkbox"
          checked={verification?.enabled ?? false}
          disabled={verification === null || busy}
          onChange={(event) => void update({ enabled: event.target.checked })}
        />
        Verificar cartas automáticamente
      </label>

      <form className={styles.form} onSubmit={(event) => event.preventDefault()}>
        <label className={styles.label} htmlFor="verification-currency">
          Moneda de los precios
        </label>
        <select
          id="verification-currency"
          className={styles.input}
          value={verification?.currency ?? 'USD'}
          disabled={verification === null || busy}
          onChange={(event) => void update({ currency: event.target.value as 'USD' | 'EUR' })}
        >
          <option value="USD">Dólares (USD)</option>
          <option value="EUR">Euros (EUR)</option>
        </select>
      </form>

      {feedback ? <Notice tone={feedback.tone}>{feedback.text}</Notice> : null}
    </div>
  )
}

interface ProviderSectionProps {
  provider: ProviderId
  view: ProviderView | null
  isActive: boolean
  onSettings: (settings: SettingsView) => void
}

function ProviderSection({ provider, view, isActive, onSettings }: ProviderSectionProps) {
  const label = PROVIDER_LABELS[provider]
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState<string | null>(null)
  const [keyFeedback, setKeyFeedback] = useState<Feedback>(null)
  const [modelFeedback, setModelFeedback] = useState<Feedback>(null)
  const [testFeedback, setTestFeedback] = useState<Feedback>(null)
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)

  const modelValue = model ?? view?.model ?? ''

  async function guard(
    setFeedback: (feedback: Feedback) => void,
    work: () => Promise<string>
  ): Promise<void> {
    setFeedback(null)
    setBusy(true)
    try {
      setFeedback({ tone: 'success', text: await work() })
    } catch (error) {
      setFeedback({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  async function saveKey(event: FormEvent) {
    event.preventDefault()
    if (apiKey.trim() === '') {
      setKeyFeedback({
        tone: 'error',
        text: `Escribe tu clave de API de ${label} antes de guardar.`
      })
      return
    }
    await guard(setKeyFeedback, async () => {
      onSettings(unwrap(await window.api.settings.setApiKey({ provider, apiKey })))
      setApiKey('')
      setTestFeedback(null)
      return `Clave de ${label} guardada de forma segura.`
    })
  }

  async function removeKey() {
    await guard(setKeyFeedback, async () => {
      onSettings(unwrap(await window.api.settings.clearApiKey({ provider })))
      setTestFeedback(null)
      return `Clave de ${label} eliminada.`
    })
  }

  async function saveModel(event: FormEvent) {
    event.preventDefault()
    await guard(setModelFeedback, async () => {
      onSettings(unwrap(await window.api.settings.setModel({ provider, model: modelValue })))
      setModel(null)
      return `Modelo de ${label} guardado.`
    })
  }

  async function restoreModel() {
    await guard(setModelFeedback, async () => {
      onSettings(unwrap(await window.api.settings.setModel({ provider, model: null })))
      setModel(null)
      return `Se restauró el modelo predeterminado de ${label}.`
    })
  }

  async function testConnection() {
    setTestFeedback(null)
    setTesting(true)
    try {
      const result = unwrap(await window.api.settings.testConnection({ provider }))
      setTestFeedback({
        tone: 'success',
        text: `Conexión correcta con ${PROVIDER_LABELS[result.provider]} usando el modelo ${result.model}.`
      })
    } catch (error) {
      setTestFeedback({ tone: 'error', text: errorMessage(error) })
    } finally {
      setTesting(false)
    }
  }

  const status =
    view === null
      ? 'Cargando…'
      : view.hasApiKey
        ? `Clave configurada ${view.apiKeyHint ?? ''}`.trim()
        : 'No hay ninguna clave configurada.'

  return (
    <div className={styles.card} data-testid={`provider-${provider}`}>
      <h2 className={styles.heading}>
        {label}
        {isActive ? <span className={styles.badge}>Activo</span> : null}
      </h2>
      <p className={styles.help}>
        La clave se guarda cifrada con el almacenamiento seguro de tu sistema y nunca se muestra de
        nuevo.{' '}
        {isActive
          ? `${label} es el proveedor activo: `
          : `Cuando ${label} sea el proveedor activo, `}
        las fotos de tus cartas se envían a {label} y consumen créditos de tu cuenta de API
        {provider === 'openai' ? ' (se solicita que la solicitud no se conserve)' : ''}.
      </p>

      <p className={styles.status} data-testid={`key-status-${provider}`}>
        {status}
      </p>

      <form className={styles.form} onSubmit={(event) => void saveKey(event)}>
        <label className={styles.label} htmlFor={`api-key-${provider}`}>
          {view?.hasApiKey ? `Reemplazar clave de ${label}` : `Clave de API de ${label}`}
        </label>
        <input
          id={`api-key-${provider}`}
          className={styles.input}
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={KEY_PLACEHOLDERS[provider]}
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
        />
        <div className={styles.actions}>
          <Button type="submit" disabled={busy || view === null}>
            Guardar clave
          </Button>
          {view?.hasApiKey ? (
            <Button variant="danger" disabled={busy} onClick={() => void removeKey()}>
              Eliminar clave
            </Button>
          ) : null}
        </div>
      </form>
      {keyFeedback ? <Notice tone={keyFeedback.tone}>{keyFeedback.text}</Notice> : null}

      <form className={styles.form} onSubmit={(event) => void saveModel(event)}>
        <label className={styles.label} htmlFor={`model-${provider}`}>
          Modelo de {label}
        </label>
        <p className={styles.help}>
          Predeterminado: <code>{view?.defaultModel ?? ''}</code>.
        </p>
        <input
          id={`model-${provider}`}
          className={styles.input}
          type="text"
          spellCheck={false}
          placeholder={view?.defaultModel ?? ''}
          value={modelValue}
          onChange={(event) => setModel(event.target.value)}
        />
        <div className={styles.actions}>
          <Button type="submit" disabled={busy || view === null}>
            Guardar modelo
          </Button>
          <Button
            variant="secondary"
            disabled={busy || view === null || view.model === view.defaultModel}
            onClick={() => void restoreModel()}
          >
            Restaurar
          </Button>
        </div>
      </form>
      {modelFeedback ? <Notice tone={modelFeedback.tone}>{modelFeedback.text}</Notice> : null}

      <div className={styles.actions}>
        <Button
          variant="secondary"
          disabled={!view?.hasApiKey || testing || busy}
          onClick={() => void testConnection()}
        >
          {testing ? 'Probando…' : 'Probar conexión'}
        </Button>
      </div>
      {testFeedback ? <Notice tone={testFeedback.tone}>{testFeedback.text}</Notice> : null}
    </div>
  )
}
