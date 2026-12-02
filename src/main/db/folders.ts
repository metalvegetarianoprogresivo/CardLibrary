import { AppError } from '../../shared/result'
import { FolderCreateInputSchema, FolderUpdatePatchSchema } from '../../shared/schemas'
import type { Folder, FolderCreateInput, FolderStatsEntry } from '../../shared/schemas'
import type { z } from 'zod'
import type { Db } from './database'

type FolderPatch = z.output<typeof FolderUpdatePatchSchema>

const FOLDER_COLUMNS = 'id, name, place, parent_id, created_at'

function nowIso(): string {
  return new Date().toISOString()
}

export function getFolder(db: Db, id: number): Folder {
  const row = db.prepare(`SELECT ${FOLDER_COLUMNS} FROM folders WHERE id = ?`).get(id) as
    Folder | undefined
  if (!row) throw new AppError('not_found', 'La carpeta no existe.')
  return row
}

export function listFolders(db: Db): Folder[] {
  return db
    .prepare(`SELECT ${FOLDER_COLUMNS} FROM folders ORDER BY fold(name), id`)
    .all() as Folder[]
}

function assertParentExists(db: Db, parentId: number): void {
  const exists = db.prepare('SELECT 1 FROM folders WHERE id = ?').get(parentId)
  if (!exists) throw new AppError('invalid_reference', 'La carpeta padre no existe.')
}

export function createFolder(db: Db, input: FolderCreateInput): Folder {
  const data = FolderCreateInputSchema.parse(input)
  if (data.parent_id !== null) assertParentExists(db, data.parent_id)
  const info = db
    .prepare('INSERT INTO folders (name, place, parent_id, created_at) VALUES (?, ?, ?, ?)')
    .run(data.name, data.place, data.parent_id, nowIso())
  return getFolder(db, Number(info.lastInsertRowid))
}

/** Ids of the folder and all its descendants. */
export function folderSubtreeIds(db: Db, id: number): number[] {
  const rows = db
    .prepare(
      `WITH RECURSIVE subtree(id) AS (
         SELECT id FROM folders WHERE id = ?
         UNION ALL
         SELECT f.id FROM folders f JOIN subtree s ON f.parent_id = s.id
       )
       SELECT id FROM subtree`
    )
    .all(id) as { id: number }[]
  return rows.map((row) => row.id)
}

export function updateFolder(db: Db, id: number, patch: FolderPatch): Folder {
  const current = getFolder(db, id)
  const data = FolderUpdatePatchSchema.parse(patch)

  const update = db.transaction(() => {
    if (data.parent_id !== undefined && data.parent_id !== null) {
      if (data.parent_id === id) {
        throw new AppError('cycle', 'Una carpeta no puede ser su propia carpeta padre.')
      }
      assertParentExists(db, data.parent_id)
      if (folderSubtreeIds(db, id).includes(data.parent_id)) {
        throw new AppError(
          'cycle',
          'No se puede mover una carpeta dentro de una de sus subcarpetas.'
        )
      }
    }

    const next = {
      name: data.name ?? current.name,
      place: data.place !== undefined ? data.place : current.place,
      parent_id: data.parent_id !== undefined ? data.parent_id : current.parent_id
    }
    db.prepare('UPDATE folders SET name = ?, place = ?, parent_id = ? WHERE id = ?').run(
      next.name,
      next.place,
      next.parent_id,
      id
    )
    return getFolder(db, id)
  })
  return update()
}

export function deleteFolder(db: Db, id: number): void {
  getFolder(db, id)
  const children = db.prepare('SELECT COUNT(*) AS n FROM folders WHERE parent_id = ?').get(id) as {
    n: number
  }
  const cards = db.prepare('SELECT COUNT(*) AS n FROM cards WHERE folder_id = ?').get(id) as {
    n: number
  }
  if (children.n > 0 || cards.n > 0) {
    throw new AppError('not_empty', 'La carpeta no está vacía: contiene tarjetas o subcarpetas.')
  }
  db.prepare('DELETE FROM folders WHERE id = ?').run(id)
}

/** Direct card count and child-folder count for every folder (zeros when empty). */
export function folderStats(db: Db): FolderStatsEntry[] {
  return db
    .prepare(
      `SELECT f.id AS id,
              COALESCE(c.n, 0) AS direct_card_count,
              COALESCE(ch.n, 0) AS child_folder_count
       FROM folders f
       LEFT JOIN (
         SELECT folder_id AS id, COUNT(*) AS n FROM cards WHERE folder_id IS NOT NULL GROUP BY folder_id
       ) c ON c.id = f.id
       LEFT JOIN (
         SELECT parent_id AS id, COUNT(*) AS n FROM folders WHERE parent_id IS NOT NULL GROUP BY parent_id
       ) ch ON ch.id = f.id
       ORDER BY f.id`
    )
    .all() as FolderStatsEntry[]
}
