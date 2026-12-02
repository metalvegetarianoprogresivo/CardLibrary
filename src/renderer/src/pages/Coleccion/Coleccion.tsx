import { BULK_MOVE_MAX_CARDS } from '@shared/schemas'
import type { Card, Folder } from '@shared/schemas'
import { useEffect, useMemo, useState } from 'react'
import { errorMessage, unwrap } from '../../api'
import { Button } from '../../components/Button'
import { FolderPicker } from '../../components/FolderPicker'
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

const NARROW_MQ = '(max-width: 900px)'

export function Coleccion() {
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebounced(query.trim(), 200)
  const [folderFilter, setFolderFilter] = useState<number | null>(null)
  const [includeDescendants, setIncludeDescendants] = useState(true)
  const [folders, setFolders] = useState<Folder[]>([])
  const [state, setState] = useState<LoadState>({ kind: 'loading' })
  const [verifyEnabled, setVerifyEnabled] = useState(false)
  const [verifying, setVerifying] = useState<Card | null>(null)
  const [editing, setEditing] = useState<Card | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [selectionMode, setSelectionMode] = useState(false)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(NARROW_MQ).matches
  )
  const now = useNow()

  const showCheckboxes = !narrow || selectionMode

  useEffect(() => {
    const media = window.matchMedia(NARROW_MQ)
    const onChange = () => setNarrow(media.matches)
    onChange()
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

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
  }, [reloadKey])

  useEffect(() => {
    let cancelled = false
    const filter =
      folderFilter === null
        ? {}
        : { folder_id: folderFilter, include_descendants: includeDescendants }
    const request =
      debouncedQuery === ''
        ? window.api.cards.list({ sort_by: 'name', sort_dir: 'asc', ...filter })
        : window.api.cards.search({
            query: debouncedQuery,
            sort_by: 'name',
            sort_dir: 'asc',
            ...filter
          })

    request
      .then((result) => {
        if (!cancelled) setState({ kind: 'ready', cards: unwrap(result) })
      })
      .catch((err: unknown) => {
        if (!cancelled) setState({ kind: 'error', message: errorMessage(err) })
      })
    return () => {
      cancelled = true
    }
  }, [debouncedQuery, folderFilter, includeDescendants, reloadKey])

  const filterKey = `${debouncedQuery}|${folderFilter ?? 'all'}|${includeDescendants}`
  const [selectionFilterKey, setSelectionFilterKey] = useState(filterKey)
  if (selectionFilterKey !== filterKey) {
    setSelectionFilterKey(filterKey)
    setSelected(new Set())
  }

  const folderPaths = useMemo(() => buildFolderPaths(folders), [folders])
  const searching = debouncedQuery !== ''
  const cards = state.kind === 'ready' ? state.cards : []
  const allSelected = cards.length > 0 && cards.every((card) => selected.has(card.id))

  function toggleSelectionMode(next: boolean) {
    setSelectionMode(next)
    if (!next) setSelected(new Set())
  }

  function toggleCard(id: number) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    if (allSelected) setSelected(new Set())
    else setSelected(new Set(cards.map((card) => card.id)))
  }

  return (
    <section>
      <PageHeader
        title="Colección"
        subtitle="Busca por nombre, set, número, rareza o ubicación. Ignora acentos y mayúsculas."
      />

      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      {!verifyEnabled ? (
        <p className={styles.muted}>
          La verificación está desactivada. Actívala en Ajustes para consultar precios de
          referencia.
        </p>
      ) : null}

      <div className={styles.filters}>
        <input
          className={styles.search}
          type="search"
          placeholder="Buscar tarjetas… (por ejemplo: char, pokemon, lightning bol)"
          aria-label="Buscar tarjetas"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Carpeta</span>
          <FolderPicker
            folders={folders}
            value={folderFilter}
            noneLabel="Todas"
            aria-label="Filtrar por carpeta"
            onChange={setFolderFilter}
          />
        </label>
        <label className={styles.checkLabel}>
          <input
            type="checkbox"
            checked={includeDescendants}
            disabled={folderFilter === null}
            onChange={(event) => setIncludeDescendants(event.target.checked)}
          />
          Incluir subcarpetas
        </label>
      </div>

      <div className={styles.toolbar}>
        {narrow ? (
          <Button
            variant="secondary"
            onClick={() => toggleSelectionMode(!selectionMode)}
            aria-pressed={selectionMode}
          >
            {selectionMode ? 'Salir del modo selección' : 'Modo selección'}
          </Button>
        ) : null}
        <Button
          disabled={selected.size === 0}
          onClick={() => {
            setError(null)
            setBulkOpen(true)
          }}
        >
          Mover…{selected.size > 0 ? ` (${selected.size})` : ''}
        </Button>
      </div>

      {state.kind === 'loading' ? <p className={styles.muted}>Cargando…</p> : null}
      {state.kind === 'error' ? <Notice tone="error">{state.message}</Notice> : null}

      {state.kind === 'ready' && state.cards.length === 0 ? (
        searching || folderFilter !== null ? (
          <Notice title="Sin resultados">
            No se encontró ninguna tarjeta que coincida con los filtros actuales.
          </Notice>
        ) : (
          <Notice title="Tu colección está vacía">
            Todavía no hay tarjetas. Agrégalas escaneándolas desde Escanear. Para probar con datos
            de ejemplo, ejecuta <code>npm run seed</code> y vuelve a abrirla.
          </Notice>
        )
      ) : null}

      {state.kind === 'ready' && state.cards.length > 0 ? (
        <>
          <p className={styles.count} aria-live="polite">
            {state.cards.length} {state.cards.length === 1 ? 'tarjeta' : 'tarjetas'}
            {selected.size > 0 ? ` · ${selected.size} seleccionada${selected.size === 1 ? '' : 's'}` : ''}
          </p>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  {showCheckboxes ? (
                    <th className={styles.checkCol}>
                      <input
                        type="checkbox"
                        checked={allSelected}
                        aria-label="Seleccionar todas"
                        onChange={toggleAll}
                      />
                    </th>
                  ) : null}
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
                    {showCheckboxes ? (
                      <td className={styles.checkCol}>
                        <input
                          type="checkbox"
                          checked={selected.has(card.id)}
                          aria-label={`Seleccionar ${card.name}`}
                          onChange={() => toggleCard(card.id)}
                        />
                      </td>
                    ) : null}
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
                    <td className={styles.rowActions}>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setNotice(null)
                          setError(null)
                          setEditing(card)
                        }}
                      >
                        Ubicación
                      </Button>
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

      {editing ? (
        <LocationDialog
          card={editing}
          folders={folders}
          onCancel={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            setNotice('Ubicación actualizada.')
            setReloadKey((key) => key + 1)
          }}
          onError={(message) => setError(message)}
        />
      ) : null}

      {bulkOpen ? (
        <BulkMoveDialog
          count={selected.size}
          folders={folders}
          onCancel={() => setBulkOpen(false)}
          onConfirm={async (folderId, position) => {
            setError(null)
            try {
              const ids = [...selected]
              if (ids.length > BULK_MOVE_MAX_CARDS) {
                throw new Error(`Puedes mover como máximo ${BULK_MOVE_MAX_CARDS} cartas a la vez.`)
              }
              const payload =
                position === undefined
                  ? { card_ids: ids, folder_id: folderId }
                  : { card_ids: ids, folder_id: folderId, position }
              const result = unwrap(await window.api.cards.bulkMove(payload))
              setBulkOpen(false)
              setSelected(new Set())
              if (narrow) setSelectionMode(false)
              setReloadKey((key) => key + 1)
              setNotice(
                result.merged > 0
                  ? `Se movieron ${result.moved} cartas (${result.merged} fusionada${result.merged === 1 ? '' : 's'} por ser idénticas).`
                  : `Se movieron ${result.moved} cartas.`
              )
            } catch (err) {
              setError(errorMessage(err))
            }
          }}
        />
      ) : null}
    </section>
  )
}

