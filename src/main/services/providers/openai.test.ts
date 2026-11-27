import OpenAI from 'openai'
import { describe, expect, it, vi } from 'vitest'
import { RECORD_CARD_JSON_SCHEMA, SYSTEM_PROMPT } from '../identify-prompt'
import type { PreparedImage } from '../image-prep'
import { createOpenAIProvider, openaiFactory } from './openai'
import type { OpenAIClientLike } from './openai'
import { InvalidReplyError } from './types'

const image: PreparedImage = {
  bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
  mediaType: 'image/jpeg',
  width: 10,
  height: 10
}
const signal = new AbortController().signal
const reply = { status: 'identified', name: 'Lightning Bolt' }
const message = (...content: unknown[]) => ({ type: 'message', content })
const outputText = (text: string) => ({ type: 'output_text', text })

function clientReturning(response: Record<string, unknown>) {
  const create = vi.fn().mockResolvedValue({ status: 'completed', ...response })
  const retrieve = vi.fn().mockResolvedValue({ id: 'm' })
  const client = { responses: { create }, models: { retrieve } } as unknown as OpenAIClientLike
  return { client, create, retrieve }
}

describe('openai adapter request', () => {
  it('sends one high-detail data URL, the shared prompt and strict schema, store false', async () => {
    const { client, create } = clientReturning({
      output: [message(outputText(JSON.stringify(reply)))]
    })
    await createOpenAIProvider(client).extract({ image, model: 'gpt-x', signal })

    const [body, options] = create.mock.calls[0] as [
      Record<string, unknown>,
      { signal: AbortSignal }
    ]
    expect(body['model']).toBe('gpt-x')
    expect(body['instructions']).toBe(SYSTEM_PROMPT)
    expect(body['store']).toBe(false)
    expect(body['max_output_tokens']).toBe(4096)
    expect(body['text']).toEqual({
      format: {
        type: 'json_schema',
        name: 'record_card',
        strict: true,
        schema: RECORD_CARD_JSON_SCHEMA
      }
    })
    for (const forbidden of ['temperature', 'top_p', 'reasoning', 'tools', 'tool_choice']) {
      expect(body).not.toHaveProperty(forbidden)
    }
    const input = body['input'] as { content: Record<string, unknown>[] }[]
    expect(input).toHaveLength(1)
    const images = input[0]!.content.filter((part) => part['type'] === 'input_image')
    expect(images).toEqual([
      { type: 'input_image', image_url: 'data:image/jpeg;base64,/9j/4A==', detail: 'high' }
    ])
    expect(options.signal).toBe(signal)
  })
})

describe('openai adapter reply', () => {
  it('returns the parsed object from the output items', async () => {
    const { client } = clientReturning({
      output: [{ type: 'reasoning' }, message(outputText(JSON.stringify(reply)))]
    })
    await expect(
      createOpenAIProvider(client).extract({ image, model: 'm', signal })
    ).resolves.toEqual(reply)
  })

  it('falls back to the SDK output_text helper', async () => {
    const { client } = clientReturning({ output: [], output_text: JSON.stringify(reply) })
    await expect(
      createOpenAIProvider(client).extract({ image, model: 'm', signal })
    ).resolves.toEqual(reply)
  })

  it.each([
    ['a refusal', { output: [message({ type: 'refusal', refusal: 'No puedo.' })] }],
    ['an incomplete response', { status: 'incomplete', output: [message(outputText('{"sta'))] }],
    ['a failed response', { status: 'failed', output: [] }],
    ['no text', { output: [message()] }],
    ['prose instead of JSON', { output: [message(outputText('Es una carta.'))] }]
  ])('treats %s as an invalid reply', async (_label, response) => {
    const { client } = clientReturning(response)
    await expect(
      createOpenAIProvider(client).extract({ image, model: 'm', signal })
    ).rejects.toBeInstanceOf(InvalidReplyError)
  })
})

describe('openai adapter connection test', () => {
  it('retrieves the model without sending an image', async () => {
    const { client, retrieve, create } = clientReturning({})
    await createOpenAIProvider(client).testConnection({ model: 'gpt-x', signal })
    expect(retrieve).toHaveBeenCalledWith('gpt-x', { signal })
    expect(create).not.toHaveBeenCalled()
  })
})

describe('openai error classification', () => {
  const provider = createOpenAIProvider(clientReturning({}).client)
  const http = (status: number, error: object, headers: Record<string, string> = {}) =>
    OpenAI.APIError.generate(status, { error }, undefined, new Headers(headers))

  it.each([
    ['401', http(401, { message: 'bad key', code: 'invalid_api_key' }), 'auth_failed'],
    ['403', http(403, { message: 'no' }), 'auth_failed'],
    ['404', http(404, { message: 'x', code: 'model_not_found' }), 'model_not_found'],
    ['429', http(429, { message: 'slow down', code: 'rate_limit_exceeded' }), 'rate_limited'],
    [
      '429 insufficient_quota',
      http(429, { message: 'quota', code: 'insufficient_quota', type: 'insufficient_quota' }),
      'quota_exceeded'
    ],
    ['500', http(500, { message: 'x' }), 'unavailable'],
    ['503', http(503, { message: 'x' }), 'unavailable'],
    ['other 400', http(400, { message: 'x' }), 'internal'],
    ['connection', new OpenAI.APIConnectionError({ message: 'down' }), 'network'],
    ['timeout', new OpenAI.APIConnectionTimeoutError(), 'timeout'],
    ['abort', new OpenAI.APIUserAbortError(), 'cancelled'],
    ['invalid reply', new InvalidReplyError('x'), 'invalid_response'],
    ['unknown', new Error('boom'), 'internal']
  ])('maps %s', (_label, error, code) => {
    expect(provider.classify(error).code).toBe(code)
  })

  it('reports the retry-after seconds and the status', () => {
    expect(
      provider.classify(
        http(429, { message: 'x', code: 'rate_limit_exceeded' }, { 'retry-after': '9' })
      )
    ).toEqual({ code: 'rate_limited', httpStatus: 429, retryAfterSeconds: 9 })
  })
})

describe('openai factory', () => {
  it('builds a client', () => {
    expect(openaiFactory('sk-test', { isPackaged: false, env: {} }).id).toBe('openai')
  })
})
