import type { Folder } from '@shared/schemas'

export interface FolderTreeNode {
  folder: Folder
  children: FolderTreeNode[]
}

/**
 * Rebuilds a forest from the flat folder list. Folders whose parent is missing are treated
 * as roots so a partial or inconsistent list still renders.
 */
export function buildFolderTree(folders: readonly Folder[]): FolderTreeNode[] {
  const nodes = new Map<number, FolderTreeNode>()
  for (const folder of folders) {
    nodes.set(folder.id, { folder, children: [] })
  }

  const roots: FolderTreeNode[] = []
  for (const folder of folders) {
    const node = nodes.get(folder.id)!
    if (folder.parent_id !== null && nodes.has(folder.parent_id)) {
      nodes.get(folder.parent_id)!.children.push(node)
    } else {
      roots.push(node)
    }
  }

  const byName = (a: FolderTreeNode, b: FolderTreeNode) =>
    a.folder.name.localeCompare(b.folder.name, 'es', { sensitivity: 'base' })

  const sortRecursive = (list: FolderTreeNode[]) => {
    list.sort(byName)
    for (const child of list) sortRecursive(child.children)
  }
  sortRecursive(roots)
  return roots
}
