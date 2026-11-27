import { CONDITIONS, FINISHES, GAMES } from '@shared/schemas'
import type { Condition, Finish, Game } from '@shared/schemas'
import { FIELD_LIMITS } from '@shared/identify'
import type { CardField, IdentifiedCard, ScanSaveRequest } from '@shared/identify'

export const FORM_FIELDS = [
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
  'folder_id',
  'position',
  'notes'
] as const
export type FormField = (typeof FORM_FIELDS)[number]

export type FormValues = Record<FormField, string>
export type FormErrors = Partial<Record<FormField, string>>

export interface FormDefaults {
  folder_id: string
  position: string
}

export const NO_DEFAULTS: FormDefaults = { folder_id: '', position: '' }

const MAX_LENGTHS: Partial<Record<FormField, number>> = {
  name: FIELD_LIMITS.name,
  name_en: FIELD_LIMITS.name_en,
  set_name: FIELD_LIMITS.set_name,
  set_code: FIELD_LIMITS.set_code,
  number: FIELD_LIMITS.number,
  rarity: FIELD_LIMITS.rarity,
  type: FIELD_LIMITS.type,
  lang: FIELD_LIMITS.lang,
  position: 200,
  notes: 5000
}

const MAX_QTY = 1_000_000

/** Empty form with the defaults a new card starts from. */
export function emptyForm(defaults: FormDefaults = NO_DEFAULTS): FormValues {
  return {
    game: '',
    name: '',
    name_en: '',
    set_name: '',
    set_code: '',
    number: '',
    rarity: '',
    type: '',
    lang: '',
    finish: 'Normal',
    condition: 'NM',
    qty: '1',
    folder_id: defaults.folder_id,
    position: defaults.position,
    notes: ''
  }
}

/** Prefills the form from an identified card; absent values stay empty or take the defaults. */
export function formFromIdentified(card: IdentifiedCard, defaults: FormDefaults): FormValues {
  return {
    ...emptyForm(defaults),
    game: card.game,
    name: card.name,
    name_en: card.name_en ?? '',
    set_name: card.set_name ?? '',
    set_code: card.set_code ?? '',
    number: card.number ?? '',
    rarity: card.rarity ?? '',
    type: card.type ?? '',
    lang: card.lang ?? '',
    finish: card.finish ?? 'Normal',
    condition: card.condition ?? 'NM'
  }
}

export type SaveCard = ScanSaveRequest['card']

export type ValidationOutcome = { ok: true; card: SaveCard } | { ok: false; errors: FormErrors }

function optional(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

/** Validates the form with Spanish messages and builds the payload main validates again. */
export function validateForm(values: FormValues): ValidationOutcome {
  const errors: FormErrors = {}

  if (!(GAMES as readonly string[]).includes(values.game))
    errors.game = 'Elige el juego de la carta.'
  if (values.name.trim() === '') errors.name = 'Escribe el nombre de la carta.'
  if (!(FINISHES as readonly string[]).includes(values.finish))
    errors.finish = 'Elige un acabado válido.'
  if (!(CONDITIONS as readonly string[]).includes(values.condition))
    errors.condition = 'Elige una condición válida.'

  const qtyText = values.qty.trim()
  const qty = Number(qtyText)
  if (!/^\d+$/.test(qtyText) || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
    errors.qty = 'La cantidad debe ser un número entero de 1 o más.'
  }

  for (const [field, max] of Object.entries(MAX_LENGTHS) as [FormField, number][]) {
    if (values[field].trim().length > max && errors[field] === undefined) {
      errors[field] = `Usa como máximo ${max} caracteres.`
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors }

  const card: SaveCard = {
    game: values.game as Game,
    name: values.name.trim(),
    finish: values.finish as Finish,
    condition: values.condition as Condition,
    qty,
    folder_id: values.folder_id === '' ? null : Number(values.folder_id)
  }
  const optionalFields = [
    'name_en',
    'set_name',
    'set_code',
    'number',
    'rarity',
    'type',
    'lang',
    'position',
    'notes'
  ] as const
  for (const field of optionalFields) {
    const value = optional(values[field])
    if (value !== undefined) card[field] = value
  }
  return { ok: true, card }
}

/** Fields the model was unsure about are highlighted until the user edits them. */
export function isHighlighted(field: FormField, uncertain: readonly CardField[]): boolean {
  return (uncertain as readonly string[]).includes(field)
}

export function withoutUncertain(uncertain: readonly CardField[], field: FormField): CardField[] {
  return uncertain.filter((entry) => entry !== field)
}
