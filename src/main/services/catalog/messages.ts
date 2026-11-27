import { CATALOG_LABELS } from '../../../shared/catalog'
import type { CatalogSource, VerificationReason } from '../../../shared/catalog'

function formatWait(seconds: number): string {
  if (seconds < 60) return `${seconds} s`
  return `${Math.ceil(seconds / 60)} min`
}

/** Spanish text for an unverified reason. Names the service but never includes response data. */
export function reasonMessage(
  reason: VerificationReason,
  source: CatalogSource | null,
  extra: { retryAfterSeconds?: number } = {}
): string {
  const name = source ? CATALOG_LABELS[source] : 'el catálogo'
  switch (reason) {
    case 'not_found':
      return `No encontramos esta carta en ${name}.`
    case 'unsupported_game':
      return 'Este juego no tiene catálogo de verificación.'
    case 'disabled':
      return 'La verificación está desactivada en Ajustes.'
    case 'network':
      return `No hay conexión con ${name}. Revisa tu internet e inténtalo de nuevo.`
    case 'timeout':
      return `${name} tardó demasiado en responder. Inténtalo de nuevo.`
    case 'rate_limited':
      return extra.retryAfterSeconds === undefined
        ? `${name} está limitando las solicitudes. Espera un momento e inténtalo de nuevo.`
        : `${name} está limitando las solicitudes. Espera ${formatWait(extra.retryAfterSeconds)} e inténtalo de nuevo.`
    case 'service_unavailable':
      return `${name} no está disponible en este momento. Inténtalo más tarde.`
    case 'invalid_response':
      return `${name} devolvió una respuesta que no se pudo leer.`
    case 'cancelled':
      return 'Verificación cancelada.'
  }
}
