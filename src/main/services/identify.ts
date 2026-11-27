import type { IdentifyResult } from '../../shared/identify'
import { AppError } from '../../shared/result'
import type { ErrorCode, ErrorDetails } from '../../shared/result'
import { PROVIDER_LABELS } from '../../shared/schemas'
import type { ProviderId, TestConnectionResult } from '../../shared/schemas'
import type { ProviderConfig } from '../settings/store'
import { assertJpeg } from './image-prep'
import type { ImagePreparer } from './image-prep'
import { normalizeReply } from './normalize'
import { OVERALL_DEADLINE_MS } from './providers/types'
import type {
  IdentifyProvider,
  ProviderFactory,
  ProviderFailure,
  ProviderOptions
} from './providers/types'

export interface IdentifyDependencies {
  settings: { readProviderConfig(provider?: ProviderId): ProviderConfig }
  preparer: ImagePreparer
  factories: Record<ProviderId, ProviderFactory>
  providerOptions: ProviderOptions
  /** Receives only provider, failure category and HTTP status; never keys or image data. */
  log?: (line: string) => void
  deadlineMs?: number
}

export interface IdentifyService {
  identifyCard(request: { requestId: string; image: Uint8Array }): Promise<IdentifyResult>
  /** Aborts the request in flight, if any. An unknown id is a no-op. */
  cancel(requestId: string): void
  testConnection(provider: ProviderId): Promise<TestConnectionResult>
}

const DEADLINE = Symbol('deadline')

function formatWait(seconds: number): string {
  if (seconds < 60) return `${seconds} s`
  return `${Math.ceil(seconds / 60)} min`
}

/** One table of Spanish messages for every provider; the provider name is interpolated. */
export function failureMessage(
  code: ErrorCode,
  provider: ProviderId,
  extra: { model?: string; retryAfterSeconds?: number } = {}
): string {
  const name = PROVIDER_LABELS[provider]
  switch (code) {
    case 'no_api_key':
      return `Falta la clave de ${name}. Agrégala en Ajustes para identificar cartas.`
    case 'auth_failed':
      return `${name} rechazó la clave de API. Revisa la clave de ${name} en Ajustes.`
    case 'network':
      return `No hay conexión con ${name}. Revisa tu internet e inténtalo de nuevo.`
    case 'timeout':
      return `${name} tardó demasiado en responder. Inténtalo de nuevo.`
    case 'rate_limited':
      return extra.retryAfterSeconds !== undefined
        ? `${name} está limitando las solicitudes. Espera ${formatWait(extra.retryAfterSeconds)} e inténtalo de nuevo.`
        : `${name} está limitando las solicitudes. Espera un momento e inténtalo de nuevo.`
    case 'quota_exceeded':
      return `Tu cuenta de ${name} no tiene crédito o cuota disponible. Revisa la facturación con ${name}.`
    case 'model_not_found':
      return `${name} no encontró el modelo${extra.model ? ` «${extra.model}»` : ''}. Revisa el modelo de ${name} en Ajustes.`
    case 'unavailable':
      return `${name} tiene un problema temporal. Inténtalo de nuevo en unos minutos.`
    case 'invalid_response':
      return `${name} devolvió una respuesta que no se pudo leer. Inténtalo de nuevo.`
    case 'cancelled':
      return 'Identificación cancelada.'
    default:
      return `${name} no aceptó la solicitud. Revisa el modelo configurado en Ajustes e inténtalo de nuevo.`
  }
}

export function createIdentifyService(deps: IdentifyDependencies): IdentifyService {
  const { settings, preparer, factories, providerOptions } = deps
  const deadlineMs = deps.deadlineMs ?? OVERALL_DEADLINE_MS
  const log = deps.log ?? ((line: string) => console.warn(line))
  const inFlight = new Map<string, AbortController>()

  function logFailure(provider: ProviderId, failure: ProviderFailure): void {
    const status = failure.httpStatus === undefined ? '' : ` status=${failure.httpStatus}`
    log(`[identify] provider=${provider} category=${failure.code}${status}`)
  }

  function toAppError(provider: ProviderId, failure: ProviderFailure, model: string): AppError {
    const details: ErrorDetails = { provider }
    if (failure.retryAfterSeconds !== undefined)
      details.retryAfterSeconds = failure.retryAfterSeconds
    const message = failureMessage(failure.code, provider, {
      model,
      ...(failure.retryAfterSeconds === undefined
        ? {}
        : { retryAfterSeconds: failure.retryAfterSeconds })
    })
    return new AppError(failure.code, message, details)
  }

  function requireKey(requested?: ProviderId): ProviderConfig & { apiKey: string } {
    const config = settings.readProviderConfig(requested)
    if (config.apiKey === null) {
      throw new AppError('no_api_key', failureMessage('no_api_key', config.provider), {
        provider: config.provider
      })
    }
    return { ...config, apiKey: config.apiKey }
  }

  /** Runs one provider call under the shared deadline and the caller's cancellation. */
  async function run<T>(
    controller: AbortController,
    provider: IdentifyProvider,
    model: string,
    work: (signal: AbortSignal) => Promise<T>
  ): Promise<T> {
    const timer = setTimeout(() => controller.abort(DEADLINE), deadlineMs)
    // Settle on abort even if an adapter never rejects, so a request can never outlive its deadline
    // or its cancellation, and a late result is dropped.
    const aborted = new Promise<never>((_resolve, reject) => {
      controller.signal.addEventListener('abort', () => reject(new Error('aborted')), {
        once: true
      })
    })
    aborted.catch(() => undefined)
    try {
      const value = await Promise.race([work(controller.signal), aborted])
      if (controller.signal.aborted) throw new Error('aborted')
      return value
    } catch (error) {
      let failure: ProviderFailure
      if (controller.signal.aborted) {
        failure = { code: controller.signal.reason === DEADLINE ? 'timeout' : 'cancelled' }
      } else {
        failure = provider.classify(error)
      }
      logFailure(provider.id, failure)
      throw toAppError(provider.id, failure, model)
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    async identifyCard({ requestId, image }) {
      assertJpeg(image)
      const config = requireKey()
      if (inFlight.has(requestId)) {
        throw new AppError(
          'validation',
          'Ya hay una identificación en curso con ese identificador.'
        )
      }

      let prepared
      try {
        prepared = preparer.prepare(image)
      } catch (error) {
        if (error instanceof AppError) throw error
        throw new AppError('validation', 'No se pudo leer la imagen.')
      }

      const provider = factories[config.provider](config.apiKey, providerOptions)
      const controller = new AbortController()
      inFlight.set(requestId, controller)
      try {
        return await run(controller, provider, config.model, async (signal) => {
          const raw = await provider.extract({ image: prepared, model: config.model, signal })
          return normalizeReply(raw, config.provider, config.model)
        })
      } finally {
        inFlight.delete(requestId)
      }
    },

    cancel(requestId) {
      inFlight.get(requestId)?.abort()
    },

    async testConnection(providerId) {
      const config = requireKey(providerId)
      const provider = factories[providerId](config.apiKey, providerOptions)
      const controller = new AbortController()
      await run(controller, provider, config.model, (signal) =>
        provider.testConnection({ model: config.model, signal })
      )
      return { provider: providerId, model: config.model }
    }
  }
}
