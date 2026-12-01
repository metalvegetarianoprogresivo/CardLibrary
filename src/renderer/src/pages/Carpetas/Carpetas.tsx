import type { Folder, FolderStatsEntry } from '@shared/schemas'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { errorMessage, unwrap } from '../../api'
import { Button } from '../../components/Button'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { FolderPicker } from '../../components/FolderPicker'
import { Notice } from '../../components/Notice'
import { PageHeader } from '../../components/PageHeader'
import { folderSubtreeIdSet } from '../../folders/folderPath'
import { buildFolderTree } from '../../folders/folderTree'
import type { FolderTreeNode } from '../../folders/folderTree'
import styles from './Carpetas.module.css'

type DialogState =
  | { kind: 'create'; parentId: number | null }
  | { kind: 'edit'; folder: Folder }
  | { kind: 'move'; folder: Folder }
  | { kind: 'delete'; folder: Folder }

export function Carpetas() {
  const [folders, setFolders] = useState<Folder[]>([])
  const [stats, setStats] = useState<Map<number, FolderStatsEntry>>(new Map())
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [busy, setBusy] = useState(false)

  const applyLists = useCallback((folderList: Folder[], statsList: FolderStatsEntry[]) => {
    setFolders(folderList)
    setStats(new Map(statsList.map((entry) => [entry.id, entry])))
    setExpanded((prev) => {
      if (prev.size > 0) return prev
      return new Set(folderList.filter((f) => f.parent_id === null).map((f) => f.id))
    })
  }, [])

  useEffect(() => {
    let cancelled = false
    Promise.all([window.api.folders.list(), window.api.folders.stats()])
      .then(([folderResult, statsResult]) => {
        if (cancelled) return
        applyLists(unwrap(folderResult), unwrap(statsResult))
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err))
      })
    return () => {
      cancelled = true
    }
  }, [applyLists])

  async function reload() {
    const [folderList, statsList] = await Promise.all([
      window.api.folders.list().then(unwrap),
      window.api.folders.stats().then(unwrap)
    ])
    applyLists(folderList, statsList)
  }

  const tree = useMemo(() => buildFolderTree(folders), [folders])

  async function runMutation(action: () => Promise<void>, success: string) {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await action()
      await reload()
      setDialog(null)
      setNotice(success)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <PageHeader
        title="Carpetas"
        subtitle="Organiza tus tarjetas como están guardadas en la vida real."
      />

      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <div className={styles.toolbar}>
        <Button
          onClick={() => {
            setError(null)
            setDialog({ kind: 'create', parentId: null })
          }}
        >
          Nueva carpeta raíz
        </Button>
      </div>

      {folders.length === 0 ? (
        <Notice title="Sin carpetas">
          Crea la primera carpeta raíz (por ejemplo un binder o una caja). Después podrás añadir
          páginas o divisores dentro.
        </Notice>
      ) : (
        <ul className={styles.tree} aria-label="Árbol de carpetas">
          {tree.map((node) => (
            <TreeNode
              key={node.folder.id}
              node={node}
              depth={0}
              stats={stats}
              expanded={expanded}
              onToggle={(id) => {
                setExpanded((prev) => {
                  const next = new Set(prev)
                  if (next.has(id)) next.delete(id)
                  else next.add(id)
                  return next
                })
              }}
              onCreateChild={(folder) => {
                setError(null)
                setDialog({ kind: 'create', parentId: folder.id })
              }}
              onEdit={(folder) => {
                setError(null)
                setDialog({ kind: 'edit', folder })
              }}
              onMove={(folder) => {
                setError(null)
                setDialog({ kind: 'move', folder })
              }}
              onDelete={(folder) => {
                setError(null)
                setDialog({ kind: 'delete', folder })
              }}
            />
          ))}
        </ul>
      )}

      {dialog?.kind === 'create' || dialog?.kind === 'edit' ? (
        <FolderFormDialog
          title={dialog.kind === 'create' ? 'Nueva carpeta' : 'Editar carpeta'}
          initialName={dialog.kind === 'edit' ? dialog.folder.name : ''}
          initialPlace={dialog.kind === 'edit' ? (dialog.folder.place ?? '') : ''}
          busy={busy}
          onCancel={() => setDialog(null)}
          onSubmit={(name, place) => {
            if (dialog.kind === 'create') {
              void runMutation(
                async () => {
                  unwrap(
                    await window.api.folders.create({
                      name,
                      place: place || null,
                      parent_id: dialog.parentId
                    })
                  )
                },
                'Carpeta creada.'
              )
            } else {
              void runMutation(
                async () => {
                  unwrap(
                    await window.api.folders.update({
                      id: dialog.folder.id,
                      patch: { name, place: place || null }
                    })
                  )
                },
                'Carpeta actualizada.'
              )
            }
          }}
        />
      ) : null}

      {dialog?.kind === 'move' ? (
        <MoveFolderDialog
          folder={dialog.folder}
          folders={folders}
          busy={busy}
          onCancel={() => setDialog(null)}
          onSubmit={(parentId) => {
            void runMutation(
              async () => {
                unwrap(
                  await window.api.folders.update({
                    id: dialog.folder.id,
                    patch: { parent_id: parentId }
                  })
                )
              },
              'Carpeta movida.'
            )
          }}
        />
      ) : null}

      {dialog?.kind === 'delete' ? (
        <ConfirmDialog
          title="Eliminar carpeta"
          message={`¿Eliminar «${dialog.folder.name}»? Solo se puede si no tiene cartas ni subcarpetas.`}
          confirmLabel="Eliminar"
          cancelLabel="Cancelar"
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            void runMutation(async () => {
              unwrap(await window.api.folders.delete({ id: dialog.folder.id }))
            }, 'Carpeta eliminada.')
          }}
        />
      ) : null}
    </section>
  )
}

