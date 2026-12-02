import { z } from 'zod'

export const GAMES = ['mtg', 'pokemon', 'otro'] as const
export const FINISHES = ['Normal', 'Foil', 'Reverse holo', 'Holo', 'Otro'] as const
export const CONDITIONS = ['NM', 'LP', 'MP', 'HP', 'DMG'] as const
export const SORT_FIELDS = ['name', 'set', 'number', 'rarity', 'created_at'] as const
export const SORT_DIRECTIONS = ['asc', 'desc'] as const

export const GameSchema = z.enum(GAMES)
export const FinishSchema = z.enum(FINISHES)
export const ConditionSchema = z.enum(CONDITIONS)
export const SortFieldSchema = z.enum(SORT_FIELDS)
export const SortDirectionSchema = z.enum(SORT_DIRECTIONS)

export type Game = z.infer<typeof GameSchema>
export type Finish = z.infer<typeof FinishSchema>
export type Condition = z.infer<typeof ConditionSchema>
export type SortField = z.infer<typeof SortFieldSchema>
export type SortDirection = z.infer<typeof SortDirectionSchema>

export const IdSchema = z.number().int().positive()

const requiredText = (max: number) => z.string().trim().min(1).max(max)

/** Optional free text: blank strings and null/undefined all normalise to null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value === undefined || value === null || value === '' ? null : value))

// ---------------------------------------------------------------------------
// Folders
// ---------------------------------------------------------------------------

export const FolderSchema = z.object({
  id: IdSchema,
  name: z.string(),
  place: z.string().nullable(),
  parent_id: IdSchema.nullable(),
  created_at: z.string()
})
export type Folder = z.infer<typeof FolderSchema>

export const FolderCreateInputSchema = z.object({
  name: requiredText(200),
  place: optionalText(500),
  parent_id: IdSchema.nullish().transform((value) => value ?? null)
})
export type FolderCreateInput = z.infer<typeof FolderCreateInputSchema>

export const FolderUpdatePatchSchema = z
  .object({
    name: requiredText(200),
    place: optionalText(500),
    parent_id: IdSchema.nullable()
  })
  .partial()
  .strict()

export const FolderUpdateInputSchema = z.object({
  id: IdSchema,
  patch: FolderUpdatePatchSchema
})
export type FolderUpdateInput = z.infer<typeof FolderUpdateInputSchema>

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

export const CardSchema = z.object({
  id: IdSchema,
  game: GameSchema,
  name: z.string(),
  name_en: z.string().nullable(),
  set_name: z.string().nullable(),
  set_code: z.string().nullable(),
  number: z.string().nullable(),
  rarity: z.string().nullable(),
  type: z.string().nullable(),
  lang: z.string().nullable(),
  finish: FinishSchema,
  condition: ConditionSchema,
  qty: z.number().int().min(1),
  folder_id: IdSchema.nullable(),
  position: z.string().nullable(),
  image_path: z.string().nullable(),
  official_image_url: z.string().nullable(),
  external_id: z.string().nullable(),
  price_ref: z.number().nullable(),
  price_currency: z.string().nullable(),
  price_updated_at: z.string().nullable(),
  notes: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string()
})
export type Card = z.infer<typeof CardSchema>

export const CardCreateInputSchema = z.object({
  game: GameSchema,
  name: requiredText(300),
  name_en: optionalText(300),
  set_name: optionalText(200),
  set_code: optionalText(50),
  number: optionalText(50),
  rarity: optionalText(100),
  type: optionalText(200),
  lang: optionalText(20),
  finish: FinishSchema.default('Normal'),
  condition: ConditionSchema.default('NM'),
  qty: z.number().int().min(1).max(1_000_000).default(1),
  folder_id: IdSchema.nullish().transform((value) => value ?? null),
  position: optionalText(200),
  image_path: optionalText(500),
  official_image_url: optionalText(1000),
  external_id: optionalText(200),
  price_ref: z
    .number()
    .finite()
    .nonnegative()
    .nullish()
    .transform((value) => value ?? null),
  price_currency: optionalText(10),
  price_updated_at: optionalText(40),
  notes: optionalText(5000)
})
export type CardCreateInput = z.infer<typeof CardCreateInputSchema>
export type CardCreateRequest = z.input<typeof CardCreateInputSchema>

export const CardUpdatePatchSchema = z
  .object({
    game: GameSchema,
    name: requiredText(300),
    name_en: optionalText(300),
    set_name: optionalText(200),
    set_code: optionalText(50),
    number: optionalText(50),
    rarity: optionalText(100),
    type: optionalText(200),
    lang: optionalText(20),
    finish: FinishSchema,
    condition: ConditionSchema,
    qty: z.number().int().min(1).max(1_000_000),
    folder_id: IdSchema.nullable(),
    position: optionalText(200),
    image_path: optionalText(500),
    official_image_url: optionalText(1000),
    external_id: optionalText(200),
    price_ref: z.number().finite().nonnegative().nullable(),
    price_currency: optionalText(10),
    price_updated_at: optionalText(40),
    notes: optionalText(5000)
  })
  .partial()
  .strict()
export type CardUpdatePatch = z.infer<typeof CardUpdatePatchSchema>

export const CardUpdateInputSchema = z.object({
  id: IdSchema,
  patch: CardUpdatePatchSchema
})
export type CardUpdateInput = z.infer<typeof CardUpdateInputSchema>

export const IdRequestSchema = z.object({ id: IdSchema })
export type IdRequest = z.infer<typeof IdRequestSchema>

export const CardListInputSchema = z.object({
  query: z.string().max(200).optional(),
  game: GameSchema.optional(),
  folder_id: IdSchema.optional(),
  include_descendants: z.boolean().default(false),
  sort_by: SortFieldSchema.default('name'),
  sort_dir: SortDirectionSchema.default('asc')
})
export type CardListInput = z.infer<typeof CardListInputSchema>
export type CardListRequest = z.input<typeof CardListInputSchema>

export const CardSearchInputSchema = CardListInputSchema.extend({
  query: z.string().max(200)
})
export type CardSearchRequest = z.input<typeof CardSearchInputSchema>

export const BULK_MOVE_MAX_CARDS = 500

/**
 * Bulk move: omit `position` to keep each card's current position; pass null/blank to clear;
 * pass a non-empty string to set the same position on every moved card.
 */
