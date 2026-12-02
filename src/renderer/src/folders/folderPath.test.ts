import { describe, expect, it } from 'vitest'
import type { Folder } from '@shared/schemas'
import { buildFolderPaths, folderOptions, folderSubtreeIdSet } from './folderPath'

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

describe('buildFolderPaths', () => {
  it('joins ancestors with a path separator', () => {
    const folders = [folder(1, 'Binder'), folder(2, 'Página 1', 1)]
    expect(buildFolderPaths(folders).get(2)).toBe('Binder › Página 1')
  })
})

describe('folderOptions', () => {
  it('sorts by label and can exclude a subtree', () => {
    const folders = [
      folder(1, 'Zebra'),
      folder(2, 'Árbol'),
      folder(3, 'Hija', 2)
    ]
    expect(folderOptions(folders).map((o) => o.label)).toEqual([
      'Árbol',
      'Árbol › Hija',
      'Zebra'
    ])
    const exclude = folderSubtreeIdSet(folders, 2)
    expect(folderOptions(folders, exclude).map((o) => o.id)).toEqual([1])
  })

  it('returns an empty list when there are no folders', () => {
    expect(folderOptions([])).toEqual([])
  })
})

describe('folderSubtreeIdSet', () => {
  it('includes self and descendants', () => {
    const folders = [folder(1, 'A'), folder(2, 'B', 1), folder(3, 'C', 2), folder(4, 'D')]
    expect([...folderSubtreeIdSet(folders, 1)].sort()).toEqual([1, 2, 3])
  })
})
