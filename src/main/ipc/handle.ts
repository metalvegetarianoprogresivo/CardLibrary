import type { z } from 'zod'
import { AppError, fail, ok } from '../../shared/result'
import type { Result } from '../../shared/result'

export interface IpcEventLike {
  senderFrame?: { url: string } | null
}

export interface IpcRegistrar {
  handle(channel: string, listener: (event: IpcEventLike, payload: unknown) => unknown): void
}

export interface HandleOptions {
  /** Decides whether the frame that sent the message belongs to the app. */
  isTrustedSender?: (event: IpcEventLike) => boolean
  logError?: (channel: string, error: unknown) => void
}

export type Handler<S extends z.ZodType> = (input: z.output<S>) => unknown

const GENERIC_ERROR_MESSAGE = 'Ocurrió un error inesperado. Inténtalo de nuevo.'

/**
 * Registers a named IPC handler. Registration requires a schema so a payload can never reach
 * business logic without being validated, and every outcome is converted to a typed Result so
 * nothing but a stable code and a safe message crosses the process boundary.
 */
export function handle<S extends z.ZodType, R>(
  registrar: IpcRegistrar,
  channel: string,
  schema: S,
  fn: (input: z.output<S>) => R | Promise<R>,
  options: HandleOptions = {}
): void {
  const logError =
    options.logError ??
    ((name: string, error: unknown) => {
      console.error(`[ipc] ${name} failed`, error)
    })

  registrar.handle(channel, async (event, payload): Promise<Result<R>> => {
    if (options.isTrustedSender && !options.isTrustedSender(event)) {
      return fail('forbidden', 'Origen no autorizado.')
    }

    const parsed = schema.safeParse(payload)
    if (!parsed.success) {
      return fail('validation', 'Los datos enviados no son válidos.')
    }

    try {
      return ok(await fn(parsed.data))
    } catch (error) {
      if (error instanceof AppError) {
        return fail(error.code, error.message, error.details)
      }
      logError(channel, error)
      return fail('internal', GENERIC_ERROR_MESSAGE)
    }
  })
}
