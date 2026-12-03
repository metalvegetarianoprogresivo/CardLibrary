import { dialog } from 'electron'
import type { UpdaterDialog } from './service'

/** Native Spanish prompts for background update discovery. */
export function createUpdaterDialogs(): UpdaterDialog {
  return {
    async showUpdateAvailable(version) {
      await dialog.showMessageBox({
        type: 'info',
        buttons: ['Entendido'],
        defaultId: 0,
        title: 'Actualización disponible',
        message: `Hay una nueva versión (${version}).`,
        detail:
          'Se está descargando en segundo plano. Te avisaremos cuando esté lista para instalar.'
      })
      return 'download'
    },
    async showUpdateDownloaded(version) {
      const result = await dialog.showMessageBox({
        type: 'info',
        buttons: ['Reiniciar e instalar', 'Más tarde'],
        defaultId: 0,
        cancelId: 1,
        title: 'Actualización lista',
        message: `La versión ${version} ya está descargada.`,
        detail:
          'Reinicia Card Inventory para instalar la actualización. También puedes hacerlo desde Ajustes.'
      })
      return result.response === 0 ? 'install' : 'later'
    }
  }
}
