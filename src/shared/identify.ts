import { z } from 'zod'
import {
  CardCreateInputSchema,
  CardSchema,
  ConditionSchema,
  FinishSchema,
  GameSchema,
  ProviderIdSchema
} from './schemas'

/** Identification below this confidence is flagged for a careful review. Same for every provider. */
export const LOW_CONFIDENCE_THRESHOLD = 0.7

/** Longest side, in pixels, of the copy of a capture that is sent to a vision provider. */
export const MAX_PROVIDER_IMAGE_SIDE = 1568
export const PROVIDER_JPEG_QUALITY = 85

/** Largest capture accepted by main, both to identify and to save. */
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024

export const CARD_FIELDS = [
  'game',
  'name',
  'name_en',
  'set_name',
  'set_code',
  'number',
  'rarity',
  'type',
  'lang',
  'finish',
  'condition'
] as const
export const CardFieldSchema = z.enum(CARD_FIELDS)
export type CardField = z.infer<typeof CardFieldSchema>

export const IDENTIFY_STATUSES = ['identified', 'not_a_card', 'unreadable'] as const

/** Maximum lengths come from the card form so identified data always fits the database fields. */
export const FIELD_LIMITS = {
  name: 300,
  name_en: 300,
  set_name: 200,
  set_code: 50,
  number: 50,
  rarity: 100,
  type: 200,
  lang: 20,
  reason: 500
} as const

const nullableText = z.string().nullable()

/**
 * The single schema both providers are asked to follow. It is flat, every key is required and
 * absent values are `null`, because strict structured-output modes reject optional keys and a
 * root-level union. Length and range limits are enforced after parsing (see `WireReplySchema`)
 * since the providers' strict subsets do not accept those keywords.
 */
export const RecordCardWireSchema = z.object({
  status: z.enum(IDENTIFY_STATUSES),
  reason: nullableText.describe(
    'Short Spanish explanation for not_a_card or unreadable; else null.'
  ),
  confidence: z
    .number()
    .describe('Overall certainty from 0 to 1 that name, set and number are right.'),
  uncertain_fields: z.array(CardFieldSchema),
  game: GameSchema.nullable(),
  name: nullableText,
  name_en: nullableText,
  set_name: nullableText,
  set_code: nullableText,
  number: nullableText,
  rarity: nullableText,
  type: nullableText,
  lang: nullableText,
  finish: FinishSchema.nullable(),
  condition: ConditionSchema.nullable()
})
export type RecordCardWire = z.infer<typeof RecordCardWireSchema>

/** Same shape as the wire schema plus the limits that are checked in main on every reply. */
export const WireReplySchema = RecordCardWireSchema.extend({
  reason: z.string().max(FIELD_LIMITS.reason).nullable(),
  confidence: z.number().min(0).max(1),
  name: z.string().max(FIELD_LIMITS.name).nullable(),
  name_en: z.string().max(FIELD_LIMITS.name_en).nullable(),
  set_name: z.string().max(FIELD_LIMITS.set_name).nullable(),
  set_code: z.string().max(FIELD_LIMITS.set_code).nullable(),
  number: z.string().max(FIELD_LIMITS.number).nullable(),
  rarity: z.string().max(FIELD_LIMITS.rarity).nullable(),
  type: z.string().max(FIELD_LIMITS.type).nullable(),
  lang: z.string().max(FIELD_LIMITS.lang).nullable()
})

/** JSON Schema handed to both providers, derived from the one wire schema. */
export function recordCardJsonSchema(): Record<string, unknown> {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(RecordCardWireSchema, {
    io: 'output'
  }) as Record<string, unknown>
  return schema
}

export const IdentifiedCardSchema = z.object({
  game: GameSchema,
  name: z.string(),
  name_en: z.string().nullable(),
  set_name: z.string().nullable(),
  set_code: z.string().nullable(),
  number: z.string().nullable(),
  rarity: z.string().nullable(),
  type: z.string().nullable(),
  lang: z.string().nullable(),
  finish: FinishSchema.nullable(),
  condition: ConditionSchema.nullable()
})
export type IdentifiedCard = z.infer<typeof IdentifiedCardSchema>

const source = { provider: ProviderIdSchema, model: z.string() }

export const IdentifyResultSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('identified'),
    card: IdentifiedCardSchema,
    confidence: z.number().min(0).max(1),
    uncertain_fields: z.array(CardFieldSchema),
    low_confidence: z.boolean(),
    ...source
  }),
  z.object({
    status: z.literal('not_a_card'),
    reason: z.string().nullable(),
    ...source
  }),
  z.object({
    status: z.literal('unreadable'),
    reason: z.string().nullable(),
    ...source
  })
])
export type IdentifyResult = z.infer<typeof IdentifyResultSchema>

export const RequestIdSchema = z.uuid()

/** `strict` so a provider, model, prompt or key sent by the renderer fails validation. */
export const IdentifyRequestSchema = z
  .object({
    requestId: RequestIdSchema,
    image: z
      .instanceof(Uint8Array)
      .refine((bytes) => bytes.byteLength > 0, 'La imagen está vacía.')
      .refine((bytes) => bytes.byteLength <= MAX_IMAGE_BYTES, 'La imagen es demasiado grande.')
  })
  .strict()
export type IdentifyRequest = z.input<typeof IdentifyRequestSchema>

export const ScanCancelRequestSchema = z.object({ requestId: RequestIdSchema }).strict()
export type ScanCancelRequest = z.infer<typeof ScanCancelRequestSchema>

/** A card to save has everything the form edits but never an image path: main names files. */
export const ScanSaveRequestSchema = z
  .object({
    card: CardCreateInputSchema.omit({ image_path: true }).strict(),
    image: IdentifyRequestSchema.shape.image
  })
  .strict()
export type ScanSaveRequest = z.input<typeof ScanSaveRequestSchema>

export const ScanSaveResultSchema = z.object({ card: CardSchema, merged: z.boolean() })
export type ScanSaveResult = z.infer<typeof ScanSaveResultSchema>
