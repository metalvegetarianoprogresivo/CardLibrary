// Opt-in smoke test against the real Scryfall and TCGdex APIs: `npm run catalog:smoke`.
// It is not part of `npm test`. It uses the real headers, spacing and parsing of the app, an in-memory
// database and a handful of lookups, and reports drift when an API stops matching what the adapters expect.
import { openDatabase } from '../src/main/db/database'
import { resolveCatalogConfig } from '../src/main/services/catalog/config'
import { createCatalogService } from '../src/main/services/catalog/service'
import { VerificationResultSchema } from '../src/shared/catalog'
import type { VerificationResult, VerifyInput } from '../src/shared/catalog'

interface Case {
  label: string
  input: Omit<VerifyInput, 'requestId'>
  expect: { status: VerificationResult['status']; source: 'scryfall' | 'tcgdex' }
}

const CASES: Case[] = [
  {
    label: 'Magic: Lightning Bolt LEA 161 (exact print)',
    input: {
      game: 'mtg',
      name: 'Lightning Bolt',
      name_en: 'Lightning Bolt',
      set_name: 'Limited Edition Alpha',
      set_code: 'LEA',
      number: '161',
      lang: 'en',
      finish: 'Normal'
    },
    expect: { status: 'verified', source: 'scryfall' }
  },
  {
    label: 'Magic: Lightning Bolt by name only (several prints)',
    input: { game: 'mtg', name: 'Lightning Bolt', lang: 'en', finish: 'Normal' },
    expect: { status: 'ambiguous', source: 'scryfall' }
  },
  {
    label: 'Pokemon: Pikachu Base Set 58/102',
    input: {
      game: 'pokemon',
      name: 'Pikachu',
      name_en: 'Pikachu',
      set_name: 'Base Set',
      set_code: 'BS',
      number: '58/102',
      lang: 'en',
      finish: 'Normal'
    },
    expect: { status: 'verified', source: 'tcgdex' }
  },
  {
    label: 'Magic: card that does not exist',
    input: { game: 'mtg', name: 'Zzyzx Not A Real Card', lang: 'en' },
    expect: { status: 'unverified', source: 'scryfall' }
  }
]

async function main(): Promise<void> {
  const db = openDatabase(':memory:')
  const config = resolveCatalogConfig({ isPackaged: true, env: {}, version: 'smoke' })
  const service = createCatalogService({
    db,
    settings: { view: () => ({ verification: { enabled: true, currency: 'USD' } }) },
    config,
    fetch: globalThis.fetch as never,
    log: (line) => console.log(`    log: ${line}`)
  })

  console.log(`User-Agent: ${config.userAgent}`)
  const drift: string[] = []
  for (const testCase of CASES) {
    const started = Date.now()
    const result = await service.verify({ requestId: crypto.randomUUID(), ...testCase.input })
    const ms = Date.now() - started
    const parsed = VerificationResultSchema.safeParse(result)
    const first = result.candidates[0]
    const price =
      first?.price.value !== null && first
        ? `${first.price.value} ${first.price.currency}`
        : 'sin precio'
    console.log(
      `- ${testCase.label}\n    ${result.status}${result.reason ? ` (${result.reason})` : ''} via ${result.source ?? '-'}; ${result.candidates.length} candidatos; ${price}; ${ms} ms`
    )
    if (!parsed.success) drift.push(`${testCase.label}: el resultado no cumple el esquema`)
    if (result.reason === 'invalid_response')
      drift.push(`${testCase.label}: respuesta inválida del servicio`)
    if (result.status !== testCase.expect.status) {
      drift.push(
        `${testCase.label}: se esperaba ${testCase.expect.status} y se obtuvo ${result.status}`
      )
    } else if (result.source !== testCase.expect.source) {
      drift.push(
        `${testCase.label}: fuente ${result.source}, se esperaba ${testCase.expect.source}`
      )
    }
  }

  if (drift.length > 0) {
    console.error('\nPosible cambio en las APIs (drift):')
    for (const line of drift) console.error(`  * ${line}`)
    process.exitCode = 1
    return
  }
  console.log('\nSin drift: las APIs responden como esperan los adaptadores.')
}

void main()
