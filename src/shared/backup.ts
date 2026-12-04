import { z } from 'zod'
import {
  CardSchema,
  ConditionSchema,
  FinishSchema,
  FolderSchema,
  GameSchema,
  IdSchema
} from './schemas'

export const BACKUP_FORMAT = 'card-inventory-backup' as const
export const BACKUP_VERSION = 1 as const

export const IMPORT_MODES = ['merge', 'replace'] as const
export const ImportModeSchema = z.enum(IMPORT_MODES)
export type ImportMode = z.infer<typeof ImportModeSchema>

export const BackupExportInputSchema = z
  .object({
    suggestedName: z.string().trim().min(1).max(200).optional()
  })
  .default({})
export type BackupExportInput = z.infer<typeof BackupExportInputSchema>
export type BackupExportRequest = z.input<typeof BackupExportInputSchema>

export const BackupImportInputSchema = z.object({
  mode: ImportModeSchema.default('merge')
})
export type BackupImportInput = z.infer<typeof BackupImportInputSchema>
export type BackupImportRequest = z.input<typeof BackupImportInputSchema>

/** Public collection CSV sources supported by legacy import. */
export const LEGACY_SOURCES = ['moxfield', 'archidekt'] as const
export const LegacySourceSchema = z.enum(LEGACY_SOURCES)
export type LegacySource = z.infer<typeof LegacySourceSchema>

/** Same conflict modes as native JSON; source is detected from CSV headers in main. */
export const BackupLegacyImportInputSchema = z.object({
  mode: ImportModeSchema.default('merge')
})
export type BackupLegacyImportInput = z.infer<typeof BackupLegacyImportInputSchema>
export type BackupLegacyImportRequest = z.input<typeof BackupLegacyImportInputSchema>

/** Folder records inside a native backup; ids are file-local. */
export const BackupFolderSchema = FolderSchema
export type BackupFolder = z.infer<typeof BackupFolderSchema>

/**
 * Card records inside a native backup. Local image paths are stripped on export and
 * rejected/normalized to null on import.
 */
export const BackupCardSchema = CardSchema.omit({ image_path: true }).extend({
  image_path: z.null().optional()
})
export type BackupCard = z.infer<typeof BackupCardSchema>

export const NativeBackupDocumentSchema = z
  .object({
    format: z.literal(BACKUP_FORMAT),
    version: z.number().int().positive(),
    exported_at: z.string().min(1),
    folders: z.array(BackupFolderSchema),
    cards: z.array(
      z
        .object({
          id: IdSchema,
          game: GameSchema,
          name: z.string().trim().min(1).max(300),
          name_en: z.string().nullable(),
          set_name: z.string().nullable(),
          set_code: z.string().nullable(),
          number: z.string().nullable(),
          rarity: z.string().nullable(),
          type: z.string().nullable(),
          lang: z.string().nullable(),
          finish: FinishSchema,
          condition: ConditionSchema,
          qty: z.number().int().min(1).max(1_000_000),
          folder_id: IdSchema.nullable(),
          position: z.string().nullable(),
          image_path: z.null().optional(),
          official_image_url: z.string().nullable(),
          external_id: z.string().nullable(),
          price_ref: z.number().nullable(),
          price_currency: z.string().nullable(),
          price_updated_at: z.string().nullable(),
          notes: z.string().nullable(),
          created_at: z.string(),
          updated_at: z.string()
        })
        .strict()
    )
  })
  .strict()
export type NativeBackupDocument = z.infer<typeof NativeBackupDocumentSchema>

export const BackupExportResultSchema = z.object({
  fileName: z.string(),
  folderCount: z.number().int().nonnegative(),
  cardCount: z.number().int().nonnegative()
})
export type BackupExportResult = z.infer<typeof BackupExportResultSchema>

export const BackupImportResultSchema = z.object({
  fileName: z.string(),
  mode: ImportModeSchema,
  foldersCreated: z.number().int().nonnegative(),
  cardsCreated: z.number().int().nonnegative(),
  cardsMerged: z.number().int().nonnegative(),
  cardsSkipped: z.number().int().nonnegative(),
  /** Present when the import came from a legacy CSV adapter. */
  source: LegacySourceSchema.optional()
})
export type BackupImportResult = z.infer<typeof BackupImportResultSchema>

export const BackupLegacyImportResultSchema = BackupImportResultSchema.extend({
  source: LegacySourceSchema
})
export type BackupLegacyImportResult = z.infer<typeof BackupLegacyImportResultSchema>

/** CSV header order for spreadsheet export. */
export const CSV_HEADERS = [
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
  'condition',
  'qty',
  'folder_path',
  'position',
  'notes',
  'external_id',
  'official_image_url',
  'price_ref',
  'price_currency',
  'price_updated_at',
  'created_at',
  'updated_at'
] as const
