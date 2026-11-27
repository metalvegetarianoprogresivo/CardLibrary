import Anthropic from '@anthropic-ai/sdk'
import type { Message, MessageCreateParamsNonStreaming } from '@anthropic-ai/sdk/resources/messages'
import {
  MAX_OUTPUT_TOKENS,
  RECORD_CARD_JSON_SCHEMA,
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
export interface AnthropicClientLike {
  messages: {
    create(
      body: MessageCreateParamsNonStreaming,
      options?: { signal?: AbortSignal }
    ): PromiseLike<Message>
  }
  models: {
    retrieve(
      model: string,
      params?: null,
      options?: { signal?: AbortSignal }
    ): PromiseLike<unknown>
  }
}

function classifyAnthropicError(error: unknown): ProviderFailure {
  if (error instanceof InvalidReplyError) return { code: 'invalid_response' }
  if (error instanceof Anthropic.APIUserAbortError) return { code: 'cancelled' }
  if (error instanceof Anthropic.APIConnectionTimeoutError) return { code: 'timeout' }
  if (error instanceof Anthropic.APIConnectionError) return { code: 'network' }
  if (error instanceof Anthropic.APIError) {
    const httpStatus = error.status
    const text = `${error.apiMessage ?? ''} ${error.message}`.toLowerCase()
    const retry = retryAfterSeconds(error.headers)
    const base = { httpStatus, ...(retry === undefined ? {} : { retryAfterSeconds: retry }) }
    if (httpStatus === 402 || text.includes('credit balance')) {
      return { code: 'quota_exceeded', ...base }
    }
    if (httpStatus === 401 || httpStatus === 403) return { code: 'auth_failed', ...base }
    if (httpStatus === 404) return { code: 'model_not_found', ...base }
    if (httpStatus === 429) return { code: 'rate_limited', ...base }
    if (typeof httpStatus === 'number' && httpStatus >= 500) return { code: 'unavailable', ...base }
    return { code: 'internal', ...base }
  }
  return { code: 'internal' }
}

export function createAnthropicProvider(client: AnthropicClientLike): IdentifyProvider {
  return {
    id: 'anthropic',

    async extract({ image, model, signal }) {
      const message = await client.messages.create(
        {
          model,
          max_tokens: MAX_OUTPUT_TOKENS,
          system: SYSTEM_PROMPT,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: image.mediaType,
                    data: Buffer.from(image.bytes).toString('base64')
                  }
                },
                { type: 'text', text: USER_TEXT }
              ]
            }
          ],
          output_config: { format: { type: 'json_schema', schema: RECORD_CARD_JSON_SCHEMA } }
        },
        { signal }
      )

      if (message.stop_reason === 'refusal') {
        throw new InvalidReplyError('The model refused to answer.')
      }
      if (message.stop_reason === 'max_tokens') {
        throw new InvalidReplyError('The reply was truncated.')
      }
      const textBlock = message.content.find((block) => block.type === 'text')
      if (!textBlock || textBlock.type !== 'text') {
        throw new InvalidReplyError('The reply has no text block.')
      }
      try {
        return JSON.parse(textBlock.text) as unknown
      } catch {
        throw new InvalidReplyError('The reply is not valid JSON.')
      }
    },

    async testConnection({ model, signal }) {
      await client.models.retrieve(model, null, { signal })
    },

    classify: classifyAnthropicError
  }
}

export const anthropicFactory: ProviderFactory = (apiKey, options) =>
  createAnthropicProvider(
    new Anthropic({
      apiKey,
      baseURL: resolveBaseUrl('anthropic', options),
      maxRetries: PROVIDER_MAX_RETRIES,
      timeout: ATTEMPT_TIMEOUT_MS
    }) as unknown as AnthropicClientLike
  )
