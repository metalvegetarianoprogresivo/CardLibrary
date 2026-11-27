import { AppError } from '../../shared/result'
import { CardCreateInputSchema, CardListInputSchema } from '../../shared/schemas'
import type {
  Card,
  CardCreateInput,
  CardCreateRequest,
  CardListRequest,
  CardUpdatePatch
} from '../../shared/schemas'
import type { Db } from './database'
import { folderSubtreeIds } from './folders'
import type { ImageStore } from './images'
import { buildFtsQuery } from './search'

const EDITABLE_COLUMNS = [
  'game',
  'name',
  'name_en',
  'set_name',
  'set_code',
  'number',
  'rarity',
  'type',
  'lang',
  'finish',
  'condition',
  'qty',
  'folder_id',
  'position',
  'image_path',
  'official_image_url',
  'external_id',
  'price_ref',
  'price_currency',
  'price_updated_at',
  'notes'
] as const satisfies readonly (keyof Card)[]

const SELECT_CARD = `SELECT * FROM cards`

function nowIso(): string {
  return new Date().toISOString()
}

function assertFolderExists(db: Db, folderId: number | null): void {
  if (folderId === null) return
  const exists = db.prepare('SELECT 1 FROM folders WHERE id = ?').get(folderId)
  if (!exists) throw new AppError('invalid_reference', 'La carpeta indicada no existe.')
}

export function getCard(db: Db, id: number): Card {
  const row = db.prepare(`${SELECT_CARD} WHERE id = ?`).get(id) as Card | undefined
  if (!row) throw new AppError('not_found', 'La tarjeta no existe.')
  return row
}

/**
 * Creates a card, or adds to the quantity of an identical one. `IS` is SQLite's null-safe
 * equality, so two cards without set, number or position compare as equal.
 */
export function createCard(db: Db, request: CardCreateRequest): Card {
  const input: CardCreateInput = CardCreateInputSchema.parse(request)

  const run = db.transaction(() => {
    assertFolderExists(db, input.folder_id)

    const identical = db
      .prepare(
        `SELECT id FROM cards
         WHERE game = @game AND name = @name AND set_name IS @set_name AND set_code IS @set_code
           AND number IS @number AND lang IS @lang AND finish = @finish
           AND condition = @condition AND folder_id IS @folder_id AND position IS @position
         ORDER BY id LIMIT 1`
      )
      .get(input) as { id: number } | undefined

    if (identical) {
      db.prepare('UPDATE cards SET qty = qty + ?, updated_at = ? WHERE id = ?').run(
        input.qty,
        nowIso(),
        identical.id
      )
      return getCard(db, identical.id)
    }

    const timestamp = nowIso()
    const columns = [...EDITABLE_COLUMNS, 'created_at', 'updated_at']
    const info = db
      .prepare(
        `INSERT INTO cards (${columns.join(', ')}) VALUES (${columns.map((c) => `@${c}`).join(', ')})`
      )
      .run({ ...input, created_at: timestamp, updated_at: timestamp })
    return getCard(db, Number(info.lastInsertRowid))
  })
  return run()
}

export function updateCard(db: Db, id: number, patch: CardUpdatePatch): Card {
  const run = db.transaction(() => {
    const current = getCard(db, id)
    const editable = Object.fromEntries(EDITABLE_COLUMNS.map((column) => [column, current[column]]))
    const next: CardCreateInput = CardCreateInputSchema.parse({ ...editable, ...patch })
    assertFolderExists(db, next.folder_id)

    const assignments = EDITABLE_COLUMNS.map((column) => `${column} = @${column}`).join(', ')
    db.prepare(`UPDATE cards SET ${assignments}, updated_at = @updated_at WHERE id = @id`).run({
      ...next,
      id,
      updated_at: nowIso()
    })
    return getCard(db, id)
  })
  return run()
}

export function deleteCard(db: Db, id: number, images?: ImageStore): void {
  const run = db.transaction(() => {
    const card = getCard(db, id)
    db.prepare('DELETE FROM cards WHERE id = ?').run(id)
    if (card.image_path && images) {
      const stillUsed = db
        .prepare('SELECT 1 FROM cards WHERE image_path = ? LIMIT 1')
        .get(card.image_path)
      if (!stillUsed) images.delete(card.image_path)
    }
  })
  run()
}

const ORDER_BY = {
  name: 'fold(c.name)',
  set: 'fold(c.set_name)',
  number: 'CAST(c.number AS INTEGER), fold(c.number)',
  rarity: 'fold(c.rarity)',
  created_at: 'c.created_at'
} as const

/**
 * Lists cards, optionally restricted by game, folder (with descendants) and free text. Text
 * search uses the FTS index; an empty or symbol-only query lists everything.
 */
export function listCards(db: Db, request: CardListRequest = {}): Card[] {
  const input = CardListInputSchema.parse(request)
  const where: string[] = []
  const params: (string | number)[] = []

  const match = buildFtsQuery(input.query ?? '')
  if (match) {
    where.push('c.id IN (SELECT rowid FROM cards_fts WHERE cards_fts MATCH ?)')
    params.push(match)
  }
  if (input.game) {
    where.push('c.game = ?')
    params.push(input.game)
  }
  if (input.folder_id !== undefined) {
    const ids = input.include_descendants
      ? folderSubtreeIds(db, input.folder_id)
      : [input.folder_id]
    if (ids.length === 0) return []
    where.push(`c.folder_id IN (${ids.map(() => '?').join(', ')})`)
    params.push(...ids)
  }

  const direction = input.sort_dir === 'desc' ? 'DESC' : 'ASC'
  const orderBy = ORDER_BY[input.sort_by]
    .split(', ')
    .map((expression) => `${expression} ${direction}`)
    .join(', ')

  const sql = `SELECT c.* FROM cards c
    ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY ${orderBy}, c.id ASC`
  return db.prepare(sql).all(...params) as Card[]
}

export function searchCards(db: Db, request: CardListRequest & { query: string }): Card[] {
  return listCards(db, request)
}
