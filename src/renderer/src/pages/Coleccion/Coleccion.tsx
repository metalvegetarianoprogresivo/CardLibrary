import type { Card, Folder } from '@shared/schemas'
import { useEffect, useMemo, useState } from 'react'
import { errorMessage, unwrap } from '../../api'
import { Button } from '../../components/Button'
import { Notice } from '../../components/Notice'
import { PageHeader } from '../../components/PageHeader'
import { useDebounced } from '../../hooks/useDebounced'
import { useNow } from '../../hooks/useNow'
import { canVerifyGame } from '../../verification/games'
import { storedPrice } from '../../verification/format'
import styles from './Coleccion.module.css'
import { VerifyCardDialog } from './VerifyCardDialog'
import { buildFolderPaths } from './folderPath'

type LoadState =
  { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; cards: Card[] }

const GAME_LABELS: Record<Card['game'], string> = {
  mtg: 'Magic',
  pokemon: 'Pokémon',
  otro: 'Otro'
}

export function Coleccion() {
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebounced(query.trim(), 200)
  const [folders, setFolders] = useState<Folder[]>([])
  const [state, setState] = useState<LoadState>({ kind: 'loading' })
  const [verifyEnabled, setVerifyEnabled] = useState(false)
  const [verifying, setVerifying] = useState<Card | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const now = useNow()

  useEffect(() => {
    let cancelled = false
    window.api.settings
      .get()
      .then((result) => {
        if (!cancelled) setVerifyEnabled(unwrap(result).verification.enabled)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    window.api.folders
      .list()
      .then((result) => {
        if (!cancelled) setFolders(unwrap(result))
      })
      .catch(() => {
        if (!cancelled) setFolders([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const request =
      debouncedQuery === ''
        ? window.api.cards.list({ sort_by: 'name', sort_dir: 'asc' })
        : window.api.cards.search({ query: debouncedQuery, sort_by: 'name', sort_dir: 'asc' })

    request
      .then((result) => {
        if (!cancelled) setState({ kind: 'ready', cards: unwrap(result) })
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ kind: 'error', message: errorMessage(error) })
      })
    return () => {
      cancelled = true
    }
  }, [debouncedQuery, reloadKey])

  const folderPaths = useMemo(() => buildFolderPaths(folders), [folders])
  const searching = debouncedQuery !== ''

  return (
    <section>
      <PageHeader
        title="Colección"
        subtitle="Busca por nombre, set, número, rareza o ubicación. Ignora acentos y mayúsculas."
      />

      {notice ? (
        <Notice tone="success">{notice}</Notice>
      ) : null}

      {!verifyEnabled ? (
        <p className={styles.muted}>
          La verificación está desactivada. Actívala en Ajustes para consultar precios de referencia.
        </p>
      ) : null}

      <input
        className={styles.search}
        type="search"
        placeholder="Buscar tarjetas… (por ejemplo: char, pokemon, lightning bol)"
        aria-label="Buscar tarjetas"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      {state.kind === 'loading' ? <p className={styles.muted}>Cargando…</p> : null}
      {state.kind === 'error' ? <Notice tone="error">{state.message}</Notice> : null}

      {state.kind === 'ready' && state.cards.length === 0 ? (
        searching ? (
          <Notice title="Sin resultados">
            No se encontró ninguna tarjeta que coincida con “{debouncedQuery}”. Prueba con otra
            palabra o con menos letras.
          </Notice>
        ) : (
          <Notice title="Tu colección está vacía">
            Todavía no hay tarjetas. Más adelante podrás agregarlas escaneándolas desde la sección
            Escanear. Para probar la app con datos de ejemplo, ejecuta <code>npm run seed</code> y
            vuelve a abrirla.
          </Notice>
        )
      ) : null}

      {state.kind === 'ready' && state.cards.length > 0 ? (
        <>
          <p className={styles.count} aria-live="polite">
            {state.cards.length} {state.cards.length === 1 ? 'tarjeta' : 'tarjetas'}
          </p>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Set</th>
                  <th>Número</th>
                  <th>Rareza</th>
                  <th className={styles.numeric}>Cant.</th>
                  <th>Carpeta</th>
                  <th>Posición</th>
                  <th>Precio de referencia</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {state.cards.map((card) => (
                  <tr key={card.id}>
                    <td>
                      <span className={styles.name}>{card.name}</span>
                      <span className={styles.game}>{GAME_LABELS[card.game]}</span>
                    </td>
                    <td>{card.set_name ?? '—'}</td>
                    <td>{card.number ?? '—'}</td>
                    <td>{card.rarity ?? '—'}</td>
                    <td className={styles.numeric}>{card.qty}</td>
                    <td>
                      {card.folder_id === null ? '—' : (folderPaths.get(card.folder_id) ?? '—')}
                    </td>
                    <td>{card.position ?? '—'}</td>
                    <td>
                      <span className={styles.price}>{storedPrice(card, now) ?? '—'}</span>
                      {storedPrice(card, now) ? (
                        <span className={styles.game}>referencia</span>
                      ) : null}
                    </td>
                    <td>
                      <Button
                        variant="secondary"
                        disabled={!verifyEnabled || !canVerifyGame(card.game)}
                        title={
                          canVerifyGame(card.game)
                            ? undefined
                            : 'Solo las cartas de Magic y Pokémon se verifican'
                        }
                        onClick={() => {
                          setNotice(null)
                          setVerifying(card)
                        }}
                      >
                        Verificar
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      {verifying ? (
        <VerifyCardDialog
          card={verifying}
          onClose={() => setVerifying(null)}
          onUpdated={(updated) => {
            setVerifying(null)
            setNotice(`«${updated.name}» se actualizó con los datos del catálogo.`)
            setReloadKey((key) => key + 1)
          }}
        />
      ) : null}
    </section>
  )
}