function LocationDialog({
  card,
  folders,
  onCancel,
  onSaved,
  onError
}: {
  card: Card
  folders: readonly Folder[]
  onCancel: () => void
  onSaved: () => void
  onError: (message: string) => void
}) {
  const [folderId, setFolderId] = useState<number | null>(card.folder_id)
  const [position, setPosition] = useState(card.position ?? '')
  const [busy, setBusy] = useState(false)

  return (
    <div className={styles.dialogBackdrop}>
      <form
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-title"
        onSubmit={(event) => {
          event.preventDefault()
          setBusy(true)
          void window.api.cards
            .update({
              id: card.id,
              patch: {
                folder_id: folderId,
                position: position.trim() === '' ? null : position.trim()
              }
            })
            .then((result) => {
              unwrap(result)
              onSaved()
            })
            .catch((err: unknown) => onError(errorMessage(err)))
            .finally(() => setBusy(false))
        }}
      >
        <h2 id="location-title" className={styles.dialogTitle}>
          Ubicación de «{card.name}»
        </h2>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Carpeta</span>
          <FolderPicker folders={folders} value={folderId} disabled={busy} onChange={setFolderId} />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Posición</span>
          <input
            className={styles.dialogInput}
            value={position}
            disabled={busy}
            onChange={(event) => setPosition(event.target.value)}
          />
        </label>
        <div className={styles.dialogActions}>
          <Button type="submit" disabled={busy}>
            Guardar
          </Button>
          <Button variant="secondary" disabled={busy} onClick={onCancel}>
            Cancelar
          </Button>
        </div>
      </form>
    </div>
  )
}

