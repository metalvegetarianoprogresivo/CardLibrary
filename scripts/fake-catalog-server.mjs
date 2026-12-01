// Development-only stand-in for the Scryfall and TCGdex APIs. It never touches the network and is not
// packaged with the app (electron-builder only ships `out/**`).
//
//   FAKE_CATALOG_SCENARIO=verified FAKE_CATALOG_PORT=8788 node scripts/fake-catalog-server.mjs
//   SCRYFALL_BASE_URL=http://127.0.0.1:8788 TCGDEX_BASE_URL=http://127.0.0.1:8788/v2 npm run dev
//
// The scenario can also be switched while running: POST /__scenario {"scenario": "429"}.
// GET /__requests lists what the server received (time, path, query, User-Agent, Accept).
// DELETE /__requests clears the log.
import { createServer } from 'node:http'

const SCENARIOS = [
  'verified',
  'ambiguous',
  'not-found',
  'foil-only',
  'no-price',
  '429',
  '503',
  'slow',
  'html'
]

const port = Number(process.env.FAKE_CATALOG_PORT ?? 8788)
const slowMs = Number(process.env.FAKE_CATALOG_DELAY_MS ?? 15000)
const origin = `http://127.0.0.1:${port}`
let scenario = process.env.FAKE_CATALOG_SCENARIO ?? 'verified'
const requests = []

// A 1x1 PNG. Official images only need to be real image bytes for the preview to work.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
)

const NO_PRICES = {
  usd: null,
  usd_foil: null,
  usd_etched: null,
  eur: null,
  eur_foil: null,
  eur_etched: null
}

function scryfallPrint({ id, set, setName, number, finishes, prices }) {
  return {
    object: 'card',
    id,
    name: 'Lightning Bolt',
    lang: 'en',
    set,
    set_name: setName,
    collector_number: number,
    rarity: 'common',
    released_at: '1993-08-05',
    finishes,
    image_uris: { normal: `${origin}/images/scryfall/${id}.png` },
    prices
  }
}

function scryfallPrints() {
  if (scenario === 'ambiguous') {
    return [
      scryfallPrint({
        id: 'bolt-lea',
        set: 'lea',
        setName: 'Limited Edition Alpha',
        number: '161',
        finishes: ['nonfoil'],
        prices: {
          usd: '2.50',
          usd_foil: null,
          usd_etched: null,
          eur: '1.80',
          eur_foil: null,
          eur_etched: null
        }
      }),
      scryfallPrint({
        id: 'bolt-m10',
        set: 'm10',
        setName: 'Magic 2010',
        number: '146',
        finishes: ['nonfoil', 'foil'],
        prices: {
          usd: '0.30',
          usd_foil: '4.00',
          usd_etched: null,
          eur: null,
          eur_foil: null,
          eur_etched: null
        }
      })
    ]
  }
  if (scenario === 'foil-only') {
    return [
      scryfallPrint({
        id: 'bolt-lea-foil',
        set: 'lea',
        setName: 'Limited Edition Alpha',
        number: '161',
        finishes: ['foil'],
        prices: {
          usd: null,
          usd_foil: '4.00',
          usd_etched: null,
          eur: null,
          eur_foil: '3.20',
          eur_etched: null
        }
      })
    ]
  }
  return [
    scryfallPrint({
      id: 'bolt-lea',
      set: 'lea',
      setName: 'Limited Edition Alpha',
      number: '161',
      finishes: ['nonfoil'],
      prices:
        scenario === 'no-price'
          ? NO_PRICES
          : {
              usd: '2.50',
              usd_foil: null,
              usd_etched: null,
              eur: '1.80',
              eur_foil: null,
              eur_etched: null
            }
    })
  ]
}

const TCGDEX_SETS = {
  swsh3: {
    id: 'swsh3',
    name: 'Darkness Ablaze',
    abbreviation: { official: 'DAA' },
    tcgOnline: 'swsh3'
  },
  sv01: {
    id: 'sv01',
    name: 'Scarlet & Violet',
    abbreviation: { official: 'SVI' },
    tcgOnline: 'sv1'
  },
  base1: { id: 'base1', name: 'Base Set', abbreviation: { official: 'BS' }, tcgOnline: 'base1' }
}

function tcgdexPricing() {
  if (scenario === 'no-price') return {}
  if (scenario === 'foil-only') {
    return {
      tcgplayer: { updated: '2026-11-26T00:00:00Z', holofoil: { marketPrice: 3 } },
      cardmarket: { updated: '2026-11-25T00:00:00Z', 'trend-holo': 1.1 }
    }
  }
  return {
    tcgplayer: {
      updated: '2026-11-26T00:00:00Z',
      normal: { marketPrice: 0.25 },
      'reverse-holofoil': { marketPrice: 0.5 }
    },
    cardmarket: { updated: '2026-11-25T00:00:00Z', trend: 0.2, 'trend-holo': 1.1 }
  }
}

