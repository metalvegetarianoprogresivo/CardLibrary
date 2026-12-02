import type { Folder } from '@shared/schemas'

/** Builds "Binder › Página 1" style labels from the flat folder list. */
export function buildFolderPaths(folders: readonly Folder[]): Map<number, string> {
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  const paths = new Map<number, string>()

  for (const folder of folders) {
    const parts: string[] = []
    const seen = new Set<number>()
    let current: Folder | undefined = folder
    while (current && !seen.has(current.id)) {
      seen.add(current.id)
      parts.unshift(current.name)
      current = current.parent_id === null ? undefined : byId.get(current.parent_id)
    }
    paths.set(folder.id, parts.join(' › '))
  }
  return paths
}

/** Ids of `folderId` and every descendant, used to block cycle-forming parent picks. */
export function folderSubtreeIdSet(
  folders: readonly Folder[],
  folderId: number
): Set<number> {
  const childrenByParent = new Map<number | null, number[]>()
  for (const folder of folders) {
    const list = childrenByParent.get(folder.parent_id) ?? []
    list.push(folder.id)
    childrenByParent.set(folder.parent_id, list)
  }
  const result = new Set<number>()
  const stack = [folderId]
  while (stack.length > 0) {
    const id = stack.pop()!
    if (result.has(id)) continue
    result.add(id)
    for (const child of childrenByParent.get(id) ?? []) stack.push(child)
  }
  return result
}

export interface FolderOption {
  id: number
  label: string
}

/** Sorted path-labelled options, optionally excluding a subtree (for reparent). */
export function folderOptions(
  folders: readonly Folder[],
  excludeIds?: ReadonlySet<number>
): FolderOption[] {
  const paths = buildFolderPaths(folders)
  return folders
    .filter((folder) => !excludeIds?.has(folder.id))
    .map((folder) => ({ id: folder.id, label: paths.get(folder.id) ?? folder.name }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es'))
}
