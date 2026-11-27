import type { SettingsView } from '@shared/schemas'
import { DEFAULT_MODEL } from '@shared/schemas'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { errorMessage, unwrap } from '../../api'
import { Button } from '../../components/Button'
import { Notice } from '../../components/Notice'
import { PageHeader } from '../../components/PageHeader'
import styles from './Ajustes.module.css'

type Feedback = { tone: 'success' | 'error'; text: string } | null

export function Ajustes() {
  const [settings, setSettings] = useState<SettingsView | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState('')
  const [keyFeedback, setKeyFeedback] = useState<Feedback>(null)
  const [modelFeedback, setModelFeedback] = useState<Feedback>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    window.api.settings
      .get()
      .then((result) => {
        if (cancelled) return
        const view = unwrap(result)
        setSettings(view)
        setModel(view.model)
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(errorMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function saveKey(event: FormEvent) {
    event.preventDefault()
    setKeyFeedback(null)
    if (apiKey.trim() === '') {
      setKeyFeedback({ tone: 'error', text: 'Escribe tu clave de API antes de guardar.' })
      return
    }
    setBusy(true)
    try {
      const view = unwrap(await window.api.settings.setApiKey({ apiKey }))
      setSettings(view)
      setApiKey('')
      setKeyFeedback({ tone: 'success', text: 'Clave guardada de forma segura.' })
    } catch (error) {
      setKeyFeedback({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  async function removeKey() {
    setKeyFeedback(null)
    setBusy(true)
    try {
      const view = unwrap(await window.api.settings.clearApiKey())
      setSettings(view)
      setKeyFeedback({ tone: 'success', text: 'Clave eliminada.' })
    } catch (error) {
      setKeyFeedback({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  async function saveModel(event: FormEvent) {
    event.preventDefault()
    setModelFeedback(null)
    setBusy(true)
    try {
      const view = unwrap(await window.api.settings.setModel({ model }))
      setSettings(view)
      setModel(view.model)
      setModelFeedback({ tone: 'success', text: 'Modelo guardado.' })
    } catch (error) {
      setModelFeedback({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <PageHeader title="Ajustes" subtitle="Configura la identificación de tarjetas con Claude." />

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      <div className={styles.card}>
        <h2 className={styles.heading}>Clave de API de Anthropic</h2>
        <p className={styles.help}>
          Se guarda cifrada con el almacenamiento seguro de tu sistema y nunca se muestra de nuevo.
        </p>

        <p className={styles.status} data-testid="key-status">
          {settings === null
            ? 'Cargando…'
            : settings.hasApiKey
              ? `Clave configurada ${settings.apiKeyHint ?? ''}`.trim()
              : 'No hay ninguna clave configurada.'}
        </p>

        <form className={styles.form} onSubmit={saveKey}>
          <label className={styles.label} htmlFor="api-key">
            {settings?.hasApiKey ? 'Reemplazar clave' : 'Clave de API'}
          </label>
          <input
            id="api-key"
            className={styles.input}
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-ant-…"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
          <div className={styles.actions}>
            <Button type="submit" disabled={busy}>
              Guardar clave
            </Button>
            {settings?.hasApiKey ? (
              <Button variant="danger" disabled={busy} onClick={() => void removeKey()}>
                Eliminar clave
              </Button>
            ) : null}
          </div>
        </form>

        {keyFeedback ? <Notice tone={keyFeedback.tone}>{keyFeedback.text}</Notice> : null}
      </div>

      <div className={styles.card}>
        <h2 className={styles.heading}>Modelo de Claude</h2>
        <p className={styles.help}>
          Identificador del modelo que se usará para reconocer tarjetas. Predeterminado:{' '}
          <code>{DEFAULT_MODEL}</code>.
        </p>
        <form className={styles.form} onSubmit={saveModel}>
          <label className={styles.label} htmlFor="model">
            Modelo
          </label>
          <input
            id="model"
            className={styles.input}
            type="text"
            spellCheck={false}
            placeholder={DEFAULT_MODEL}
            value={model}
            onChange={(event) => setModel(event.target.value)}
          />
          <div className={styles.actions}>
            <Button type="submit" disabled={busy}>
              Guardar modelo
            </Button>
          </div>
        </form>
        {modelFeedback ? <Notice tone={modelFeedback.tone}>{modelFeedback.text}</Notice> : null}
      </div>
    </section>
  )
}
