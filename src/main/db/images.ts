import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { AppError } from '../../shared/result'

export interface ImageStore {
  readonly root: string
  save(data: Uint8Array, extension?: string): string
  resolve(relativePath: string): string
  read(relativePath: string): Buffer
  delete(relativePath: string): boolean
}

const SAFE_EXTENSION = /^[a-z0-9]{1,5}$/

/**
 * Stores card images as files under `<root>` and hands out only relative paths. Every path that
 * comes back in (for example from the database) is resolved and checked to stay inside the root.
 */
export function createImageStore(root: string): ImageStore {
  const absoluteRoot = resolve(root)

  function resolveInside(relativePath: string): string {
    if (
      typeof relativePath !== 'string' ||
      relativePath.length === 0 ||
      relativePath.includes('\0') ||
      isAbsolute(relativePath)
    ) {
      throw new AppError('validation', 'Ruta de imagen no válida.')
    }
    const target = resolve(absoluteRoot, relativePath)
    const rel = relative(absoluteRoot, target)
    if (rel === '' || rel.startsWith('..') || isAbsolute(rel) || rel.split(sep).includes('..')) {
      throw new AppError('validation', 'Ruta de imagen no válida.')
    }
    return target
  }

  return {
    root: absoluteRoot,

    save(data, extension = 'jpg') {
      const ext = extension.toLowerCase().replace(/^\./, '')
      if (!SAFE_EXTENSION.test(ext)) {
        throw new AppError('validation', 'Extensión de imagen no válida.')
      }
      mkdirSync(absoluteRoot, { recursive: true })
      const name = `${randomUUID()}.${ext}`
      writeFileSync(join(absoluteRoot, name), data)
      return name
    },

    resolve: resolveInside,

    read(relativePath) {
      return readFileSync(resolveInside(relativePath))
    },

    delete(relativePath) {
      const target = resolveInside(relativePath)
      if (!existsSync(target)) return false
      rmSync(target, { force: true })
      return true
    }
  }
}
