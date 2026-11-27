import { PROVIDER_LABELS } from '@shared/schemas'
import type { ProviderId } from '@shared/schemas'
import type { Failure } from './scanFlow'

export interface FailureView {
  title: string
  body: string
  hint: string | null
  showSettingsLink: boolean
}

function providerOf(failure: Failure, fallback: ProviderId): ProviderId {
  return failure.details?.provider ?? fallback
}

/**
 * Screen text for a failed identification. The body is the Spanish message main already wrote
 * (it names the provider and, for rate limits, the wait), so the renderer only adds a title,
 * the link to Ajustes and the "switch provider" hint.
 */
export function describeFailure(
  failure: Failure,
  context: { activeProvider: ProviderId; otherProviderHasKey: boolean }
): FailureView {
  const provider = providerOf(failure, context.activeProvider)
  const name = PROVIDER_LABELS[provider]
  const base = { body: failure.message, hint: null, showSettingsLink: false }

  switch (failure.code) {
    case 'no_api_key':
      return {
        ...base,
        title: `Falta la clave de ${name}`,
        showSettingsLink: true,
        hint: context.otherProviderHasKey
          ? `Puedes agregar la clave de ${name} o cambiar de proveedor en Ajustes.`
          : null
      }
    case 'auth_failed':
      return { ...base, title: `${name} rechazó la clave`, showSettingsLink: true }
    case 'model_not_found':
      return { ...base, title: 'Modelo no encontrado', showSettingsLink: true }
    case 'network':
      return { ...base, title: 'Sin conexión' }
    case 'timeout':
      return { ...base, title: 'Tiempo de espera agotado' }
    case 'rate_limited':
      return { ...base, title: 'Demasiadas solicitudes' }
    case 'quota_exceeded':
      return { ...base, title: 'Sin crédito o cuota' }
    case 'invalid_response':
      return { ...base, title: 'Respuesta no válida' }
    case 'unavailable':
      return { ...base, title: `${name} no está disponible por ahora` }
    case 'cancelled':
      return { ...base, title: 'Identificación cancelada' }
    default:
      return { ...base, title: 'No se pudo identificar la carta' }
  }
}

export function describeNotRecognized(
  status: 'not_a_card' | 'unreadable',
  reason: string | null
): { title: string; body: string } {
  if (status === 'not_a_card') {
    return {
      title: 'No se reconoció una carta',
      body:
        reason ??
        'La imagen no muestra una carta de colección. Prueba de nuevo o escribe los datos a mano.'
    }
  }
  return {
    title: 'No se pudo leer la carta',
    body:
      (reason ? `${reason} ` : '') +
      'Prueba con mejor iluminación, sin reflejos y con la carta completa dentro del encuadre.'
  }
}
