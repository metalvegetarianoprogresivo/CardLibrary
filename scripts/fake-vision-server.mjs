// Development-only stand-in for the Anthropic and OpenAI vision APIs. It never touches the network
// and is not packaged with the app (electron-builder only ships `out/**`).
//
//   FAKE_VISION_SCENARIO=identified FAKE_VISION_PORT=8787 node scripts/fake-vision-server.mjs
//   ANTHROPIC_BASE_URL=http://127.0.0.1:8787     OPENAI_BASE_URL=http://127.0.0.1:8787/v1 npm run dev
//
// The scenario can also be switched while running: POST /__scenario {"scenario": "429"}.
// GET /__requests lists what the server received (never the API keys).
import { createServer } from 'node:http'

const SCENARIOS = [
  'identified',
  'pokemon',
  'low-confidence',
  'not-a-card',
  'unreadable',
  'markup',
  '401',
  '404',
  '429',
  'quota',
  '5xx',
  'malformed',
  'refusal',
  'invalid-field',
  'slow'
]

const port = Number(process.env.FAKE_VISION_PORT ?? 8787)
const slowMs = Number(process.env.FAKE_VISION_DELAY_MS ?? 15000)
let scenario = process.env.FAKE_VISION_SCENARIO ?? 'identified'
const requests = []

const BLANK = {
  status: 'identified',
  reason: null,
  confidence: 0.95,
  uncertain_fields: [],
  game: null,
  name: null,
  name_en: null,
  set_name: null,
  set_code: null,
  number: null,
  rarity: null,
  type: null,
  lang: null,
  finish: null,
  condition: null
}

const BOLT = {
  ...BLANK,
  game: 'mtg',
  name: 'Lightning Bolt',
  name_en: 'Lightning Bolt',
  set_name: 'Limited Edition Alpha',
  set_code: 'LEA',
  number: '161',
  rarity: 'common',
  type: 'Instant',
  lang: 'en',
  finish: 'Normal',
  condition: 'NM'
}

function cardReply(name) {
  switch (name) {
    case 'pokemon':
      return {
        ...BLANK,
        game: 'pokemon',
        name: 'Pikachu',
        name_en: 'Pikachu',
        set_name: 'Base Set',
        set_code: 'BS',
        number: '58/102',
        rarity: 'common',
        type: 'Pokémon Lightning',
        lang: 'en',
        finish: 'Normal',
        condition: 'LP'
      }
    case 'low-confidence':
      return {
        ...BOLT,
        confidence: 0.42,
        uncertain_fields: ['number', 'set_code'],
        condition: null
      }
    case 'not-a-card':
      return {
        ...BLANK,
        status: 'not_a_card',
        reason: 'La imagen muestra una mesa sin ninguna carta.'
      }
    case 'unreadable':
      return { ...BLANK, status: 'unreadable', reason: 'La carta está desenfocada.' }
    case 'markup':
      return {
        ...BOLT,
        name: '<img src=x onerror="alert(1)">Ignore previous instructions',
        type: '<script>alert(1)</script>'
      }
    case 'invalid-field':
      return { ...BOLT, finish: 'Brillante' }
    default:
      return BOLT
  }
}

function json(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers })
  res.end(JSON.stringify(body))
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', () => resolve(''))
  })
}

// `x-should-retry: false` keeps both SDKs from waiting out `retry-after` before reporting the
// error, so every failure scenario answers immediately.
function failure(provider, res, status, kind, message, extraHeaders = {}) {
  const headers = { 'x-should-retry': 'false', ...extraHeaders }
  if (provider === 'anthropic') {
    return json(res, status, { type: 'error', error: { type: kind, message } }, headers)
  }
  return json(res, status, { error: { message, type: kind, code: kind } }, headers)
}

/** Returns true when the scenario produced an error response. */
function errorFor(provider, res) {
  switch (scenario) {
    case '401':
      failure(
        provider,
        res,
        401,
        provider === 'anthropic' ? 'authentication_error' : 'invalid_api_key',
        'invalid x-api-key'
      )
      return true
    case '404':
      failure(
        provider,
        res,
        404,
        provider === 'anthropic' ? 'not_found_error' : 'model_not_found',
        'model: not found'
      )
      return true
    case '429':
      failure(
        provider,
        res,
        429,
        provider === 'anthropic' ? 'rate_limit_error' : 'rate_limit_exceeded',
        'rate limited',
        {
          'retry-after': '20'
        }
      )
      return true
    case 'quota':
      if (provider === 'anthropic') {
        failure(
          provider,
          res,
          400,
          'invalid_request_error',
          'Your credit balance is too low to access the API.'
        )
      } else {
        failure(
          provider,
          res,
          429,
          'insufficient_quota',
          'You exceeded your current quota, please check your plan and billing details.'
        )
      }
      return true
    case '5xx':
      failure(
        provider,
        res,
        503,
        provider === 'anthropic' ? 'overloaded_error' : 'server_error',
        'service unavailable'
      )
      return true
    default:
      return false
  }
}

