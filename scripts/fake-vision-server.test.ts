import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { normalizeReply } from '../src/main/services/normalize'
import { anthropicFactory } from '../src/main/services/providers/anthropic'
import { openaiFactory } from '../src/main/services/providers/openai'
import type { IdentifyProvider, ProviderFactory } from '../src/main/services/providers/types'
import type { ProviderId } from '../src/shared/schemas'

const image = {
  bytes: new Uint8Array([0xff, 0xd8, 0xff]),
  mediaType: 'image/jpeg' as const,
  width: 1,
  height: 1
}
const signal = new AbortController().signal

let child: ChildProcess
let origin: string

async function control(scenario: string): Promise<void> {
  await fetch(`${origin}/__scenario`, { method: 'POST', body: JSON.stringify({ scenario }) })
}

beforeAll(async () => {
  child = spawn(process.execPath, ['scripts/fake-vision-server.mjs'], {
    env: { ...process.env, FAKE_VISION_PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit']
  })
  origin = await new Promise<string>((resolve, reject) => {
    child.once('error', reject)
    child.stdout!.on('data', (chunk: Buffer) => {
      const match = /http:\/\/127\.0\.0\.1:\d+/.exec(chunk.toString())
      if (match) resolve(match[0])
    })
  })
})

afterAll(() => {
  child.kill()
})

const providers: [ProviderId, ProviderFactory, string][] = [
  ['anthropic', anthropicFactory, 'ANTHROPIC_BASE_URL'],
  ['openai', openaiFactory, 'OPENAI_BASE_URL']
]

function build(id: ProviderId): IdentifyProvider {
  const entry = providers.find(([name]) => name === id)!
  const base = id === 'openai' ? `${origin}/v1` : origin
  return entry[1]('sk-test-fake', { isPackaged: false, env: { [entry[2]]: base } })
}

describe.each(providers.map(([id]) => [id] as const))('fake vision server with %s SDK', (id) => {
  const extract = async () => {
    const provider = build(id)
    const raw = await provider.extract({ image, model: 'fake-model', signal })
    return normalizeReply(raw, id, 'fake-model')
  }
  const failureOf = async () => {
    const provider = build(id)
    const error = await provider
      .extract({ image, model: 'fake-model', signal })
      .then((raw) => normalizeReply(raw, id, 'fake-model'))
      .then(
        () => null,
        (thrown: unknown) => thrown
      )
    return provider.classify(error)
  }

  it('identifies a Magic card', async () => {
    await control('identified')
    expect(await extract()).toMatchObject({
      status: 'identified',
      card: { game: 'mtg', name: 'Lightning Bolt', number: '161' },
      low_confidence: false
    })
  })

  it('identifies a Pokémon card', async () => {
    await control('pokemon')
    expect(await extract()).toMatchObject({
      status: 'identified',
      card: { game: 'pokemon', name: 'Pikachu' }
    })
  })

  it('returns a low-confidence reply with uncertain fields', async () => {
    await control('low-confidence')
    expect(await extract()).toMatchObject({
      status: 'identified',
      low_confidence: true,
      uncertain_fields: ['number', 'set_code']
    })
  })

  it.each(['not-a-card', 'unreadable'])('returns %s', async (scenario) => {
    await control(scenario)
    const result = await extract()
    expect(result.status).toBe(scenario.replaceAll('-', '_'))
  })

  it.each([
    ['401', 'auth_failed'],
    ['404', 'model_not_found'],
    ['429', 'rate_limited'],
    ['quota', 'quota_exceeded'],
    ['5xx', 'unavailable']
  ])('scenario %s is classified as %s', async (scenario, code) => {
    await control(scenario)
    const failure = await failureOf()
    expect(failure.code).toBe(code)
    if (scenario === '429') expect(failure.retryAfterSeconds).toBe(20)
  })

  it.each(['malformed', 'refusal', 'invalid-field'])(
    'scenario %s is an invalid response',
    async (scenario) => {
      await control(scenario)
      expect((await failureOf()).code).toBe('invalid_response')
    }
  )

  it('answers the connection test and the unknown-model test', async () => {
    await control('identified')
    const provider = build(id)
    await expect(provider.testConnection({ model: 'fake-model', signal })).resolves.toBeUndefined()
    const error = await provider.testConnection({ model: 'missing-model', signal }).then(
      () => null,
      (thrown: unknown) => thrown
    )
    expect(provider.classify(error).code).toBe('model_not_found')
  })
})

describe('request log', () => {
  it('records provider, model and image presence but never keys', async () => {
    await fetch(`${origin}/__requests`, { method: 'DELETE' })
    await control('identified')
    await build('openai').extract({ image, model: 'gpt-x', signal })
    const log = (await (await fetch(`${origin}/__requests`)).json()) as {
      requests: { provider: string; model?: string; hasImage?: boolean }[]
    }
    expect(log.requests.at(-1)).toMatchObject({
      provider: 'openai',
      model: 'gpt-x',
      hasImage: true
    })
    expect(JSON.stringify(log)).not.toContain('sk-test-fake')
  })
})
