import type { Folder } from '@shared/schemas'

/** Builds "Binder > Página 1" style labels from the flat folder list. */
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
