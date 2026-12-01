import type { Candidate, VerificationResult, VerifyInput } from '@shared/catalog'
import { FINISHES, GAMES } from '@shared/schemas'
import type { Card, CardUpdatePatch, Currency, Finish, Game } from '@shared/schemas'
import type { FormField, FormValues } from '../pages/Escanear/formModel'
import type { ComparableValues } from './comparison'

/** Catalog data a candidate contributes to a card. A missing price is left out so it never erases a stored one. */
export interface CatalogFields {
  external_id: string
  official_image_url?: string
  price_ref?: number
  price_currency?: Currency
  price_updated_at?: string
}

export type VerificationStep = 'idle' | 'verifying' | 'result' | 'outdated' | 'failed'

export interface VerificationState {
  step: VerificationStep
  requestId: string | null
  /** The values the lookup was made with; the comparison is against these, not the applied ones. */
  sent: ComparableValues | null
  result: VerificationResult | null
  failure: string | null
  selectedId: string | null
  appliedId: string | null
}

export const INITIAL_VERIFICATION: VerificationState = {
  step: 'idle',
  requestId: null,
  sent: null,
  result: null,
  failure: null,
  selectedId: null,
  appliedId: null
}

export type VerificationAction =
  | { type: 'start'; requestId: string; sent: ComparableValues }
  | { type: 'resolved'; requestId: string; result: VerificationResult }
  | { type: 'rejected'; requestId: string; message: string }
  | { type: 'cancel' }
  | { type: 'select'; externalId: string }
  | { type: 'applied'; externalId: string }
  | { type: 'ignore' }
  | { type: 'edit'; field: FormField }
  | { type: 'reset' }

/** Edits to these fields change what the lookup would return, so a shown result no longer matches. */
const OUTDATING_FIELDS: ReadonlySet<FormField> = new Set<FormField>([
  'game',
  'name',
  'name_en',
  'set_name',
  'set_code',
  'number',
  'rarity',
  'lang',
  'finish'
])

export function verificationReducer(
  state: VerificationState,
  action: VerificationAction
): VerificationState {
  switch (action.type) {
    case 'start':
      return {
        ...INITIAL_VERIFICATION,
        step: 'verifying',
        requestId: action.requestId,
        sent: action.sent
      }

    case 'resolved': {
      if (state.step !== 'verifying' || action.requestId !== state.requestId) return state
      return {
        ...state,
        step: 'result',
        requestId: null,
        result: action.result,
        failure: null,
        selectedId: action.result.candidates[0]?.external_id ?? null,
        appliedId: null
      }
    }

    case 'rejected':
      if (state.step !== 'verifying' || action.requestId !== state.requestId) return state
      return { ...state, step: 'failed', requestId: null, failure: action.message }

    case 'cancel':
      return state.step === 'verifying' ? INITIAL_VERIFICATION : state

    case 'select':
      if (
        !state.result ||
        !state.result.candidates.some((c) => c.external_id === action.externalId)
      ) {
        return state
      }
      return { ...state, selectedId: action.externalId }

    case 'applied':
      if (!state.result || (state.step !== 'result' && state.step !== 'outdated')) return state
      return { ...state, appliedId: action.externalId }

    case 'ignore':
      return INITIAL_VERIFICATION

    case 'edit':
      if (state.step !== 'result' || !OUTDATING_FIELDS.has(action.field)) return state
      return { ...state, step: 'outdated' }

    case 'reset':
      return INITIAL_VERIFICATION
  }
}

export function selectedCandidate(state: VerificationState): Candidate | null {
  if (!state.result) return null
  return state.result.candidates.find((c) => c.external_id === state.selectedId) ?? null
}

const OFFICIAL_FIELDS = ['name', 'name_en', 'set_name', 'set_code', 'number', 'rarity'] as const

export interface AppliedCandidate {
  values: FormValues
  catalog: CatalogFields
  /** The form fields whose value the candidate changed, so the form can mark them as updated. */
  changed: FormField[]
}

/** Fills only the official fields; the user's language, finish, condition, quantity, folder, position, notes and type stay. */
export function applyCandidate(values: FormValues, candidate: Candidate): AppliedCandidate {
  const next: FormValues = {
    ...values,
    name: candidate.name || values.name,
    name_en: candidate.name_en ?? values.name_en,
    set_name: candidate.set_name ?? values.set_name,
    set_code: candidate.set_code ?? values.set_code,
    number: candidate.number ?? values.number,
    rarity: candidate.rarity ?? values.rarity
  }
  const changed = OFFICIAL_FIELDS.filter((field) => next[field] !== values[field])
  return { values: next, catalog: catalogFields(candidate), changed }
}

/** The update for a saved card: the same official fields as the form, with the catalog data. */
export function patchFromCandidate(
  card: Pick<Card, 'name' | 'name_en' | 'set_name' | 'set_code' | 'number' | 'rarity'>,
  candidate: Candidate
): CardUpdatePatch {
  return {
    name: candidate.name || card.name,
    name_en: candidate.name_en ?? card.name_en,
    set_name: candidate.set_name ?? card.set_name,
    set_code: candidate.set_code ?? card.set_code,
    number: candidate.number ?? card.number,
    rarity: candidate.rarity ?? card.rarity,
    ...catalogFields(candidate)
  }
}

export function catalogFields(candidate: Candidate): CatalogFields {
  const fields: CatalogFields = { external_id: candidate.external_id }
  if (candidate.image_url) fields.official_image_url = candidate.image_url
  if (candidate.price.value !== null) {
    fields.price_ref = candidate.price.value
    fields.price_currency = candidate.price.currency
    if (candidate.price.updated_at) fields.price_updated_at = candidate.price.updated_at
  }
  return fields
}

export function comparableFrom(values: FormValues): ComparableValues {
  return {
    name: values.name,
    name_en: values.name_en,
    set_name: values.set_name,
    set_code: values.set_code,
    number: values.number,
    rarity: values.rarity
  }
}

function text(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

/** The lookup request built from the form's current values; null when the game or name is missing. */
export function verifyInputFromForm(values: FormValues, requestId: string): VerifyInput | null {
  if (!(GAMES as readonly string[]).includes(values.game)) return null
  const name = text(values.name)
  if (name === undefined) return null
  const finish = (FINISHES as readonly string[]).includes(values.finish)
    ? (values.finish as Finish)
    : undefined
  return {
    requestId,
    game: values.game as Game,
    name,
    name_en: text(values.name_en) ?? null,
    set_name: text(values.set_name) ?? null,
    set_code: text(values.set_code) ?? null,
    number: text(values.number) ?? null,
    lang: text(values.lang) ?? null,
    finish: finish ?? null
  }
}
