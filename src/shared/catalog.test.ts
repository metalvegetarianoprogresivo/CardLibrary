import { describe, expect, it } from 'vitest'
import {
  CandidateSchema,
  CatalogCancelInputSchema,
  MAX_CANDIDATES,
  PreviewImageInputSchema,
  SetVerificationInputSchema,
  VERIFICATION_REASONS,
  VerificationResultSchema,
  VerifyInputSchema,
  VerifySavedInputSchema
} from './catalog'
import { allChannels } from './channels'
import { REQUEST_SCHEMAS } from './contract'
import { SettingsViewSchema } from './schemas'

const requestId = '3f1b6c2e-9d1a-4d57-8d38-6a1f0f4f8a11'

const candidate = {
  external_id: 'scryfall:d573ef03-4730-45aa-93dd-e45ac1dbaf4a',
  name: 'Lightning Bolt',
  name_en: 'Lightning Bolt',
  set_name: 'Limited Edition Alpha',
  set_code: 'lea',
  number: '161',
  rarity: 'Common',
  lang: 'en',
  finishes: ['nonfoil'],
  image_url: 'https://cards.scryfall.io/normal/front/d/5/x.jpg',
  price: { value: 630, currency: 'USD', updated_at: '2026-11-27T00:00:00.000Z', reason: null },
  differences: []
}

describe('VerifyInputSchema', () => {
  it('accepts card text fields and normalizes nothing it should not', () => {
    const parsed = VerifyInputSchema.parse({ requestId, game: 'mtg', name: ' Lightning Bolt ' })
    expect(parsed.name).toBe('Lightning Bolt')
  })

  it.each(['url', 'host', 'provider', 'headers', 'apiKey', 'image'])(
    'rejects the extra field %s',
    (field) => {
      const result = VerifyInputSchema.safeParse({
        requestId,
        game: 'mtg',
        name: 'Lightning Bolt',
        [field]: 'https://evil.example'
      })
      expect(result.success).toBe(false)
    }
  )

  it('requires a uuid request id, a known game and a name', () => {
    expect(VerifyInputSchema.safeParse({ requestId: 'x', game: 'mtg', name: 'A' }).success).toBe(
      false
    )
    expect(VerifyInputSchema.safeParse({ requestId, game: 'yugioh', name: 'A' }).success).toBe(
      false
    )
    expect(VerifyInputSchema.safeParse({ requestId, game: 'mtg', name: '  ' }).success).toBe(false)
  })

  it('rejects oversized text', () => {
    const long = 'x'.repeat(301)
    expect(VerifyInputSchema.safeParse({ requestId, game: 'mtg', name: long }).success).toBe(false)
  })
})

describe('other catalog requests', () => {
  it('verify-saved takes only an id and a request id', () => {
    expect(VerifySavedInputSchema.safeParse({ requestId, id: 3 }).success).toBe(true)
    expect(VerifySavedInputSchema.safeParse({ requestId, id: 3, name: 'x' }).success).toBe(false)
    expect(VerifySavedInputSchema.safeParse({ requestId, id: 0 }).success).toBe(false)
  })

  it('cancel and preview are strict', () => {
    expect(CatalogCancelInputSchema.safeParse({ requestId }).success).toBe(true)
    expect(CatalogCancelInputSchema.safeParse({ requestId, extra: 1 }).success).toBe(false)
    expect(
      PreviewImageInputSchema.safeParse({ requestId, url: 'https://x.test/a.jpg' }).success
    ).toBe(true)
    expect(
      PreviewImageInputSchema.safeParse({ requestId, url: 'https://x.test/a.jpg', a: 1 }).success
    ).toBe(false)
  })
})

describe('VerificationResultSchema', () => {
  const base = { reason: null, message: null, source: 'scryfall', candidates: [], notes: [] }

  it('round-trips every status and every reason code', () => {
    for (const status of ['verified', 'ambiguous'] as const) {
      expect(
        VerificationResultSchema.safeParse({ ...base, status, candidates: [candidate] }).success
      ).toBe(true)
    }
    for (const reason of VERIFICATION_REASONS) {
      const result = VerificationResultSchema.parse({
        ...base,
        status: 'unverified',
        reason,
        message: 'x',
        source: null
      })
      expect(result.reason).toBe(reason)
    }
  })

  it('rejects an unknown reason, source or status', () => {
    expect(
      VerificationResultSchema.safeParse({ ...base, status: 'unverified', reason: 'boom' }).success
    ).toBe(false)
    expect(
      VerificationResultSchema.safeParse({ ...base, status: 'verified', source: 'x' }).success
    ).toBe(false)
    expect(VerificationResultSchema.safeParse({ ...base, status: 'maybe' }).success).toBe(false)
  })

  it('caps candidates', () => {
    const many = Array.from({ length: MAX_CANDIDATES + 1 }, () => candidate)
    expect(
      VerificationResultSchema.safeParse({ ...base, status: 'ambiguous', candidates: many }).success
    ).toBe(false)
  })

  it('accepts a null price with a reason', () => {
    const parsed = CandidateSchema.parse({
      ...candidate,
      price: { value: null, currency: 'EUR', updated_at: null, reason: 'no_price' }
    })
    expect(parsed.price.value).toBeNull()
  })
})

describe('settings contract', () => {
  it('only USD and EUR are accepted as currency', () => {
    expect(SetVerificationInputSchema.safeParse({ currency: 'EUR' }).success).toBe(true)
    expect(SetVerificationInputSchema.safeParse({ enabled: false }).success).toBe(true)
    expect(SetVerificationInputSchema.safeParse({ currency: 'MXN' }).success).toBe(false)
    expect(SetVerificationInputSchema.safeParse({ currency: 'EUR', key: 'x' }).success).toBe(false)
  })

  it('the settings view carries the verification block', () => {
    const provider = { hasApiKey: false, apiKeyHint: null, model: 'm', defaultModel: 'm' }
    const view = {
      activeProvider: 'anthropic',
      providers: { anthropic: provider, openai: provider },
      verification: { enabled: true, currency: 'USD' }
    }
    expect(SettingsViewSchema.safeParse(view).success).toBe(true)
    expect(SettingsViewSchema.safeParse({ ...view, verification: undefined }).success).toBe(false)
  })

  it('every channel has a request schema', () => {
    for (const channel of allChannels()) expect(REQUEST_SCHEMAS).toHaveProperty([channel])
  })
})
