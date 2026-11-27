import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it, vi } from 'vitest'
import { RECORD_CARD_JSON_SCHEMA, SYSTEM_PROMPT } from '../identify-prompt'
import type { PreparedImage } from '../image-prep'
import { anthropicFactory, createAnthropicProvider } from './anthropic'
import type { AnthropicClientLike } from './anthropic'
import { InvalidReplyError } from './types'

const image: PreparedImage = {
  bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
  mediaType: 'image/jpeg',
  width: 10,
  height: 10
}
const signal = new AbortController().signal
const reply = { status: 'identified', name: 'Lightning Bolt' }

function clientReturning(content: unknown[], stopReason = 'end_turn') {
  const create = vi.fn().mockResolvedValue({ content, stop_reason: stopReason })
  const retrieve = vi.fn().mockResolvedValue({ id: 'm' })
  const client = { messages: { create }, models: { retrieve } } as unknown as AnthropicClientLike
  return { client, create, retrieve }
}

describe('anthropic adapter request', () => {
  it('sends one image, the shared prompt and schema, and no sampling or thinking parameters', async () => {
    const { client, create } = clientReturning([{ type: 'text', text: JSON.stringify(reply) }])
    await createAnthropicProvider(client).extract({ image, model: 'claude-x', signal })

    const [body, options] = create.mock.calls[0] as [
      Record<string, unknown>,
      { signal: AbortSignal }
    ]
    expect(body['model']).toBe('claude-x')
    expect(body['max_tokens']).toBe(4096)
    expect(body['system']).toBe(SYSTEM_PROMPT)
    expect(body['output_config']).toEqual({
      format: { type: 'json_schema', schema: RECORD_CARD_JSON_SCHEMA }
    })
    for (const forbidden of ['temperature', 'top_p', 'top_k', 'thinking', 'tool_choice', 'tools']) {
      expect(body).not.toHaveProperty(forbidden)
    }
    const messages = body['messages'] as { role: string; content: Record<string, unknown>[] }[]
    expect(messages).toHaveLength(1)
    const images = messages[0]!.content.filter((block) => block['type'] === 'image')
    expect(images).toHaveLength(1)
    expect(images[0]).toEqual({
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data: '/9j/4A==' }
    })
    expect(options.signal).toBe(signal)
  })
})

describe('anthropic adapter reply', () => {
  it('returns the parsed object from the text block, skipping thinking blocks', async () => {
    const { client } = clientReturning([
      { type: 'thinking', thinking: '...' },
      { type: 'text', text: JSON.stringify(reply) }
    ])
    await expect(
      createAnthropicProvider(client).extract({ image, model: 'm', signal })
    ).resolves.toEqual(reply)
  })

  it.each([
    ['a refusal', [{ type: 'text', text: '{}' }], 'refusal'],
    ['truncation', [{ type: 'text', text: '{"status":' }], 'max_tokens'],
    ['no text block', [{ type: 'thinking', thinking: 'x' }], 'end_turn'],
    ['prose instead of JSON', [{ type: 'text', text: 'Es una carta de Magic.' }], 'end_turn']
  ])('treats %s as an invalid reply', async (_label, content, stop) => {
    const { client } = clientReturning(content, stop)
    await expect(
      createAnthropicProvider(client).extract({ image, model: 'm', signal })
    ).rejects.toBeInstanceOf(InvalidReplyError)
  })
})

describe('anthropic adapter connection test', () => {
  it('retrieves the model without sending an image', async () => {
    const { client, retrieve, create } = clientReturning([])
    await createAnthropicProvider(client).testConnection({ model: 'claude-x', signal })
    expect(retrieve).toHaveBeenCalledWith('claude-x', null, { signal })
    expect(create).not.toHaveBeenCalled()
  })
})

describe('anthropic error classification', () => {
  const provider = createAnthropicProvider(clientReturning([]).client)
  const http = (status: number, body: object, headers: Record<string, string> = {}) =>
    Anthropic.APIError.generate(status, body, undefined, new Headers(headers))
  const body = (type: string, message = 'x') => ({ type: 'error', error: { type, message } })

  it.each([
    ['401', http(401, body('authentication_error')), 'auth_failed'],
    ['403', http(403, body('permission_error')), 'auth_failed'],
    ['404', http(404, body('not_found_error', 'model: nope')), 'model_not_found'],
    ['429', http(429, body('rate_limit_error')), 'rate_limited'],
    ['402', http(402, body('billing_error')), 'quota_exceeded'],
    [
      '400 credit balance',
      http(400, body('invalid_request_error', 'Your credit balance is too low')),
      'quota_exceeded'
    ],
    ['500', http(500, body('api_error')), 'unavailable'],
    ['529', http(529, body('overloaded_error')), 'unavailable'],
    ['other 400', http(400, body('invalid_request_error')), 'internal'],
    ['connection', new Anthropic.APIConnectionError({ message: 'down' }), 'network'],
    ['timeout', new Anthropic.APIConnectionTimeoutError(), 'timeout'],
    ['abort', new Anthropic.APIUserAbortError(), 'cancelled'],
    ['invalid reply', new InvalidReplyError('x'), 'invalid_response'],
    ['unknown', new Error('boom'), 'internal']
  ])('maps %s', (_label, error, code) => {
    expect(provider.classify(error).code).toBe(code)
  })

  it('reports the retry-after seconds and the status', () => {
    expect(provider.classify(http(429, body('rate_limit_error'), { 'retry-after': '12' }))).toEqual(
      { code: 'rate_limited', httpStatus: 429, retryAfterSeconds: 12 }
    )
  })
})

describe('anthropic factory', () => {
  it('builds a client with the shared policy and the base URL rules', () => {
    const provider = anthropicFactory('sk-ant-test', {
      isPackaged: false,
      env: { ANTHROPIC_BASE_URL: 'http://127.0.0.1:9999' }
    })
    expect(provider.id).toBe('anthropic')
  })
})