function TreeNode({
  node,
  depth,
  stats,
  expanded,
  onToggle,
  onCreateChild,
  onEdit,
  onMove,
  onDelete
}: {
  node: FolderTreeNode
  depth: number
  stats: Map<number, FolderStatsEntry>
  expanded: Set<number>
  onToggle: (id: number) => void
  onCreateChild: (folder: Folder) => void
  onEdit: (folder: Folder) => void
  onMove: (folder: Folder) => void
  onDelete: (folder: Folder) => void
}) {
  const { folder, children } = node
  const open = expanded.has(folder.id)
  const entry = stats.get(folder.id)
  const hasChildren = children.length > 0

  return (
    <li className={styles.node}>
      <div className={styles.row} style={{ paddingLeft: `calc(${depth} * var(--space-4) + var(--space-3))` }}>
        {hasChildren ? (
          <button
            type="button"
            className={styles.toggle}
            aria-expanded={open}
            aria-label={open ? 'Contraer' : 'Expandir'}
            onClick={() => onToggle(folder.id)}
          >
            {open ? '▾' : '▸'}
          </button>
        ) : (
          <span className={styles.toggle} aria-hidden>
            ·
          </span>
        )}
        <span className={styles.name}>{folder.name}</span>
        <span className={styles.meta}>
          {entry
            ? `${entry.direct_card_count} carta${entry.direct_card_count === 1 ? '' : 's'} · ${entry.child_folder_count} subcarpeta${entry.child_folder_count === 1 ? '' : 's'}`
            : null}
          {folder.place ? ` · ${folder.place}` : null}
        </span>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => onCreateChild(folder)}>
            Subcarpeta
          </Button>
          <Button variant="secondary" onClick={() => onEdit(folder)}>
            Editar
          </Button>
          <Button variant="secondary" onClick={() => onMove(folder)}>
            Mover
          </Button>
          <Button variant="danger" onClick={() => onDelete(folder)}>
            Eliminar
          </Button>
        </div>
      </div>
      {hasChildren && open ? (
        <ul className={styles.children}>
          {children.map((child) => (
            <TreeNode
              key={child.folder.id}
              node={child}
              depth={depth + 1}
              stats={stats}
              expanded={expanded}
              onToggle={onToggle}
              onCreateChild={onCreateChild}
              onEdit={onEdit}
              onMove={onMove}
              onDelete={onDelete}
            />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

function FolderFormDialog({
  title,
  initialName,
  initialPlace,
  busy,
  onCancel,
  onSubmit
}: {
  title: string
  initialName: string
  initialPlace: string
  busy: boolean
  onCancel: () => void
  onSubmit: (name: string, place: string) => void
}) {
  const [name, setName] = useState(initialName)
  const [place, setPlace] = useState(initialPlace)

  return (
    <div className={styles.dialogBackdrop}>
      <form
        className={styles.dialog}
        aria-modal="true"
        role="dialog"
        aria-labelledby="folder-form-title"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit(name.trim(), place.trim())
        }}
      >
        <h2 id="folder-form-title" className={styles.dialogTitle}>
          {title}
        </h2>
        <label className={styles.field}>
          <span className={styles.label}>Nombre</span>
          <input
            className={styles.input}
            value={name}
            required
            disabled={busy}
            autoFocus
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Lugar físico (opcional)</span>
          <input
            className={styles.input}
            value={place}
            disabled={busy}
            onChange={(event) => setPlace(event.target.value)}
          />
        </label>
        <div className={styles.dialogActions}>
          <Button type="submit" disabled={busy || name.trim() === ''}>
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

function MoveFolderDialog({
  folder,
  folders,
  busy,
  onCancel,
  onSubmit
}: {
  folder: Folder
  folders: readonly Folder[]
  busy: boolean
  onCancel: () => void
  onSubmit: (parentId: number | null) => void
}) {
  const [parentId, setParentId] = useState<number | null>(folder.parent_id)
  const excludeIds = useMemo(() => folderSubtreeIdSet(folders, folder.id), [folders, folder.id])

  return (
    <div className={styles.dialogBackdrop}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="move-title">
        <h2 id="move-title" className={styles.dialogTitle}>
          Mover «{folder.name}»
        </h2>
        <label className={styles.field}>
          <span className={styles.label}>Carpeta padre</span>
          <FolderPicker
            folders={folders}
            value={parentId}
            noneLabel="Raíz (sin padre)"
            excludeIds={excludeIds}
            disabled={busy}
            onChange={setParentId}
          />
        </label>
        <div className={styles.dialogActions}>
          <Button disabled={busy} onClick={() => onSubmit(parentId)}>
            Mover
          </Button>
          <Button variant="secondary" disabled={busy} onClick={onCancel}>
            Cancelar
          </Button>
        </div>
      </div>
    </div>
  )
}
