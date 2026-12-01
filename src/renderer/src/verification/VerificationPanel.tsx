import type { Candidate, VerificationResult } from '@shared/catalog'
import { Button } from '../components/Button'
import { Notice } from '../components/Notice'
import { compareWithCandidate } from './comparison'
import type { ComparableValues, ComparisonRow, FieldStatus } from './comparison'
import {
  DISCLOSURE_TEXT,
  NO_CATALOG_TEXT,
  PRICE_DISCLAIMER,
  VERIFICATION_DISABLED_TEXT,
  noteTexts,
  priceSummary,
  resultHeading,
  retryHint,
  sourceLabel,
  unverifiedText
} from './messages'
import { useNow } from '../hooks/useNow'
import { useCandidateImage } from './useCandidateImage'
import { selectedCandidate } from './verificationFlow'
import type { VerificationState } from './verificationFlow'
import styles from './VerificationPanel.module.css'

export interface VerificationPanelProps {
  state: VerificationState
  enabled: boolean
  canVerify: boolean
  /** Photo of the captured card, shown next to the official image. */
  capturedUrl?: string | null
  applyLabel?: string
  onVerify: () => void
  onCancel: () => void
  onRetry: () => void
  onSelect: (externalId: string) => void
  onApply: (candidate: Candidate) => void
  onIgnore: () => void
  onOpenSettings?: () => void
}

const STATUS_LABEL: Record<FieldStatus, string> = {
  equal: 'Coincide',
  different: 'Distinto',
  missing: 'Sin dato'
}

export function VerificationPanel(props: VerificationPanelProps) {
  const { state, enabled, canVerify } = props

  if (!enabled) {
    return (
      <Notice title="Verificación desactivada">
        <p className={styles.text}>{VERIFICATION_DISABLED_TEXT}</p>
        {props.onOpenSettings ? (
          <Button variant="secondary" onClick={props.onOpenSettings}>
            Ir a Ajustes
          </Button>
        ) : null}
      </Notice>
    )
  }

  if (!canVerify) {
    return (
      <section className={styles.panel} aria-label="Verificación de catálogo">
        <p className={styles.text}>{NO_CATALOG_TEXT}</p>
      </section>
    )
  }

  return (
    <section className={styles.panel} aria-label="Verificación de catálogo">
      <p className={styles.disclosure}>{DISCLOSURE_TEXT}</p>

      {state.step === 'idle' ? (
        <div className={styles.row}>
          <p className={styles.text}>
            Compara la carta con el catálogo oficial. Nada cambia hasta que pulses Aplicar.
          </p>
          <Button onClick={props.onVerify}>Verificar</Button>
        </div>
      ) : null}

      {state.step === 'verifying' ? (
        <div className={styles.row} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          <span className={styles.text}>Consultando el catálogo…</span>
          <Button variant="secondary" onClick={props.onCancel}>
            Cancelar
          </Button>
        </div>
      ) : null}

      {state.step === 'failed' ? (
        <Notice tone="error" title="No se pudo verificar">
          <p className={styles.text}>{state.failure}</p>
          <p className={styles.text}>
            El formulario sigue disponible; puedes guardar sin verificar.
          </p>
          <Button variant="secondary" onClick={props.onRetry}>
            Reintentar
          </Button>
        </Notice>
      ) : null}

      {(state.step === 'result' || state.step === 'outdated') && state.result ? (
        <ResultView {...props} result={state.result} />
      ) : null}
    </section>
  )
}

