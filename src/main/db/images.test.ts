import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createCard, deleteCard } from './cards'
import { openDatabase } from './database'
import { createImageStore } from './images'
import type { ImageStore } from './images'

let dir: string
let store: ImageStore

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'card-inventory-images-'))
  store = createImageStore(join(dir, 'images'))
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('image store', () => {
  it('saves a file under the images directory and returns a relative path', () => {
    const relativePath = store.save(Buffer.from('jpeg-bytes'), 'jpg')
    expect(relativePath).toMatch(/^[0-9a-f-]+\.jpg$/)
    expect(relativePath).not.toContain('/')
    expect(readFileSync(join(store.root, relativePath), 'utf8')).toBe('jpeg-bytes')
    expect(store.read(relativePath).toString()).toBe('jpeg-bytes')
  })

  it.each(['../outside.jpg', '../../etc/passwd', 'a/../../outside.jpg', '/etc/passwd', '', '..'])(
    'rejects the path %j',
    (path) => {
      writeFileSync(join(dir, 'outside.jpg'), 'secret')
      expect(() => store.resolve(path)).toThrow(/no válida/)
      expect(() => store.read(path)).toThrow(/no válida/)
      expect(() => store.delete(path)).toThrow(/no válida/)
      expect(existsSync(join(dir, 'outside.jpg'))).toBe(true)
    }
  )

  it('rejects unsafe extensions', () => {
    expect(() => store.save(Buffer.from('x'), '../x')).toThrow(/Extensión/)
  })

  it('deletes the file and reports whether it existed', () => {
    const relativePath = store.save(Buffer.from('x'))
    expect(store.delete(relativePath)).toBe(true)
    expect(store.delete(relativePath)).toBe(false)
  })
})

describe('image lifecycle with cards', () => {
  it('removes the image when its card is deleted', () => {
    const db = openDatabase(':memory:')
    const path = store.save(Buffer.from('x'))
    const card = createCard(db, { game: 'mtg', name: 'Bolt', image_path: path })
    deleteCard(db, card.id, store)
    expect(existsSync(store.resolve(path))).toBe(false)
  })

  it('keeps the image while another card still references it', () => {
    const db = openDatabase(':memory:')
    const path = store.save(Buffer.from('x'))
    const first = createCard(db, { game: 'mtg', name: 'Bolt', image_path: path })
    const second = createCard(db, { game: 'mtg', name: 'Shock', image_path: path })

    deleteCard(db, first.id, store)
    expect(existsSync(store.resolve(path))).toBe(true)
    deleteCard(db, second.id, store)
    expect(existsSync(store.resolve(path))).toBe(false)
  })
})
