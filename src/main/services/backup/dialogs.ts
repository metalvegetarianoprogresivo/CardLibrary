import { basename } from 'node:path'
import { BrowserWindow, dialog } from 'electron'
import { AppError } from '../../../shared/result'

export interface SaveDialogResult {
  canceled: boolean
  filePath?: string
}

export interface OpenDialogResult {
  canceled: boolean
  filePaths: string[]
}

export interface BackupDialogs {
  showSaveDialog(options: {
    title: string
    defaultPath: string
    filters: { name: string; extensions: string[] }[]
  }): Promise<SaveDialogResult>
  showOpenDialog(options: {
    title: string
    filters: { name: string; extensions: string[] }[]
    properties: Array<'openFile'>
  }): Promise<OpenDialogResult>
}

export function createElectronBackupDialogs(): BackupDialogs {
  const parent = (): BrowserWindow | undefined => BrowserWindow.getFocusedWindow() ?? undefined

  return {
    showSaveDialog: async (options) => {
      const win = parent()
      const result = win
        ? await dialog.showSaveDialog(win, options)
        : await dialog.showSaveDialog(options)
      return { canceled: result.canceled, filePath: result.filePath }
    },
    showOpenDialog: async (options) => {
      const win = parent()
      const result = win
        ? await dialog.showOpenDialog(win, options)
        : await dialog.showOpenDialog(options)
      return { canceled: result.canceled, filePaths: result.filePaths }
    }
  }
}

export function requireSavedPath(result: SaveDialogResult): string {
  if (result.canceled || !result.filePath) {
    throw new AppError('cancelled', 'Operación cancelada.')
  }
  return result.filePath
}

export function requireOpenedPath(result: OpenDialogResult): string {
  if (result.canceled || result.filePaths.length === 0) {
    throw new AppError('cancelled', 'Operación cancelada.')
  }
  return result.filePaths[0]!
}

export function displayFileName(filePath: string): string {
  return basename(filePath)
}
