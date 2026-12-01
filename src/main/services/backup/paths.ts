import type { Folder } from '../../../shared/schemas'

/** Builds `Parent/Child` paths keyed by folder id. Escapes nothing; `/` in names is rare and literal. */
export function folderPathMap(folders: Folder[]): Map<number, string> {
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  const cache = new Map<number, string>()

  const pathFor = (id: number): string => {
    const cached = cache.get(id)
    if (cached !== undefined) return cached
    const folder = byId.get(id)
    if (!folder) return ''
    const parentPath = folder.parent_id !== null ? pathFor(folder.parent_id) : ''
    const path = parentPath ? `${parentPath}/${folder.name}` : folder.name
    cache.set(id, path)
    return path
  }

  for (const folder of folders) pathFor(folder.id)
  return cache
}

/** Parent-before-child order for creating folders from a backup document. */
export function sortFoldersParentFirst<T extends { id: number; parent_id: number | null }>(
  folders: T[]
): T[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  const visiting = new Set<number>()
  const done = new Set<number>()
  const ordered: T[] = []

  const visit = (id: number): void => {
    if (done.has(id) || visiting.has(id)) return
    const folder = byId.get(id)
    if (!folder) return
    visiting.add(id)
    if (folder.parent_id !== null) visit(folder.parent_id)
    visiting.delete(id)
    done.add(id)
    ordered.push(folder)
  }

  for (const folder of folders) visit(folder.id)
  return ordered
}

export function suggestedBackupName(extension: 'csv' | 'json', now = new Date()): string {
  const y = now.getUTCFullYear()
  const m = String(now.getUTCMonth() + 1).padStart(2, '0')
  const d = String(now.getUTCDate()).padStart(2, '0')
  return `card-inventory-${y}${m}${d}.${extension}`
}
