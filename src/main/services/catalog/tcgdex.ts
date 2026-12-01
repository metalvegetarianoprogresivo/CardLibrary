import { z } from 'zod'
import {
  MAX_CANDIDATES,
  normalizeName,
  normalizeNumber,
  normalizeSetCode
} from '../../../shared/catalog'
import type { Finish } from '../../../shared/schemas'
import type { CatalogClient, CatalogClientReply } from './cache'
import { CatalogError } from './http'
import type {
  CatalogCard,
  CatalogPort,
  Lookup,
  LookupContext,
  LookupQuery,
  PriceEntry
} from './types'

const SOURCE = 'tcgdex'
const SET_LOOKUP_LIMIT = MAX_CANDIDATES

const LocalIdSchema = z.union([z.string(), z.number()]).transform((value) => String(value))

const BriefSchema = z.object({
  id: z.string().min(1),
  localId: LocalIdSchema.nullish(),
  name: z.string()
})
const BriefListSchema = z.array(BriefSchema)

const SetSchema = z.object({
  id: z.string().min(1),
  name: z.string().nullish(),
  abbreviation: z.object({ official: z.string().nullish() }).nullish(),
  tcgOnline: z.string().nullish()
})

const PriceRowSchema = z.object({ marketPrice: z.number().nullish() }).nullish()
const CardSchema = z.object({
  id: z.string().min(1),
  localId: LocalIdSchema.nullish(),
  name: z.string(),
  image: z.string().nullish(),
  rarity: z.string().nullish(),
  set: z.object({ id: z.string().min(1), name: z.string().nullish() }).nullish(),
  variants: z
    .object({
      normal: z.boolean().nullish(),
      reverse: z.boolean().nullish(),
      holo: z.boolean().nullish()
    })
    .nullish(),
  pricing: z
    .object({
      tcgplayer: z
        .object({
          updated: z.string().nullish(),
          normal: PriceRowSchema,
          holofoil: PriceRowSchema,
          'reverse-holofoil': PriceRowSchema
        })
        .nullish(),
      cardmarket: z
        .object({
          updated: z.string().nullish(),
          trend: z.number().nullish(),
          'trend-holo': z.number().nullish()
        })
        .nullish()
    })
    .nullish()
})

type TcgdexBrief = z.infer<typeof BriefSchema>
type TcgdexSet = z.infer<typeof SetSchema>
type TcgdexCard = z.infer<typeof CardSchema>

interface SetInfo {
  id: string
  name: string | null
  codes: string[]
  officialCode: string | null
}

