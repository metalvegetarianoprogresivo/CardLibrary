import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProviderId } from '../../../shared/schemas'
import { normalizeReply } from '../normalize'
import { anthropicFactory, createAnthropicProvider } from './anthropic'
import type { AnthropicClientLike } from './anthropic'
import { createOpenAIProvider, openaiFactory } from './openai'
import type { OpenAIClientLike } from './openai'
import { InvalidReplyError, OFFICIAL_BASE_URLS, resolveBaseUrl } from './types'
import type { IdentifyProvider, ProviderFactory } from './types'

const image = {
  bytes: new Uint8Array([0xff, 0xd8, 0xff]),
  mediaType: 'image/jpeg' as const,
  width: 1,
  height: 1
}
const signal = new AbortController().signal

const card = {
  status: 'identified',
  reason: null,
  confidence: 0.85,
  uncertain_fields: ['number'],
  game: 'pokemon',
  name: 'Charizard',
  name_en: 'Charizard',
  set_name: 'Obsidian Flames',
  set_code: 'OBF',
  number: '125',
  rarity: 'Double Rare',
  type: 'Fire',
  lang: 'en',
  finish: 'Holo',
  condition: null
}

/** Each harness feeds a provider the equivalent reply or failure in that SDK's own shapes. */
interface Harness {
  id: ProviderId
  returning(reply: object): IdentifyProvider
  throwing(error: unknown): IdentifyProvider
  errors: {
    network(): unknown
    timeout(): unknown
    abort(): unknown
    auth(): unknown
    modelMissing(): unknown
    rateLimited(retryAfter: number): unknown
    quota(): unknown
    server(): unknown
    overloaded(): unknown
  }
}

const anthropicHttp = (status: number, type: string, message = 'x', headers = {}) =>
  Anthropic.APIError.generate(
    status,
    { type: 'error', error: { type, message } },
    undefined,
    new Headers(headers)
  )
const openaiHttp = (status: number, error: object, headers = {}) =>
  OpenAI.APIError.generate(status, { error }, undefined, new Headers(headers))

const harnesses: Harness[] = [
  {
    id: 'anthropic',
    returning: (reply) =>
      createAnthropicProvider({
        messages: {
          create: async () => ({
            stop_reason: 'end_turn',
            content: [{ type: 'text', text: JSON.stringify(reply) }]
          })
        },
        models: { retrieve: async () => ({}) }
      } as unknown as AnthropicClientLike),
    throwing: (error) =>
      createAnthropicProvider({
        messages: { create: vi.fn().mockRejectedValue(error) },
        models: { retrieve: vi.fn().mockRejectedValue(error) }
      } as unknown as AnthropicClientLike),
    errors: {
      network: () => new Anthropic.APIConnectionError({ message: 'down' }),
      timeout: () => new Anthropic.APIConnectionTimeoutError(),
      abort: () => new Anthropic.APIUserAbortError(),
      auth: () => anthropicHttp(401, 'authentication_error'),
      modelMissing: () => anthropicHttp(404, 'not_found_error', 'model: nope'),
      rateLimited: (s) => anthropicHttp(429, 'rate_limit_error', 'x', { 'retry-after': String(s) }),
      quota: () => anthropicHttp(400, 'invalid_request_error', 'Your credit balance is too low'),
      server: () => anthropicHttp(500, 'api_error'),
      overloaded: () => anthropicHttp(529, 'overloaded_error')
    }
  },
  {
    id: 'openai',
    returning: (reply) =>
      createOpenAIProvider({
        responses: {
          create: async () => ({
            status: 'completed',
            output: [
              { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(reply) }] }
            ]
          })
        },
        models: { retrieve: async () => ({}) }
      } as unknown as OpenAIClientLike),
    throwing: (error) =>
      createOpenAIProvider({
        responses: { create: vi.fn().mockRejectedValue(error) },
        models: { retrieve: vi.fn().mockRejectedValue(error) }
      } as unknown as OpenAIClientLike),
    errors: {
      network: () => new OpenAI.APIConnectionError({ message: 'down' }),
      timeout: () => new OpenAI.APIConnectionTimeoutError(),
      abort: () => new OpenAI.APIUserAbortError(),
      auth: () => openaiHttp(401, { message: 'bad key', code: 'invalid_api_key' }),
      modelMissing: () => openaiHttp(404, { message: 'nope', code: 'model_not_found' }),
      rateLimited: (s) =>
        openaiHttp(
          429,
          { message: 'slow', code: 'rate_limit_exceeded' },
          { 'retry-after': String(s) }
        ),
      quota: () => openaiHttp(429, { message: 'quota', code: 'insufficient_quota' }),
      server: () => openaiHttp(500, { message: 'x' }),
      overloaded: () => openaiHttp(503, { message: 'x' })
    }
  }
]

