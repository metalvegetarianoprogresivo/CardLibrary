import type { CameraPlatform } from '@shared/schemas'

export type CameraIssueKind =
  'os-denied' | 'blocked' | 'busy' | 'no-camera' | 'unplugged' | 'unknown'

export interface CameraIssue {
  kind: CameraIssueKind
}

function errorName(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'name' in error) {
    return String((error as { name: unknown }).name)
  }
  return ''
}

/** Maps the error thrown by getUserMedia to the situation the user has to resolve. */
export function classifyCameraError(error: unknown): CameraIssue {
  switch (errorName(error)) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return { kind: 'blocked' }
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return { kind: 'no-camera' }
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return { kind: 'busy' }
    default:
      return { kind: 'unknown' }
  }
}

export interface IssueMessage {
  title: string
  body: string
  steps?: string[]
}

/** Spanish copy for each situation, specific to the operating system when it matters. */
export function describeCameraIssue(issue: CameraIssue, platform: CameraPlatform): IssueMessage {
  switch (issue.kind) {
    case 'os-denied':
      return {
        title: 'La app no tiene permiso para usar la cámara',
        body: 'macOS bloqueó el acceso a la cámara. Actívalo manualmente y vuelve a intentarlo.',
        steps: [
          'Abre Configuración del Sistema.',
          'Entra en Privacidad y seguridad > Cámara.',
          'Activa el interruptor de Card Inventory (en desarrollo puede aparecer como Electron o tu terminal).',
          'Vuelve aquí y pulsa Reintentar. Si macOS lo pide, reinicia la app.'
        ]
      }
    case 'blocked':
      if (platform === 'win32') {
        return {
          title: 'Windows bloqueó el acceso a la cámara',
          body: 'La configuración de privacidad de Windows no permite que las aplicaciones de escritorio usen la cámara.',
          steps: [
            'Abre Configuración > Privacidad > Cámara.',
            'Activa “Acceso a la cámara” y “Permitir que las aplicaciones de escritorio accedan a la cámara”.',
            'Vuelve aquí y pulsa Reintentar.'
          ]
        }
      }
      if (platform === 'darwin') {
        return describeCameraIssue({ kind: 'os-denied' }, platform)
      }
      return {
        title: 'El sistema no permite usar la cámara',
        body: 'En Linux esto suele deberse a los permisos del dispositivo.',
        steps: [
          'Comprueba que tu usuario pertenece al grupo “video” (comando: groups).',
          'Si no, agrégalo con: sudo usermod -aG video $USER y vuelve a iniciar sesión.',
          'Cierra otras aplicaciones que estén usando la cámara y pulsa Reintentar.'
        ]
      }
    case 'busy':
      return {
        title: 'No se pudo abrir la cámara',
        body:
          platform === 'win32'
            ? 'Otra aplicación puede estar usando la cámara, o Windows la bloquea. Ciérrala o revisa Configuración > Privacidad > Cámara.'
            : platform === 'darwin'
              ? 'Otra aplicación puede estar usando la cámara. Ciérrala y pulsa Reintentar.'
              : 'La cámara está en uso por otra aplicación o no tienes permisos sobre el dispositivo (grupo “video”).'
      }
    case 'no-camera':
      return {
        title: 'No se encontró ninguna cámara',
        body: 'Conecta una cámara (integrada, USB o de documentos) y aparecerá automáticamente.'
      }
    case 'unplugged':
      return {
        title: 'La cámara se desconectó',
        body: 'Se detuvo la vista previa. Elige otra cámara de la lista o vuelve a conectarla.'
      }
    case 'unknown':
      return {
        title: 'No se pudo iniciar la cámara',
        body: 'Ocurrió un error inesperado al abrir la cámara. Pulsa Reintentar o elige otra cámara.'
      }
  }
}
