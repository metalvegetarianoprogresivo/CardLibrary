import { safeStorage } from 'electron'
import type { Cipher } from './store'

/** Cipher backed by Electron safeStorage. Refuses weak Linux fallbacks instead of using them. */
export function createSafeStorageCipher(): Cipher {
  return {
    unavailableReason() {
      if (!safeStorage.isEncryptionAvailable()) {
        return 'El almacenamiento seguro del sistema no está disponible, así que la clave no se guardará. En Linux instala y desbloquea un llavero (por ejemplo GNOME Keyring o KWallet).'
      }
      if (
        process.platform === 'linux' &&
        safeStorage.getSelectedStorageBackend() === 'basic_text'
      ) {
        return 'No se encontró un llavero del sistema y guardar la clave sin cifrar no es seguro. Instala y desbloquea GNOME Keyring o KWallet e inténtalo de nuevo.'
      }
      return null
    },
    encrypt: (plain) => safeStorage.encryptString(plain),
    decrypt: (encrypted) => safeStorage.decryptString(encrypted)
  }
}