describe.each(harnesses)('provider contract: $id', (harness) => {
  it('reports its id', () => {
    expect(harness.returning(card).id).toBe(harness.id)
  })

  it('produces the same normalized result for the same card as every other provider', async () => {
    const raw = await harness.returning(card).extract({ image, model: 'm', signal })
    const result = normalizeReply(raw, harness.id, 'm')
    expect(result).toEqual({
      status: 'identified',
      card: {
        game: 'pokemon',
        name: 'Charizard',
        name_en: 'Charizard',
        set_name: 'Obsidian Flames',
        set_code: 'OBF',
        number: '125',
        rarity: 'Double Rare',
        type: 'Fire',
        lang: 'en',
        finish: 'Holo',
        condition: null
      },
      confidence: 0.85,
      uncertain_fields: ['number'],
      low_confidence: true,
      provider: harness.id,
      model: 'm'
    })
  })

  it('does not validate: a bad value still comes back for the orchestrator to reject', async () => {
    const raw = await harness.returning({ ...card, game: 'yugioh' }).extract({
      image,
      model: 'm',
      signal
    })
    expect(() => normalizeReply(raw, harness.id, 'm')).toThrow(InvalidReplyError)
  })

  it.each([
    ['network', 'network'],
    ['timeout', 'timeout'],
    ['abort', 'cancelled'],
    ['auth', 'auth_failed'],
    ['modelMissing', 'model_not_found'],
    ['quota', 'quota_exceeded'],
    ['server', 'unavailable'],
    ['overloaded', 'unavailable']
  ] as const)('classifies %s as %s', async (key, code) => {
    const provider = harness.throwing(harness.errors[key]())
    const error = await provider.extract({ image, model: 'm', signal }).then(
      () => null,
      (thrown: unknown) => thrown
    )
    expect(provider.classify(error).code).toBe(code)
  })

  it('classifies rate limiting with the retry-after wait', () => {
    const provider = harness.throwing(null)
    expect(provider.classify(harness.errors.rateLimited(14))).toMatchObject({
      code: 'rate_limited',
      retryAfterSeconds: 14
    })
  })

  it('classifies the same failures when they come from the connection test', async () => {
    const provider = harness.throwing(harness.errors.auth())
    const error = await provider.testConnection({ model: 'm', signal }).then(
      () => null,
      (thrown: unknown) => thrown
    )
    expect(provider.classify(error).code).toBe('auth_failed')
  })
})