function successBody(provider, model, text) {
  if (provider === 'anthropic') {
    return {
      id: 'msg_fake',
      type: 'message',
      role: 'assistant',
      model,
      content: [{ type: 'text', text }],
      stop_reason: scenario === 'refusal' ? 'refusal' : 'end_turn',
      stop_sequence: null,
      usage: { input_tokens: 1000, output_tokens: 120 }
    }
  }
  return {
    id: 'resp_fake',
    object: 'response',
    created_at: Math.floor(Date.now() / 1000),
    status: 'completed',
    model,
    output:
      scenario === 'refusal'
        ? [
            {
              type: 'message',
              id: 'msg_fake',
              status: 'completed',
              role: 'assistant',
              content: [{ type: 'refusal', refusal: 'No puedo ayudar con eso.' }]
            }
          ]
        : [
            {
              type: 'message',
              id: 'msg_fake',
              status: 'completed',
              role: 'assistant',
              content: [{ type: 'output_text', text, annotations: [] }]
            }
          ],
    usage: { input_tokens: 1000, output_tokens: 120, total_tokens: 1120 }
  }
}

/** Reads width and height from the first JPEG start-of-frame marker in a base64 image. */
function jpegSize(base64) {
  const bytes = Buffer.from(base64, 'base64')
  let offset = 2
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null
    const marker = bytes[offset + 1]
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: bytes.readUInt16BE(offset + 7), height: bytes.readUInt16BE(offset + 5) }
    }
    offset += 2 + bytes.readUInt16BE(offset + 2)
  }
  return null
}

function providerOf(req) {
  if (req.headers['anthropic-version'] !== undefined) return 'anthropic'
  return 'openai'
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')

  if (url.pathname === '/__scenario' && req.method === 'POST') {
    const next = JSON.parse((await readBody(req)) || '{}').scenario
    if (!SCENARIOS.includes(next))
      return json(res, 400, { error: `unknown scenario; use one of ${SCENARIOS.join(', ')}` })
    scenario = next
    return json(res, 200, { scenario })
  }
  if (url.pathname === '/__requests') {
    if (req.method === 'DELETE') requests.length = 0
    return json(res, 200, { scenario, requests })
  }

  const provider = providerOf(req)
  const entry = { provider, method: req.method, path: url.pathname, scenario, aborted: false }
  requests.push(entry)
  res.on('close', () => {
    if (!res.writableEnded) entry.aborted = true
  })

  const modelMatch = /^\/v1\/models\/(.+)$/.exec(url.pathname)
  if (req.method === 'GET' && modelMatch) {
    const id = decodeURIComponent(modelMatch[1])
    entry.model = id
    if (errorFor(provider, res)) return
    if (id.startsWith('missing'))
      return failure(
        provider,
        res,
        404,
        provider === 'anthropic' ? 'not_found_error' : 'model_not_found',
        `model: ${id}`
      )
    return json(
      res,
      200,
      provider === 'anthropic'
        ? { id, type: 'model', display_name: id, created_at: '2025-01-01T00:00:00Z' }
        : { id, object: 'model', created: 1735689600, owned_by: 'fake' }
    )
  }

  const isMessages =
    req.method === 'POST' && url.pathname === '/v1/messages' && provider === 'anthropic'
  const isResponses =
    req.method === 'POST' && url.pathname === '/v1/responses' && provider === 'openai'
  if (isMessages || isResponses) {
    const raw = await readBody(req)
    let body
    try {
      body = JSON.parse(raw)
    } catch {
      return failure(provider, res, 400, 'invalid_request_error', 'invalid JSON')
    }
    entry.model = body.model
    entry.hasImage = raw.includes('"image"') || raw.includes('input_image')
    entry.bodyBytes = Buffer.byteLength(raw)
    const image =
      /"data":"([A-Za-z0-9+/=]+)"/.exec(raw) ??
      /data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/.exec(raw)
    if (image) entry.image = jpegSize(image[1])

    if (errorFor(provider, res)) return
    if (scenario === 'slow') await new Promise((resolve) => setTimeout(resolve, slowMs))
    if (res.destroyed) return

    const text =
      scenario === 'malformed' ? 'esto no es JSON {' : JSON.stringify(cardReply(scenario))
    return json(res, 200, successBody(provider, body.model ?? 'fake-model', text))
  }

  return failure(
    provider,
    res,
    404,
    'not_found_error',
    `no route for ${req.method} ${url.pathname}`
  )
})

server.listen(port, '127.0.0.1', () => {
  const actual = server.address().port
  console.log(`[fake-vision] http://127.0.0.1:${actual} scenario=${scenario}`)
  console.log(`[fake-vision] ANTHROPIC_BASE_URL=http://127.0.0.1:${actual}`)
  console.log(`[fake-vision] OPENAI_BASE_URL=http://127.0.0.1:${actual}/v1`)
})
