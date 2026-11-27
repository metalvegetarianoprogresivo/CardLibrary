import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../db/database'
import type { Db } from '../db/database'
import { createFolder } from '../db/folders'
import { createImageStore } from '../db/images'
import type { ImageStore } from '../db/images'
import { saveScannedCard } from './save-scan'

let dir: string
let db: Db
let images: ImageStore
const jpeg = (marker = 1) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, marker])
const files = () => readdirSync(images.root)
const card = { game: 'mtg', name: 'Lightning Bolt', set_code: 'M11', number: '149' } as const
const count = () => (db.prepare('SELECT COUNT(*) AS n FROM cards').get() as { n: number }).n

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'card-inventory-save-'))
  db = openDatabase(':memory:')
  images = createImageStore(join(dir, 'images'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

const save = (overrides: Record<string, unknown> = {}, image = jpeg()) =>
  saveScannedCard({ db, images }, { card: { ...card, ...overrides } as never, image })

describe('saveScannedCard', () => {
  it('stores the image under a main-chosen relative name and links it to a new card', () => {
    const result = save()
    expect(result.merged).toBe(false)
    expect(result.card.image_path).toMatch(/^[0-9a-f-]+\.jpg$/)
    expect(result.card.image_path).not.toContain('/')
    expect(files()).toEqual([result.card.image_path])
    expect([...images.read(result.card.image_path!)]).toEqual([...jpeg()])
  })

  it('merges an identical card that has an image, keeping the old file and dropping the new one', () => {
    const first = save({ qty: 2 })
    const second = save({ qty: 1 }, jpeg(2))
    expect(second.merged).toBe(true)
    expect(second.card).toMatchObject({
      id: first.card.id,
      qty: 3,
      image_path: first.card.image_path
    })
    expect(files()).toEqual([first.card.image_path])
    expect(count()).toBe(1)
  })

  it('merges into a card without an image and keeps the new file', () => {
    db.prepare(
      "INSERT INTO cards (game, name, set_code, number, finish, condition, qty, created_at, updated_at) VALUES ('mtg','Lightning Bolt','M11','149','Normal','NM',1,'t','t')"
    ).run()
    const result = save()
    expect(result.merged).toBe(true)
    expect(result.card.qty).toBe(2)
    expect(result.card.image_path).not.toBeNull()
    expect(files()).toEqual([result.card.image_path])
  })

  it('saves the chosen folder and position', () => {
    const folder = createFolder(db, { name: 'Binder', place: null, parent_id: null })
    expect(save({ folder_id: folder.id, position: 'Página 3' }).card).toMatchObject({
      folder_id: folder.id,
      position: 'Página 3'
    })
  })

  it('leaves no file behind when the folder does not exist', () => {
    expect(() => save({ folder_id: 99 })).toThrowError(
      expect.objectContaining({ code: 'invalid_reference' })
    )
    expect(files()).toEqual([])
    expect(count()).toBe(0)
  })

  it('leaves no file behind when the database fails', () => {
    db.exec('DROP TABLE cards')
    expect(() => save()).toThrow()
    expect(files()).toEqual([])
  })

  it('leaves no file behind when the fields are invalid', () => {
    expect(() => save({ name: '   ' })).toThrow()
    expect(files()).toEqual([])
  })

  it.each([
    ['PNG bytes', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1])],
    ['empty data', new Uint8Array(0)]
  ])('rejects %s without writing anything', (_label, image) => {
    expect(() => save({}, image)).toThrowError(expect.objectContaining({ code: 'validation' }))
    expect(existsSync(images.root) ? files() : []).toEqual([])
    expect(count()).toBe(0)
  })
})
