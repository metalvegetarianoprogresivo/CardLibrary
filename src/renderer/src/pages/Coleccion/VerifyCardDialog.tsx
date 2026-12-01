import type { Candidate } from '@shared/catalog'
import type { Card } from '@shared/schemas'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { errorMessage, unwrap } from '../../api'
import { Button } from '../../components/Button'
import { Notice } from '../../components/Notice'
import { VerificationPanel } from '../../verification/VerificationPanel'
import { canVerifyGame } from '../../verification/games'
import { useNow } from '../../hooks/useNow'
import { storedPrice } from '../../verification/format'
import {
  patchFromCandidate,
  INITIAL_VERIFICATION,
  verificationReducer
} from '../../verification/verificationFlow'
import styles from './VerifyCardDialog.module.css'

interface VerifyCardDialogProps {
  card: Card
  onClose: () => void
  onUpdated: (card: Card) => void
}

export function VerifyCardDialog({ card, onClose, onUpdated }: VerifyCardDialogProps) {
  const [state, dispatch] = useReducer(verificationReducer, INITIAL_VERIFICATION)
  const pendingRef = useRef<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const now = useNow()

  const run = useCallback(async () => {
    const requestId = crypto.randomUUID()
    pendingRef.current = requestId
    dispatch({
      type: 'start',
      requestId,
      sent: {
        name: card.name,
        name_en: card.name_en ?? '',
        set_name: card.set_name ?? '',
        set_code: card.set_code ?? '',
        number: card.number ?? '',
        rarity: card.rarity ?? ''
      }
    })
    try {
      const result = unwrap(await window.api.catalog.verifySaved({ requestId, id: card.id }))
      if (pendingRef.current === requestId) pendingRef.current = null
      dispatch({ type: 'resolved', requestId, result })
    } catch (error) {
      if (pendingRef.current === requestId) pendingRef.current = null
      dispatch({ type: 'rejected', requestId, message: errorMessage(error) })
    }
  }, [card])

  const cancelPending = useCallback(() => {
    const requestId = pendingRef.current
    pendingRef.current = null
    if (requestId) void window.api.catalog.cancel({ requestId }).catch(() => undefined)
    dispatch({ type: 'reset' })
  }, [])

  useEffect(() => {
    void run()
    return () => {
      const requestId = pendingRef.current
      pendingRef.current = null
      if (requestId) void window.api.catalog.cancel({ requestId }).catch(() => undefined)
    }
  }, [run])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  async function apply(candidate: Candidate) {
    setSaveError(null)
    try {
      const updated = unwrap(
        await window.api.cards.update({ id: card.id, patch: patchFromCandidate(card, candidate) })
      )
      onUpdated(updated)
    } catch (error) {
      setSaveError(errorMessage(error))
    }
  }

  const saved = storedPrice(card, now)

  return (
    <div className={styles.backdrop}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="verify-card-title"
      >
        <h2 id="verify-card-title" className={styles.title}>
          Verificar «{card.name}»
        </h2>
        <p className={styles.saved} data-testid="saved-price">
          Precio guardado: {saved ?? 'sin precio de referencia'}
        </p>

        <VerificationPanel
          state={state}
          enabled
          canVerify={canVerifyGame(card.game)}
          applyLabel="Aplicar a la carta"
          onVerify={() => void run()}
          onRetry={() => void run()}
          onCancel={cancelPending}
          onSelect={(externalId) => dispatch({ type: 'select', externalId })}
          onApply={(candidate) => void apply(candidate)}
          onIgnore={onClose}
        />

        {saveError ? <Notice tone="error">{saveError}</Notice> : null}

        <div className={styles.actions}>
          <Button variant="secondary" onClick={onClose}>
            Cerrar sin cambios
          </Button>
        </div>
      </div>
    </div>
  )
}
