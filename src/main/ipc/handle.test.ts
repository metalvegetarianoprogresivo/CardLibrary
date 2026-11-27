import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { AppError, ERROR_CODES } from '../../shared/result'
import { handle } from './handle'
import { createFakeRegistrar } from './testing'

describe('handle', () => {
  it('runs the handler with parsed data for a valid payload', async () => {
    const { registrar, invoke } = createFakeRegistrar()
    const fn = vi.fn((input: { n: number }) => input.n * 2)
    handle(registrar, 'test:double', z.object({ n: z.coerce.number() }), fn)

    expect(await invoke('test:double', { n: '21' })).toEqual({ ok: true, data: 42 })
    expect(fn).toHaveBeenCalledWith({ n: 21 })
  })

  it('rejects an invalid payload without running the handler', async () => {
    const { registrar, invoke } = createFakeRegistrar()
    const fn = vi.fn()
    handle(registrar, 'test:strict', z.object({ n: z.number() }), fn)

    const result = await invoke('test:strict', { n: 'nope' })
    expect(result).toMatchObject({ ok: false, error: { code: 'validation' } })
    expect(fn).not.toHaveBeenCalled()
  })

  it('converts unexpected errors to a generic failure without leaking details', async () => {
    const { registrar, invoke } = createFakeRegistrar()
    const logError = vi.fn()
    handle(
      registrar,
      'test:boom',
      z.undefined(),
      () => {
        throw new Error('SQLITE_ERROR at /Users/secret/path/db.sqlite')
      },
      { logError }
    )

    const result = await invoke('test:boom')
    expect(result).toMatchObject({ ok: false, error: { code: 'internal' } })
    expect(JSON.stringify(result)).not.toMatch(/SQLITE|secret|\/Users/)
    expect(logError).toHaveBeenCalledOnce()
  })

  it('keeps the code and message of expected application errors', async () => {
    const { registrar, invoke } = createFakeRegistrar()
    handle(registrar, 'test:missing', z.undefined(), () => {
      throw new AppError('not_found', 'No existe.')
    })

    expect(await invoke('test:missing')).toEqual({
      ok: false,
      error: { code: 'not_found', message: 'No existe.' }
    })
  })

  it.each(ERROR_CODES)(
    'round-trips the stable error code %s with provider details',
    async (code) => {
      const { registrar, invoke } = createFakeRegistrar()
      handle(registrar, 'test:code', z.undefined(), () => {
        throw new AppError(code, 'Mensaje.', { provider: 'openai', retryAfterSeconds: 7 })
      })

      expect(await invoke('test:code')).toEqual({
        ok: false,
        error: { code, message: 'Mensaje.', details: { provider: 'openai', retryAfterSeconds: 7 } }
      })
    }
  )

  it('refuses messages from untrusted senders', async () => {
    const { registrar, invoke } = createFakeRegistrar()
    const fn = vi.fn()
    handle(registrar, 'test:guarded', z.undefined(), fn, {
      isTrustedSender: (event) => event.senderFrame?.url.startsWith('app://renderer') ?? false
    })

    expect(
      await invoke('test:guarded', undefined, { senderFrame: { url: 'https://evil.test/' } })
    ).toMatchObject({ ok: false, error: { code: 'forbidden' } })
    expect(fn).not.toHaveBeenCalled()
    expect(
      await invoke('test:guarded', undefined, { senderFrame: { url: 'app://renderer/index.html' } })
    ).toMatchObject({ ok: true })
  })

  it('has no handler for unregistered channels', async () => {
    const { invoke } = createFakeRegistrar()
    await expect(invoke('test:unknown')).rejects.toThrow()
  })
})