describe('base URL handling', () => {
  it('uses the official hosts when packaged, ignoring the environment', () => {
    const env = { ANTHROPIC_BASE_URL: 'http://evil.test', OPENAI_BASE_URL: 'http://evil.test/v1' }
    expect(resolveBaseUrl('anthropic', { isPackaged: true, env })).toBe(
      OFFICIAL_BASE_URLS.anthropic
    )
    expect(resolveBaseUrl('openai', { isPackaged: true, env })).toBe(OFFICIAL_BASE_URLS.openai)
  })

  it('honors the overrides in development and falls back to the official hosts', () => {
    const env = {
      ANTHROPIC_BASE_URL: 'http://127.0.0.1:1',
      OPENAI_BASE_URL: ' http://127.0.0.1:2/v1 '
    }
    expect(resolveBaseUrl('anthropic', { isPackaged: false, env })).toBe('http://127.0.0.1:1')
    expect(resolveBaseUrl('openai', { isPackaged: false, env })).toBe('http://127.0.0.1:2/v1')
    expect(resolveBaseUrl('anthropic', { isPackaged: false, env: {} })).toBe(
      OFFICIAL_BASE_URLS.anthropic
    )
    expect(resolveBaseUrl('openai', { isPackaged: false, env: { OPENAI_BASE_URL: '  ' } })).toBe(
      OFFICIAL_BASE_URLS.openai
    )
  })
})

describe('real SDK clients against a local server', () => {
  let server: Server
  let origin: string
  let seen: { url: string; headers: Record<string, string | string[] | undefined> }[]
  const saved = { ...process.env }

  beforeEach(async () => {
    seen = []
    server = createServer((req, res) => {
      seen.push({ url: req.url ?? '', headers: req.headers })
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ id: 'm', type: 'model', object: 'model', display_name: 'm' }))
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    process.env['ANTHROPIC_API_KEY'] = 'sk-ant-FROM-ENVIRONMENT'
    process.env['OPENAI_API_KEY'] = 'sk-FROM-ENVIRONMENT'
  })
  afterEach(async () => {
    process.env = { ...saved }
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  const cases: [string, ProviderFactory, string][] = [
    ['anthropic', anthropicFactory, '/v1/models/claude-x'],
    ['openai', openaiFactory, '/v1/models/gpt-x']
  ]

  it.each(cases)(
    '%s reaches the development override with the saved key only',
    async (id, factory, path) => {
      const base = id === 'openai' ? `${origin}/v1` : origin
      const variable = id === 'openai' ? 'OPENAI_BASE_URL' : 'ANTHROPIC_BASE_URL'
      const provider = factory('sk-SAVED-IN-AJUSTES', {
        isPackaged: false,
        env: { [variable]: base }
      })
      await provider.testConnection({ model: path.split('/').pop()!, signal })

      expect(seen).toHaveLength(1)
      expect(seen[0]!.url).toBe(path)
      const credentials = JSON.stringify(seen[0]!.headers)
      expect(credentials).toContain('sk-SAVED-IN-AJUSTES')
      expect(credentials).not.toContain('FROM-ENVIRONMENT')
    }
  )

  it.each([['anthropic'], ['openai']] as const)(
    '%s retries a transient failure exactly once',
    async (id) => {
      server.removeAllListeners('request')
      let hits = 0
      server.on('request', (_req, res) => {
        hits += 1
        res.setHeader('content-type', 'application/json')
        res.setHeader('retry-after-ms', '1')
        res.statusCode = hits === 1 ? 503 : 200
        res.end(JSON.stringify(hits === 1 ? { error: { message: 'busy' } } : { id: 'm' }))
      })
      const factory = id === 'anthropic' ? anthropicFactory : openaiFactory
      const variable = id === 'anthropic' ? 'ANTHROPIC_BASE_URL' : 'OPENAI_BASE_URL'
      const provider = factory('sk-test', { isPackaged: false, env: { [variable]: origin } })
      await provider.testConnection({ model: 'm', signal })
      expect(hits).toBe(2)

      hits = -10
      server.removeAllListeners('request')
      let failures = 0
      server.on('request', (_req, res) => {
        failures += 1
        res.statusCode = 503
        res.setHeader('retry-after-ms', '1')
        res.end(JSON.stringify({ error: { message: 'busy' } }))
      })
      const error = await provider.testConnection({ model: 'm', signal }).then(
        () => null,
        (thrown: unknown) => thrown
      )
      expect(failures).toBe(2)
      expect(provider.classify(error).code).toBe('unavailable')
    }
  )
})