function ResultView(props: VerificationPanelProps & { result: VerificationResult }) {
  const { state, result } = props
  const heading = resultHeading(result)
  const candidate = selectedCandidate(state)
  const applied = candidate !== null && state.appliedId === candidate.external_id
  const retry = retryHint(result)

  return (
    <div className={styles.result}>
      {state.step === 'outdated' ? (
        <Notice tone="warning">
          Editaste la carta después de verificarla. Verifica de nuevo para actualizar la
          comparación.
        </Notice>
      ) : null}

      <div className={styles.headingRow}>
        <span className={`${styles.badge} ${styles[heading.tone]}`}>{heading.text}</span>
        <span className={styles.source}>Fuente: {sourceLabel(result)}</span>
      </div>

      {noteTexts(result.notes).map((note) => (
        <p key={note} className={styles.hint}>
          {note}
        </p>
      ))}

      {result.status === 'unverified' ? (
        <>
          <p className={styles.text}>{unverifiedText(result)}</p>
          {retry ? <p className={styles.hint}>{retry}</p> : null}
        </>
      ) : null}

      {result.candidates.length > 0 ? (
        <CandidateList
          candidates={result.candidates}
          selectedId={candidate?.external_id ?? null}
          onSelect={props.onSelect}
        />
      ) : null}

      {candidate ? (
        <CandidateDetail
          candidate={candidate}
          sent={state.sent}
          sourceName={sourceLabel(result)}
          capturedUrl={props.capturedUrl ?? null}
          applied={applied}
          applyLabel={props.applyLabel ?? 'Aplicar'}
          onApply={() => props.onApply(candidate)}
        />
      ) : null}

      <div className={styles.actions}>
        <Button variant="secondary" onClick={props.onRetry}>
          Verificar de nuevo
        </Button>
        <Button variant="secondary" onClick={props.onIgnore}>
          Ignorar
        </Button>
      </div>
    </div>
  )
}

function CandidateList({
  candidates,
  selectedId,
  onSelect
}: {
  candidates: readonly Candidate[]
  selectedId: string | null
  onSelect: (externalId: string) => void
}) {
  return (
    <fieldset className={styles.candidates}>
      <legend className={styles.legend}>Ediciones encontradas</legend>
      {candidates.map((candidate) => (
        <label key={candidate.external_id} className={styles.candidate}>
          <input
            type="radio"
            name="verification-candidate"
            value={candidate.external_id}
            checked={candidate.external_id === selectedId}
            onChange={() => onSelect(candidate.external_id)}
          />
          <span className={styles.candidateText}>
            <strong>{candidate.set_name ?? 'Edición desconocida'}</strong>
            {' · '}
            {candidate.set_code ?? '—'} · nº {candidate.number ?? '—'}
            {candidate.rarity ? ` · ${candidate.rarity}` : ''}
            {candidate.finishes.length > 0 ? ` · ${candidate.finishes.join(', ')}` : ''}
          </span>
        </label>
      ))}
    </fieldset>
  )
}

function CandidateDetail({
  candidate,
  sent,
  sourceName,
  capturedUrl,
  applied,
  applyLabel,
  onApply
}: {
  candidate: Candidate
  sent: ComparableValues | null
  sourceName: string
  capturedUrl: string | null
  applied: boolean
  applyLabel: string
  onApply: () => void
}) {
  const official = useCandidateImage(candidate.image_url)
  const now = useNow()
  const rows: ComparisonRow[] | null = sent ? compareWithCandidate(sent, candidate) : null

  return (
    <div className={styles.detail}>
      <div className={styles.images}>
        {capturedUrl ? (
          <img src={capturedUrl} alt="Foto capturada" className={styles.image} />
        ) : null}
        {official ? (
          <img
            src={official}
            alt={`Imagen oficial de ${candidate.name}`}
            className={styles.image}
          />
        ) : (
          <p className={styles.hint}>Sin imagen oficial disponible.</p>
        )}
      </div>

      {rows ? (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Campo</th>
              <th>Tu carta</th>
              <th>Oficial</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} data-status={row.status}>
                <td>{row.label}</td>
                <td>{row.identified || '—'}</td>
                <td>{row.official || '—'}</td>
                <td className={styles[row.status]}>{STATUS_LABEL[row.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}

      <p className={styles.price} data-testid="verification-price">
        <strong>Precio de referencia ({candidate.price.currency}):</strong>{' '}
        {priceSummary(candidate, now)}
      </p>
      <p className={styles.hint}>
        {PRICE_DISCLAIMER} Fuente: {sourceName}.
      </p>

      <div className={styles.actions}>
        <Button onClick={onApply} disabled={applied}>
          {applied ? 'Aplicado' : applyLabel}
        </Button>
      </div>
    </div>
  )
}
