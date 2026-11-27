import { z } from 'zod'
import { CurrencySchema, FinishSchema, GameSchema, IdSchema } from './schemas'

export const CATALOG_SOURCES = ['scryfall', 'tcgdex'] as const
export const CatalogSourceSchema = z.enum(CATALOG_SOURCES)
export type CatalogSource = z.infer<typeof CatalogSourceSchema>

export const CATALOG_LABELS: Record<CatalogSource, string> = {
  scryfall: 'Scryfall',
  tcgdex: 'TCGdex'
}

export const VERIFICATION_STATUSES = ['verified', 'ambiguous', 'unverified'] as const
export const VerificationStatusSchema = z.enum(VERIFICATION_STATUSES)
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>

/** Why a result is unverified. Stable codes; the Spanish text travels in `message`. */
export const VERIFICATION_REASONS = [
  'not_found',
  'unsupported_game',
  'disabled',
  'network',
  'timeout',
  'rate_limited',
  'service_unavailable',
  'invalid_response',
  'cancelled'
] as const
export const VerificationReasonSchema = z.enum(VERIFICATION_REASONS)
export type VerificationReason = z.infer<typeof VerificationReasonSchema>

export const PRICE_REASONS = ['no_price', 'finish_not_offered'] as const
export const PriceReasonSchema = z.enum(PRICE_REASONS)
export type PriceReason = z.infer<typeof PriceReasonSchema>

export const COMPARED_FIELDS = [
  'name',
  'name_en',
  'set_name',
  'set_code',
  'number',
  'rarity'
] as const
export const ComparedFieldSchema = z.enum(COMPARED_FIELDS)
export type ComparedField = z.infer<typeof ComparedFieldSchema>

export const DIFFERENCE_FIELDS = ['name', 'set_name', 'set_code', 'number', 'finish'] as const
export const DifferenceFieldSchema = z.enum(DIFFERENCE_FIELDS)
export type DifferenceField = z.infer<typeof DifferenceFieldSchema>

export const VERIFICATION_NOTES = [
  'language_fallback',
  'language_not_found',
  'cache_recent'
] as const
export const VerificationNoteSchema = z.enum(VERIFICATION_NOTES)
export type VerificationNote = z.infer<typeof VerificationNoteSchema>

/** At most this many candidates are returned for one verification. */
export const MAX_CANDIDATES = 8

const text = (max: number) => z.string().trim().max(max).nullish()

const verifyFields = {
  game: GameSchema,
  name: z.string().trim().min(1).max(300),
  name_en: text(300),
  set_name: text(200),
  set_code: text(50),
  number: text(50),
  lang: text(20),
  finish: FinishSchema.nullish()
}

export const RequestIdSchema = z.uuid()

/** Strict so a URL, host, provider or header sent by the renderer fails validation. */
export const VerifyInputSchema = z.object({ requestId: RequestIdSchema, ...verifyFields }).strict()
export type VerifyInput = z.input<typeof VerifyInputSchema>

export const VerifySavedInputSchema = z
  .object({ requestId: RequestIdSchema, id: IdSchema })
  .strict()
export type VerifySavedInput = z.infer<typeof VerifySavedInputSchema>

export const CatalogCancelInputSchema = z.object({ requestId: RequestIdSchema }).strict()

export const PreviewImageInputSchema = z
  .object({ requestId: RequestIdSchema, url: z.string().max(2000) })
  .strict()
export type PreviewImageInput = z.infer<typeof PreviewImageInputSchema>

export const PreviewImageResultSchema = z.object({
  contentType: z.string(),
  bytes: z.instanceof(Uint8Array)
})
export type PreviewImageResult = z.infer<typeof PreviewImageResultSchema>

export const CandidatePriceSchema = z.object({
  value: z.number().nonnegative().nullable(),
  currency: CurrencySchema,
  updated_at: z.string().nullable(),
  reason: PriceReasonSchema.nullable()
})
export type CandidatePrice = z.infer<typeof CandidatePriceSchema>

