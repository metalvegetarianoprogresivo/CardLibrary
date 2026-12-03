import { useState } from 'react'
import type {
  BackupExportResult,
  BackupImportResult,
  BackupLegacyImportResult,
  ImportMode
} from '@shared/backup'
import { ApiRequestError, errorMessage, unwrap } from '../../api'
import { Button } from '../../components/Button'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Notice } from '../../components/Notice'
import { PageHeader } from '../../components/PageHeader'
import styles from './Respaldo.module.css'

type Outcome =
  | { kind: 'export'; data: BackupExportResult }
  | { kind: 'import'; data: BackupImportResult }
  | { kind: 'legacy'; data: BackupLegacyImportResult }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string }

type PendingImport = 'native' | 'legacy'

function sourceLabel(source: BackupLegacyImportResult['source']): string {
  return source === 'moxfield' ? 'Moxfield' : 'Archidekt'
}

export function Respaldo() {
  const [mode, setMode] = useState<ImportMode>('merge')
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [confirmReplace, setConfirmReplace] = useState<PendingImport | null>(null)

  async function runExport(kind: 'csv' | 'json'): Promise<void> {
    setBusy(true)
    setOutcome(null)
    try {
      const data = unwrap(
        kind === 'csv' ? await window.api.backup.exportCsv({}) : await window.api.backup.exportJson({})
      )
      setOutcome({ kind: 'export', data })
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === 'cancelled') {
        setOutcome({ kind: 'cancelled' })
      } else {
        setOutcome({ kind: 'error', message: errorMessage(error) })
      }
    } finally {
      setBusy(false)
    }
  }

  async function runNativeImport(): Promise<void> {
    setBusy(true)
    setOutcome(null)
    try {
      const data = unwrap(await window.api.backup.importJson({ mode }))
      setOutcome({ kind: 'import', data })
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === 'cancelled') {
        setOutcome({ kind: 'cancelled' })
      } else {
        setOutcome({ kind: 'error', message: errorMessage(error) })
      }
    } finally {
      setBusy(false)
    }
  }

  async function runLegacyImport(): Promise<void> {
    setBusy(true)
    setOutcome(null)
    try {
      const data = unwrap(await window.api.backup.importLegacy({ mode }))
      setOutcome({ kind: 'legacy', data })
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === 'cancelled') {
        setOutcome({ kind: 'cancelled' })
      } else {
        setOutcome({ kind: 'error', message: errorMessage(error) })
      }
    } finally {
      setBusy(false)
    }
  }

  function onImportClick(kind: PendingImport): void {
    if (mode === 'replace') {
      setConfirmReplace(kind)
      return
    }
    if (kind === 'native') void runNativeImport()
    else void runLegacyImport()
  }

  return (
    <section>
      <PageHeader
        title="Respaldo"
        subtitle="Exporta tu inventario a CSV o JSON e importa un respaldo nativo o un CSV de Moxfield/Archidekt."
      />

      <div className={styles.mode}>
        <span className={styles.modeLabel}>Modo de importación</span>
        <div className={styles.choices}>
          <label className={styles.choice}>
            <input
              type="radio"
              name="import-mode"
              checked={mode === 'merge'}
              disabled={busy}
              onChange={() => setMode('merge')}
            />
            <span>
              Combinar
              <p className={styles.help}>
                Añade carpetas y cartas nuevas; si una carta es idéntica, suma las cantidades.
              </p>
            </span>
          </label>
          <label className={styles.choice}>
            <input
              type="radio"
              name="import-mode"
              checked={mode === 'replace'}
              disabled={busy}
              onChange={() => setMode('replace')}
            />
            <span>
              Reemplazar
              <p className={styles.help}>
                Borra todas las carpetas y cartas actuales y luego importa el archivo.
              </p>
            </span>
          </label>
        </div>
      </div>

      <div className={styles.actions}>
        <Button disabled={busy} onClick={() => void runExport('csv')}>
          Exportar CSV
        </Button>
        <Button disabled={busy} onClick={() => void runExport('json')}>
          Exportar JSON
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => onImportClick('native')}>
          Importar JSON
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => onImportClick('legacy')}>
          Importar CSV (Moxfield / Archidekt)
        </Button>
      </div>

      {busy ? (
        <Notice title="Trabajando…" tone="info">
          <p className={styles.busy}>No cierres la ventana hasta que termine la operación.</p>
        </Notice>
      ) : null}

      {outcome?.kind === 'export' ? (
        <Notice title="Exportación lista" tone="success">
          <ul className={styles.summary}>
            <li>Archivo: {outcome.data.fileName}</li>
            <li>Carpetas: {outcome.data.folderCount}</li>
            <li>Cartas: {outcome.data.cardCount}</li>
          </ul>
        </Notice>
      ) : null}

      {outcome?.kind === 'import' ? (
        <Notice title="Importación lista" tone="success">
          <ul className={styles.summary}>
            <li>Archivo: {outcome.data.fileName}</li>
            <li>Modo: {outcome.data.mode === 'merge' ? 'combinar' : 'reemplazar'}</li>
            <li>Carpetas creadas: {outcome.data.foldersCreated}</li>
            <li>Cartas creadas: {outcome.data.cardsCreated}</li>
            <li>Cartas combinadas: {outcome.data.cardsMerged}</li>
            <li>Cartas omitidas: {outcome.data.cardsSkipped}</li>
          </ul>
        </Notice>
      ) : null}

      {outcome?.kind === 'legacy' ? (
        <Notice title="Importación lista" tone="success">
          <ul className={styles.summary}>
            <li>Archivo: {outcome.data.fileName}</li>
            <li>Origen: {sourceLabel(outcome.data.source)}</li>
            <li>Modo: {outcome.data.mode === 'merge' ? 'combinar' : 'reemplazar'}</li>
            <li>Carpetas creadas: {outcome.data.foldersCreated}</li>
            <li>Cartas creadas: {outcome.data.cardsCreated}</li>
            <li>Cartas combinadas: {outcome.data.cardsMerged}</li>
            <li>Cartas omitidas: {outcome.data.cardsSkipped}</li>
          </ul>
        </Notice>
      ) : null}

      {outcome?.kind === 'cancelled' ? (
        <Notice title="Cancelado" tone="info">
          No se eligió ningún archivo; el inventario no cambió.
        </Notice>
      ) : null}

      {outcome?.kind === 'error' ? (
        <Notice title="No se pudo completar" tone="error">
          {outcome.message}
        </Notice>
      ) : null}

      <Notice title="Qué incluye un respaldo" tone="info">
        El JSON nativo guarda carpetas y cartas (sin fotos locales ni claves de API ni la caché de
        catálogo). El CSV de esta app sirve para hojas de cálculo y no se usa para restaurar. También
        puedes importar CSV de colección de Moxfield o Archidekt (Magic); se detectan por la cabecera.
        El nombre «Archidex» del pedido se interpreta como Archidekt: no hay un export TCG público de
        Archidex.
      </Notice>

      {confirmReplace ? (
        <ConfirmDialog
          title="¿Reemplazar el inventario?"
          message="Se borrarán todas las carpetas y cartas actuales. Esta acción no se puede deshacer. ¿Continuar con la importación?"
          confirmLabel="Reemplazar e importar"
          cancelLabel="Cancelar"
          onCancel={() => setConfirmReplace(null)}
          onConfirm={() => {
            const kind = confirmReplace
            setConfirmReplace(null)
            if (kind === 'native') void runNativeImport()
            else void runLegacyImport()
          }}
        />
      ) : null}
    </section>
  )
}