export const CardBulkMoveInputSchema = z
  .object({
    card_ids: z
      .array(IdSchema)
      .min(1)
      .max(BULK_MOVE_MAX_CARDS)
      .transform((ids) => [...new Set(ids)]),
    folder_id: IdSchema.nullable(),
    position: z
      .string()
      .trim()
      .max(200)
      .nullish()
      .transform((value) => {
        if (value === undefined) return undefined
        if (value === null || value === '') return null
        return value
      })
  })
  .strict()
export type CardBulkMoveInput = z.infer<typeof CardBulkMoveInputSchema>
export type CardBulkMoveRequest = z.input<typeof CardBulkMoveInputSchema>

export const CardBulkMoveResultSchema = z.object({
  moved: z.number().int().nonnegative(),
  merged: z.number().int().nonnegative()
})
export type CardBulkMoveResult = z.infer<typeof CardBulkMoveResultSchema>

export const FolderStatsEntrySchema = z.object({
  id: IdSchema,
  direct_card_count: z.number().int().nonnegative(),
  child_folder_count: z.number().int().nonnegative()
})
export type FolderStatsEntry = z.infer<typeof FolderStatsEntrySchema>

// ---------------------------------------------------------------------------
// Settings and camera
// ---------------------------------------------------------------------------

export const PROVIDERS = ['anthropic', 'openai'] as const
export const ProviderIdSchema = z.enum(PROVIDERS)
export type ProviderId = z.infer<typeof ProviderIdSchema>

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI'
}

/** Current vision-capable defaults. Both are editable per provider in Ajustes. */
export const DEFAULT_MODELS: Record<ProviderId, string> = {
  anthropic: 'claude-sonnet-5-5',
  openai: 'gpt-6.1-terra'
}

export const DEFAULT_PROVIDER: ProviderId = 'anthropic'

export const ProviderViewSchema = z.object({
  hasApiKey: z.boolean(),
  apiKeyHint: z.string().nullable(),
  model: z.string(),
  defaultModel: z.string()
})
export type ProviderView = z.infer<typeof ProviderViewSchema>

export const CURRENCIES = ['USD', 'EUR'] as const
export const CurrencySchema = z.enum(CURRENCIES)
export type Currency = z.infer<typeof CurrencySchema>
export const DEFAULT_CURRENCY: Currency = 'USD'

export const VerificationSettingsSchema = z.object({
  enabled: z.boolean(),
  currency: CurrencySchema
})
export type VerificationSettings = z.infer<typeof VerificationSettingsSchema>

export const DEFAULT_VERIFICATION: VerificationSettings = {
  enabled: true,
  currency: DEFAULT_CURRENCY
}

export const SettingsViewSchema = z.object({
  activeProvider: ProviderIdSchema,
  providers: z.object({ anthropic: ProviderViewSchema, openai: ProviderViewSchema }),
  verification: VerificationSettingsSchema
})
export type SettingsView = z.infer<typeof SettingsViewSchema>

export const SetActiveProviderInputSchema = z.object({ provider: ProviderIdSchema })

export const SetApiKeyInputSchema = z.object({
  provider: ProviderIdSchema,
  apiKey: z.string().trim().min(1, 'La clave no puede estar vacía').max(500)
})

export const ProviderRequestSchema = z.object({ provider: ProviderIdSchema })
export type ProviderRequest = z.infer<typeof ProviderRequestSchema>

/** A null model restores the provider's default. */
export const SetModelInputSchema = z.object({
  provider: ProviderIdSchema,
  model: z.string().trim().min(1, 'El modelo no puede estar vacío').max(200).nullable()
})

export interface TestConnectionResult {
  provider: ProviderId
  model: string
}

export const CAMERA_PLATFORMS = ['darwin', 'win32', 'linux'] as const
export type CameraPlatform = (typeof CAMERA_PLATFORMS)[number]

export const CameraAccessStatusSchema = z.enum(['granted', 'denied', 'restricted'])
export type CameraAccessStatus = z.infer<typeof CameraAccessStatusSchema>

export interface CameraAccessResult {
  status: CameraAccessStatus
  platform: CameraPlatform
}