export const CandidateSchema = z.object({
  external_id: z.string().min(1),
  name: z.string(),
  name_en: z.string().nullable(),
  set_name: z.string().nullable(),
  set_code: z.string().nullable(),
  number: z.string().nullable(),
  rarity: z.string().nullable(),
  lang: z.string().nullable(),
  finishes: z.array(z.string()),
  image_url: z.string().nullable(),
  price: CandidatePriceSchema,
  differences: z.array(DifferenceFieldSchema)
})
export type Candidate = z.infer<typeof CandidateSchema>

export const VerificationResultSchema = z.object({
  status: VerificationStatusSchema,
  reason: VerificationReasonSchema.nullable(),
  message: z.string().nullable(),
  source: CatalogSourceSchema.nullable(),
  candidates: z.array(CandidateSchema).max(MAX_CANDIDATES),
  notes: z.array(VerificationNoteSchema),
  retryAfterSeconds: z.number().int().nonnegative().optional()
})
export type VerificationResult = z.infer<typeof VerificationResultSchema>

export const SetVerificationInputSchema = z
  .object({ enabled: z.boolean(), currency: CurrencySchema })
  .partial()
  .strict()
export type SetVerificationInput = z.infer<typeof SetVerificationInputSchema>

// ---------------------------------------------------------------------------
// Normalization shared by main (matching) and the renderer (comparison)
// ---------------------------------------------------------------------------

export function normalizeSetCode(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

/**
 * Ignores case, surrounding space, a trailing "/total" and leading zeros of the first digit run,
 * so `058`, `58` and `58/198` are the same number while letters and symbols are kept.
 */
export function normalizeNumber(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim().toLowerCase()
  const withoutTotal = trimmed.replace(/\s*\/.*$/, '')
  return withoutTotal.replace(/^([^0-9]*)0+(?=\d)/, '$1')
}

/** Ignores case, accents, punctuation and repeated whitespace. */
export function normalizeName(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const SCRYFALL_LANGUAGES = [
  'en',
  'es',
  'fr',
  'de',
  'it',
  'pt',
  'ja',
  'ko',
  'ru',
  'zhs',
  'zht',
  'he',
  'la',
  'grc',
  'ar',
  'sa',
  'ph'
] as const
const TCGDEX_LANGUAGES = [
  'en',
  'fr',
  'es',
  'es-mx',
  'it',
  'pt',
  'pt-br',
  'pt-pt',
  'de',
  'nl',
  'pl',
  'ru',
  'ja',
  'ko',
  'zh-tw',
  'zh-cn',
  'th',
  'id'
] as const

const LANGUAGE_ALIASES: Record<CatalogSource, Record<string, string>> = {
  scryfall: {
    zh: 'zhs',
    'zh-cn': 'zhs',
    'zh-tw': 'zht',
    'pt-br': 'pt',
    'pt-pt': 'pt',
    'es-mx': 'es'
  },
  tcgdex: { zh: 'zh-cn', zhs: 'zh-cn', zht: 'zh-tw' }
}

export interface ResolvedLanguage {
  lang: string
  /** True when the card has a language the catalog does not offer and English is used instead. */
  fellBack: boolean
}

/** A blank language means English without a fallback note. */
export function resolveLanguage(
  source: CatalogSource,
  lang: string | null | undefined
): ResolvedLanguage {
  const raw = (lang ?? '').trim().toLowerCase()
  if (raw === '') return { lang: 'en', fellBack: false }
  const supported: readonly string[] = source === 'scryfall' ? SCRYFALL_LANGUAGES : TCGDEX_LANGUAGES
  const candidate = LANGUAGE_ALIASES[source][raw] ?? raw
  if (supported.includes(candidate)) return { lang: candidate, fellBack: false }
  return { lang: 'en', fellBack: true }
}