function BulkMoveDialog({
  count,
  folders,
  onCancel,
  onConfirm
}: {
  count: number
  folders: readonly Folder[]
  onCancel: () => void
  onConfirm: (folderId: number | null, position: string | null | undefined) => Promise<void>
}) {
  const [folderId, setFolderId] = useState<number | null>(null)
  const [position, setPosition] = useState('')
  const [overridePosition, setOverridePosition] = useState(false)
  const [busy, setBusy] = useState(false)

  return (
    <div className={styles.dialogBackdrop}>
      <form
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-title"
        onSubmit={(event) => {
          event.preventDefault()
          setBusy(true)
          const nextPosition = overridePosition
            ? position.trim() === ''
              ? null
              : position.trim()
            : undefined
          void onConfirm(folderId, nextPosition).finally(() => setBusy(false))
        }}
      >
        <h2 id="bulk-title" className={styles.dialogTitle}>
          Mover {count} {count === 1 ? 'tarjeta' : 'tarjetas'}
        </h2>
        <p className={styles.hint}>
          Se moverán {count} carta{count === 1 ? '' : 's'} a la carpeta elegida. Las cartas idénticas
          en el mismo sitio se fusionarán sumando cantidades.
        </p>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Carpeta destino</span>
          <FolderPicker
            folders={folders}
            value={folderId}
            disabled={busy}
            onChange={setFolderId}
          />
        </label>
        <label className={styles.checkLabel}>
          <input
            type="checkbox"
            checked={overridePosition}
            disabled={busy}
            onChange={(event) => setOverridePosition(event.target.checked)}
          />
          Asignar la misma posición a todas
        </label>
        {overridePosition ? (
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Posición compartida</span>
            <input
              className={styles.dialogInput}
              value={position}
              disabled={busy}
              placeholder="Vacío para quitar la posición"
              onChange={(event) => setPosition(event.target.value)}
            />
          </label>
        ) : (
          <p className={styles.hint}>Si dejas la posición sin cambiar, cada carta conserva la suya.</p>
        )}
        <div className={styles.dialogActions}>
          <Button type="submit" disabled={busy}>
            Confirmar movimiento
          </Button>
          <Button variant="secondary" disabled={busy} onClick={onCancel}>
            Cancelar
          </Button>
        </div>
      </form>
    </div>
  )
}
