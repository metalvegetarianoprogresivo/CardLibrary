import { z } from 'zod'
import { MAX_CANDIDATES } from '../../../shared/catalog'
import type { Finish } from '../../../shared/schemas'
import type { CatalogClient, CatalogClientReply } from './cache'
import { CatalogError } from './http'
import type { Spacing } from './http'
import type {
  CatalogCard,
  CatalogPort,
  Lookup,
  LookupContext,
  LookupQuery,
  PriceEntry,
  PriceSlot
} from './types'

const ScryfallCardSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  printed_name: z.string().nullish(),
  lang: z.string().nullish(),
  set: z.string().min(1),
  set_name: z.string().nullish(),
  collector_number: z.string().nullish(),
  rarity: z.string().nullish(),
  released_at: z.string().nullish(),
  finishes: z.array(z.string()).nullish(),
  image_uris: z.object({ normal: z.string().nullish() }).nullish(),
  card_faces: z
    .array(z.object({ image_uris: z.object({ normal: z.string().nullish() }).nullish() }))
    .nullish(),
  prices: z.record(z.string(), z.string().nullish()).nullish()
})
type ScryfallCard = z.infer<typeof ScryfallCardSchema>

const ScryfallListSchema = z.object({ data: z.array(ScryfallCardSchema) })

const SOURCE = 'scryfall'

export function createScryfallPort(args: {
  client: CatalogClient
  now: () => number
}): CatalogPort {
  const { client, now } = args

  async function request(
    ctx: LookupContext,
    path: string,
    query: Record<string, string>,
    spacing: Spacing
  ): Promise<CatalogClientReply> {
    const reply = await client.get(path, query, {
      signal: ctx.signal,
      spacing,
      kind: 'card',
      refresh: ctx.refresh
    })
    if (reply.recent) ctx.notes.add('cache_recent')
    return reply
  }

  function mapCard(raw: ScryfallCard, updatedAt: string): CatalogCard {
    return {
      externalId: `${SOURCE}:${raw.id}`,
      source: SOURCE,
      name: raw.printed_name ?? raw.name,
      nameEn: raw.name,
      setName: raw.set_name ?? null,
      setCode: raw.set.toUpperCase(),
      number: raw.collector_number ?? null,
      rarity: raw.rarity ?? null,
      lang: raw.lang ?? null,
      releasedAt: raw.released_at ?? null,
      finishes: mapFinishes(raw.finishes),
      imageUrl: raw.image_uris?.normal ?? raw.card_faces?.[0]?.image_uris?.normal ?? null,
      prices: {
        USD: priceSlots(raw.prices, 'usd', updatedAt),
        EUR: priceSlots(raw.prices, 'eur', updatedAt)
      }
    }
  }

  function parseOne(data: unknown, now: number): CatalogCard {
    const parsed = ScryfallCardSchema.safeParse(data)
    if (!parsed.success) throw new CatalogError('invalid_response', SOURCE)
    return mapCard(parsed.data, new Date(now).toISOString())
  }

  function parseList(data: unknown, now: number): CatalogCard[] {
    const parsed = ScryfallListSchema.safeParse(data)
    if (!parsed.success) throw new CatalogError('invalid_response', SOURCE)
    const updatedAt = new Date(now).toISOString()
    return parsed.data.data.slice(0, MAX_CANDIDATES).map((card) => mapCard(card, updatedAt))
  }

  async function search(ctx: LookupContext, q: string): Promise<CatalogCard[]> {
    const reply = await request(
      ctx,
      '/cards/search',
      { format: 'json', q: `${q} unique:prints`, order: 'released', dir: 'desc' },
      'search'
    )
    if (!reply.found) return []
    return parseList(reply.data, now())
  }

  function exactName(name: string): string {
    return `!"${name.replace(/"/g, '').trim()}"`
  }

  return {
    source: SOURCE,

    async byIdentifier(externalId, ctx) {
      const id = externalId.replace(/^scryfall:/, '')
      const reply = await request(
        ctx,
        `/cards/${encodeURIComponent(id)}`,
        { format: 'json' },
        'standard'
      )
      if (!reply.found) return empty(false)
      return { cards: [parseOne(reply.data, now())], englishFallback: false, fuzzy: false }
    },

    async byPrint(query: LookupQuery, ctx) {
      if (!query.setCode || !query.number) return empty(false)
      const setCode = encodeURIComponent(query.setCode.toLowerCase())
      const numbers = unique([query.number.trim(), query.number.trim().replace(/^0+(?=\d)/, '')])
      const langs = query.lang === 'en' ? ['en'] : [query.lang, 'en']
      for (const number of numbers) {
        for (const [index, lang] of langs.entries()) {
          const reply = await request(
            ctx,
            `/cards/${setCode}/${encodeURIComponent(number)}/${lang}`,
            { format: 'json' },
            'standard'
          )
          if (reply.found) {
            return {
              cards: [parseOne(reply.data, now())],
              englishFallback: index > 0,
              fuzzy: false
            }
          }
        }
      }
      return empty(false)
    },

    async byName(query, ctx) {
      const names = unique([query.nameEn, query.name].filter(isPresent))
      for (const name of names) {
        const reply = await request(
          ctx,
          '/cards/named',
          {
            format: 'json',
            fuzzy: name,
            ...(query.setCode ? { set: query.setCode.toLowerCase() } : {})
          },
          'search'
        )
        if (reply.found) {
          const hit = parseOne(reply.data, now())
          const prints = await search(ctx, exactName(hit.nameEn ?? hit.name))
          return { cards: prints.length > 0 ? prints : [hit], englishFallback: false, fuzzy: true }
        }
        if (isAmbiguous(reply.data)) {
          const prints = await search(ctx, name.replace(/"/g, '').trim())
          return { cards: prints, englishFallback: false, fuzzy: true }
        }
      }
      return empty(true)
    }
  }

  function empty(fuzzy: boolean): Lookup {
    return { cards: [], englishFallback: false, fuzzy }
  }
}

function isAmbiguous(data: unknown): boolean {
  return (
    typeof data === 'object' && data !== null && (data as { type?: unknown }).type === 'ambiguous'
  )
}

function mapFinishes(list: string[] | null | undefined): Finish[] {
  const finishes: Finish[] = []
  for (const value of list ?? ['nonfoil']) {
    const finish =
      value === 'nonfoil'
        ? 'Normal'
        : value === 'foil'
          ? 'Foil'
          : value === 'etched'
            ? 'Otro'
            : null
    if (finish && !finishes.includes(finish)) finishes.push(finish)
  }
  return finishes.length > 0 ? finishes : ['Normal']
}

function priceSlots(
  raw: Record<string, string | null | undefined> | null | undefined,
  currency: 'usd' | 'eur',
  updatedAt: string
): Partial<Record<PriceSlot, PriceEntry>> {
  const slots: Partial<Record<PriceSlot, PriceEntry>> = {}
  const keys: [PriceSlot, string][] = [
    ['normal', currency],
    ['foil', `${currency}_foil`],
    ['etched', `${currency}_etched`]
  ]
  for (const [slot, key] of keys) {
    if (raw && key in raw) slots[slot] = { value: toNumber(raw[key]), updatedAt }
  }
  return slots
}

function toNumber(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter((value) => value !== ''))]
}

function isPresent(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim() !== ''
}