export function createTcgdexPort(args: { client: CatalogClient }): CatalogPort {
  const { client } = args

  async function request(
    ctx: LookupContext,
    lang: string,
    path: string,
    query: Record<string, string>,
    kind: 'card' | 'set'
  ): Promise<CatalogClientReply> {
    const reply = await client.get(`/${lang}${path}`, query, {
      signal: ctx.signal,
      spacing: 'standard',
      kind,
      refresh: kind === 'card' && ctx.refresh
    })
    if (kind === 'card' && reply.recent) ctx.notes.add('cache_recent')
    return reply
  }

  async function setInfo(ctx: LookupContext, lang: string, setId: string): Promise<SetInfo | null> {
    const reply = await request(ctx, lang, `/sets/${encodeURIComponent(setId)}`, {}, 'set')
    if (!reply.found) return null
    const parsed = SetSchema.safeParse(reply.data)
    if (!parsed.success) throw new CatalogError('invalid_response', SOURCE)
    const set: TcgdexSet = parsed.data
    const officialCode = set.abbreviation?.official ?? null
    return {
      id: set.id,
      name: set.name ?? null,
      codes: [set.id, officialCode, set.tcgOnline ?? null].filter(isPresent),
      officialCode
    }
  }

  function mapCard(raw: TcgdexCard, set: SetInfo | null, lang: string): CatalogCard {
    const tcgplayer = raw.pricing?.tcgplayer
    const cardmarket = raw.pricing?.cardmarket
    return {
      externalId: `${SOURCE}:${lang}:${raw.id}`,
      source: SOURCE,
      name: raw.name,
      nameEn: lang === 'en' ? raw.name : null,
      setName: set?.name ?? raw.set?.name ?? null,
      setCode: set?.officialCode ?? null,
      number: raw.localId ?? null,
      rarity: raw.rarity ?? null,
      lang,
      releasedAt: null,
      finishes: mapFinishes(raw.variants),
      imageUrl: imageUrl(raw.image),
      prices: {
        USD: {
          normal: priceEntry(tcgplayer?.normal?.marketPrice, tcgplayer?.updated),
          holo: priceEntry(tcgplayer?.holofoil?.marketPrice, tcgplayer?.updated),
          reverse: priceEntry(tcgplayer?.['reverse-holofoil']?.marketPrice, tcgplayer?.updated)
        },
        EUR: {
          normal: priceEntry(cardmarket?.trend, cardmarket?.updated),
          holo: priceEntry(cardmarket?.['trend-holo'], cardmarket?.updated),
          reverse: priceEntry(cardmarket?.['trend-holo'], cardmarket?.updated)
        }
      }
    }
  }

  async function fetchCard(
    ctx: LookupContext,
    lang: string,
    id: string
  ): Promise<TcgdexCard | null> {
    const reply = await request(ctx, lang, `/cards/${encodeURIComponent(id)}`, {}, 'card')
    if (!reply.found) return null
    const parsed = CardSchema.safeParse(reply.data)
    if (!parsed.success) throw new CatalogError('invalid_response', SOURCE)
    return parsed.data
  }

  async function searchByName(
    ctx: LookupContext,
    query: LookupQuery,
    lang: string,
    name: string
  ): Promise<TcgdexBrief[]> {
    const params: Record<string, string> = { name }
    if (query.number) params.localId = query.number.trim().replace(/\s*\/.*$/, '')
    const reply = await request(ctx, lang, '/cards', params, 'card')
    if (!reply.found) return []
    const parsed = BriefListSchema.safeParse(reply.data)
    if (!parsed.success) throw new CatalogError('invalid_response', SOURCE)
    return parsed.data.filter((brief) =>
      query.number ? normalizeNumber(brief.localId) === normalizeNumber(query.number) : true
    )
  }

  async function lookupByName(ctx: LookupContext, query: LookupQuery): Promise<Lookup> {
    const attempts: { lang: string; name: string; englishFallback: boolean }[] = [
      { lang: query.lang, name: query.name, englishFallback: false }
    ]
    if (query.lang !== 'en' && query.nameEn) {
      attempts.push({ lang: 'en', name: query.nameEn, englishFallback: true })
    }

    for (const attempt of attempts) {
      const briefs = await searchByName(ctx, query, attempt.lang, attempt.name)
      if (briefs.length === 0) continue
      const cards = await detailCandidates(ctx, query, attempt.lang, briefs)
      if (cards.length === 0) continue
      return { cards, englishFallback: attempt.englishFallback, fuzzy: false }
    }
    return { cards: [], englishFallback: false, fuzzy: false }
  }

  async function detailCandidates(
    ctx: LookupContext,
    query: LookupQuery,
    lang: string,
    briefs: TcgdexBrief[]
  ): Promise<CatalogCard[]> {
    const setIds = unique(briefs.map((brief) => setIdOf(brief.id))).slice(0, SET_LOOKUP_LIMIT)
    const setMap = new Map<string, SetInfo | null>()
    for (const setId of setIds) {
      setMap.set(setId, await setInfo(ctx, lang, setId))
    }

    const narrowing = Boolean(query.setCode || query.setName)
    const kept = briefs.filter((brief) => {
      if (!narrowing) return true
      return matchesSet(setMap.get(setIdOf(brief.id)) ?? null, query)
    })

    const cards: CatalogCard[] = []
    for (const brief of kept.slice(0, MAX_CANDIDATES)) {
      const card = await fetchCard(ctx, lang, brief.id)
      if (!card) continue
      const setId = card.set?.id ?? setIdOf(brief.id)
      const info = setMap.get(setId) ?? (await setInfo(ctx, lang, setId))
      cards.push(mapCard(card, info, lang))
    }
    return cards
  }

  return {
    source: SOURCE,

    async byIdentifier(externalId, ctx) {
      const match = /^tcgdex:([a-z-]+):(.+)$/.exec(externalId)
      if (!match) return { cards: [], englishFallback: false, fuzzy: false }
      const lang = match[1]!
      const id = match[2]!
      const card = await fetchCard(ctx, lang, id)
      if (!card) return { cards: [], englishFallback: false, fuzzy: false }
      const info = await setInfo(ctx, lang, card.set?.id ?? setIdOf(card.id))
      return { cards: [mapCard(card, info, lang)], englishFallback: false, fuzzy: false }
    },

    async byPrint(query, ctx) {
      if (!query.setCode || !query.number)
        return { cards: [], englishFallback: false, fuzzy: false }
      return lookupByName(ctx, query)
    },

    async byName(query, ctx) {
      return lookupByName(ctx, query)
    }
  }
}

function matchesSet(info: SetInfo | null, query: LookupQuery): boolean {
  if (!info) return false
  if (query.setCode) {
    const code = normalizeSetCode(query.setCode)
    if (info.codes.some((value) => normalizeSetCode(value) === code)) return true
  }
  if (query.setName && info.name) {
    return normalizeName(info.name) === normalizeName(query.setName)
  }
  return false
}

function setIdOf(cardId: string): string {
  const index = cardId.lastIndexOf('-')
  return index > 0 ? cardId.slice(0, index) : cardId
}

function mapFinishes(variants: TcgdexCard['variants']): Finish[] {
  const finishes: Finish[] = []
  if (variants?.normal) finishes.push('Normal')
  if (variants?.holo) finishes.push('Holo')
  if (variants?.reverse) finishes.push('Reverse holo')
  return finishes.length > 0 ? finishes : ['Normal']
}

function imageUrl(base: string | null | undefined): string | null {
  if (!base) return null
  return /\.(webp|png|jpg)$/i.test(base) ? base : `${base}/high.webp`
}

function priceEntry(
  value: number | null | undefined,
  updated: string | null | undefined
): PriceEntry {
  return { value: value ?? null, updatedAt: updated ?? null }
}

function unique(values: string[]): string[] {
  return [...new Set(values)]
}

function isPresent(value: string | null | undefined): value is string {
  return typeof value === 'string' && value !== ''
}
