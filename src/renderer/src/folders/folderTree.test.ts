import { describe, expect, it } from 'vitest'
import type { Folder } from '@shared/schemas'
import { buildFolderTree } from './folderTree'

const folder = (
  id: number,
  name: string,
  parent_id: number | null = null
): Folder => ({
  id,
  name,
  place: null,
  parent_id,
  created_at: '2026-01-01T00:00:00.000Z'
})

describe('buildFolderTree', () => {
  it('builds nested roots sorted by name', () => {
    const tree = buildFolderTree([
      folder(1, 'Binder'),
      folder(2, 'Página 2', 1),
      folder(3, 'Página 1', 1),
      folder(4, 'Caja')
    ])
    expect(tree.map((n) => n.folder.name)).toEqual(['Binder', 'Caja'])
    expect(tree[0]!.children.map((n) => n.folder.name)).toEqual(['Página 1', 'Página 2'])
  })

  it('treats missing parents as roots', () => {
    const tree = buildFolderTree([folder(2, 'Huérfana', 99)])
    expect(tree).toHaveLength(1)
    expect(tree[0]!.folder.name).toBe('Huérfana')
  })
})
