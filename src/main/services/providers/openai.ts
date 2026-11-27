import OpenAI from 'openai'
import type { Response } from 'openai/resources/responses/responses'
import type { ResponseCreateParamsNonStreaming } from 'openai/resources/responses/responses'
import {
  MAX_OUTPUT_TOKENS,
  RECORD_CARD_JSON_SCHEMA,
  RECORD_CARD_SCHEMA_NAME,
  SYSTEM_PROMPT,
  USER_TEXT
} from '../identify-prompt'
import {
  ATTEMPT_TIMEOUT_MS,
  InvalidReplyError,
  PROVIDER_MAX_RETRIES,
  resolveBaseUrl,
  retryAfterSeconds
} from './types'
import type { IdentifyProvider, ProviderFactory, ProviderFailure } from './types'

/** The slice of the SDK client the adapter uses, so tests can pass a plain object. */
export interface OpenAIClientLike {
  responses: {
    create(
      body: ResponseCreateParamsNonStreaming,
      options?: { signal?: AbortSignal }
    ): PromiseLike<Response>
  }
  models: {
    retrieve(model: string, options?: { signal?: AbortSignal }): PromiseLike<unknown>
  }
}

function classifyOpenAIError(error: unknown): ProviderFailure {
  if (error instanceof InvalidReplyError) return { code: 'invalid_response' }
  if (error instanceof OpenAI.APIUserAbortError) return { code: 'cancelled' }
  if (error instanceof OpenAI.APIConnectionTimeoutError) return { code: 'timeout' }
  if (error instanceof OpenAI.APIConnectionError) return { code: 'network' }
  if (error instanceof OpenAI.APIError) {
    const httpStatus = error.status
    const retry = retryAfterSeconds(error.headers)
    const base = { httpStatus, ...(retry === undefined ? {} : { retryAfterSeconds: retry }) }
    if (error.code === 'insufficient_quota' || error.type === 'insufficient_quota') {
      return { code: 'quota_exceeded', ...base }
    }
    if (httpStatus === 401 || httpStatus === 403) return { code: 'auth_failed', ...base }
    if (httpStatus === 404 || error.code === 'model_not_found') {
      return { code: 'model_not_found', ...base }
    }
    if (httpStatus === 429) return { code: 'rate_limited', ...base }
    if (typeof httpStatus === 'number' && httpStatus >= 500) return { code: 'unavailable', ...base }
    return { code: 'internal', ...base }
  }
  return { code: 'internal' }
}

/** Reads the answer text from the response items; the SDK's `output_text` helper is a fallback. */
function readOutput(response: Response): string {
  let text = ''
  for (const item of response.output ?? []) {
    if (item.type !== 'message') continue
    for (const part of item.content) {
      if (part.type === 'refusal') throw new InvalidReplyError('The model refused to answer.')
      if (part.type === 'output_text') text += part.text
    }
  }
  if (text === '' && typeof response.output_text === 'string') text = response.output_text
  return text
}

export function createOpenAIProvider(client: OpenAIClientLike): IdentifyProvider {
  return {
    id: 'openai',

    async extract({ image, model, signal }) {
      const response = await client.responses.create(
        {
          model,
          instructions: SYSTEM_PROMPT,
          input: [
            {
              role: 'user',
              content: [
                {
                  type: 'input_image',
                  image_url: `data:${image.mediaType};base64,${Buffer.from(image.bytes).toString('base64')}`,
                  detail: 'high'
                },
                { type: 'input_text', text: USER_TEXT }
              ]
            }
          ],
          text: {
            format: {
              type: 'json_schema',
              name: RECORD_CARD_SCHEMA_NAME,
              strict: true,
              schema: RECORD_CARD_JSON_SCHEMA
            }
          },
          max_output_tokens: MAX_OUTPUT_TOKENS,
          store: false
        },
        { signal }
      )

      if (response.status === 'incomplete') {
        throw new InvalidReplyError('The reply was truncated.')
      }
      if (response.status === 'failed') {
        throw new InvalidReplyError('The response failed.')
      }
      const text = readOutput(response)
      if (text === '') throw new InvalidReplyError('The reply has no text.')
      try {
        return JSON.parse(text) as unknown
      } catch {
        throw new InvalidReplyError('The reply is not valid JSON.')
      }
    },

    async testConnection({ model, signal }) {
      await client.models.retrieve(model, { signal })
    },

    classify: classifyOpenAIError
  }
}

export const openaiFactory: ProviderFactory = (apiKey, options) =>
  createOpenAIProvider(
    new OpenAI({
      apiKey,
      baseURL: resolveBaseUrl('openai', options),
      maxRetries: PROVIDER_MAX_RETRIES,
      timeout: ATTEMPT_TIMEOUT_MS
    }) as unknown as OpenAIClientLike
  )