function tcgdexCards() {
  const pricing = tcgdexPricing()
  const cards = [
    {
      id: 'swsh3-136',
      localId: '136',
      set: 'swsh3',
      setName: 'Darkness Ablaze',
      rarity: 'Common',
      pricing
    },
    {
      id: 'sv01-058',
      localId: '58',
      set: 'sv01',
      setName: 'Scarlet & Violet',
      rarity: 'Common',
      pricing: {}
    },
    {
      id: 'base1-58',
      localId: '58',
      set: 'base1',
      setName: 'Base Set',
      rarity: 'Common',
      pricing: {}
    }
  ]
  return cards.map((card) => ({
    id: card.id,
    localId: card.localId,
    name: 'Pikachu',
    image: `${origin}/assets/en/${card.set}/${card.localId}`,
    rarity: card.rarity,
    set: { id: card.set, name: card.setName },
    variants: { normal: true, holo: true },
    pricing: card.pricing
  }))
}

function tcgdexList(params) {
  const all =
    scenario === 'ambiguous'
      ? tcgdexCards()
      : tcgdexCards().filter((card) => card.id === 'swsh3-136')
  const localId = params.get('localId')
  return all
    .filter((card) => !localId || card.localId === localId)
    .map((card) => ({ id: card.id, localId: card.localId, name: card.name, image: card.image }))
}

function json(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers })
  res.end(JSON.stringify(body))
}

function notFound(res, details) {
  return json(res, 404, { object: 'error', code: 'not_found', status: 404, details })
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', () => resolve(''))
  })
}

/** Answers the fault scenarios that replace every catalog response. Returns true when it did. */
function fault(res) {
  if (scenario === '429') {
    json(
      res,
      429,
      { object: 'error', code: 'too_many_requests', status: 429 },
      { 'retry-after': '30' }
    )
    return true
  }
  if (scenario === '503') {
    json(res, 503, { object: 'error', code: 'unavailable', status: 503 })
    return true
  }
  if (scenario === 'html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<!doctype html><html><body>Mantenimiento programado</body></html>')
    return true
  }
  return false
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', origin)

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
  if (url.pathname.startsWith('/images/') || url.pathname.startsWith('/assets/')) {
    res.writeHead(200, { 'content-type': 'image/png', 'content-length': PIXEL.length })
    return res.end(PIXEL)
  }

  requests.push({
    at: new Date().toISOString(),
    method: req.method,
    path: url.pathname,
    query: url.search,
    userAgent: req.headers['user-agent'] ?? null,
    accept: req.headers.accept ?? null,
    scenario
  })

  if (scenario === 'slow') await new Promise((resolve) => setTimeout(resolve, slowMs))
  if (res.destroyed || fault(res)) return

  if (url.pathname.startsWith('/v2/')) return tcgdex(url, res)
  return scryfall(url, res)
})

function scryfall(url, res) {
  const path = url.pathname
  if (path === '/cards/named') {
    if (scenario === 'ambiguous') {
      return json(res, 404, {
        object: 'error',
        code: 'not_found',
        status: 404,
        type: 'ambiguous',
        details: 'Multiple cards match.'
      })
    }
    const [card] = scryfallPrints()
    return scenario === 'not-found' ? notFound(res, 'No card found.') : json(res, 200, card)
  }
  if (path === '/cards/search') {
    if (scenario === 'not-found') return notFound(res, 'No cards found.')
    const data = scryfallPrints()
    return json(res, 200, { object: 'list', total_cards: data.length, has_more: false, data })
  }
  const byPrint = /^\/cards\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(path)
  if (byPrint) {
    const [, set, number, lang] = byPrint
    const match = scryfallPrints().find(
      (card) => card.set === set && card.collector_number === number
    )
    return lang === 'en' && match && scenario !== 'not-found'
      ? json(res, 200, match)
      : notFound(res, 'No card found.')
  }
  const byId = /^\/cards\/([^/]+)$/.exec(path)
  if (byId) {
    const match = scryfallPrints().find((card) => card.id === byId[1])
    return match ? json(res, 200, match) : notFound(res, 'No card found.')
  }
  return notFound(res, `no route for ${path}`)
}

function tcgdex(url, res) {
  const path = url.pathname.replace(/^\/v2/, '')
  const setMatch = /^\/[^/]+\/sets\/([^/]+)$/.exec(path)
  if (setMatch) {
    const set = TCGDEX_SETS[setMatch[1]]
    return set ? json(res, 200, set) : notFound(res, 'set not found')
  }
  const cardMatch = /^\/[^/]+\/cards\/([^/]+)$/.exec(path)
  if (cardMatch) {
    const card = tcgdexCards().find((candidate) => candidate.id === cardMatch[1])
    return card && scenario !== 'not-found' ? json(res, 200, card) : notFound(res, 'card not found')
  }
  if (/^\/[^/]+\/cards$/.test(path)) {
    return json(res, 200, scenario === 'not-found' ? [] : tcgdexList(url.searchParams))
  }
  return notFound(res, `no route for ${path}`)
}

server.listen(port, '127.0.0.1', () => {
  console.log(`[fake-catalog] ${origin} scenario=${scenario}`)
  console.log(`[fake-catalog] SCRYFALL_BASE_URL=${origin}`)
  console.log(`[fake-catalog] TCGDEX_BASE_URL=${origin}/v2`)
})
