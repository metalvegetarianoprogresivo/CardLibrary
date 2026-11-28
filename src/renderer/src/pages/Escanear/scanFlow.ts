import type { CardField, IdentifyResult, ScanSaveResult } from '@shared/identify'
import type { ErrorCode, ErrorDetails } from '@shared/result'
import type { ProviderId } from '@shared/schemas'
import type { CatalogFields } from '../../verification/verificationFlow'
import {
  NO_DEFAULTS,
  emptyForm,
  formFromIdentified,
  validateForm,
  withoutUncertain
} from './formModel'
import type { FormDefaults, FormErrors, FormField, FormValues } from './formModel'

export interface Capture {
  url: string
  bytes: Uint8Array<ArrayBuffer>
  width: number
  height: number
}

export interface Failure {
  code: ErrorCode | string
  message: string
  details?: ErrorDetails | undefined
}

export interface Source {
  provider: ProviderId
  model: string
}

export type ScanStep =
  'live' | 'identifying' | 'review' | 'notRecognized' | 'failed' | 'saving' | 'saved'

export interface ScanState {
  step: ScanStep
  capture: Capture | null
  requestId: string | null
  /** Why the card was not recognized, for `notRecognized`. */
  notRecognized: { status: 'not_a_card' | 'unreadable'; reason: string | null } | null
  failure: Failure | null
  form: FormValues
  errors: FormErrors
  source: Source | null
  lowConfidence: boolean
  uncertain: CardField[]
  estimatedCondition: boolean
  /** Catalog data of the applied candidate; saved with the card, null when nothing was applied. */
  catalog: CatalogFields | null
  /** Fields the last applied candidate changed, shown as updated until the user edits them. */
  updated: FormField[]
  saveError: string | null
  saveAnother: boolean
  saved: ScanSaveResult | null
  defaults: FormDefaults
  sessionCount: number
}

export function initialScanState(): ScanState {
  return {
    step: 'live',
    capture: null,
    requestId: null,
    notRecognized: null,
    failure: null,
    form: emptyForm(),
    errors: {},
    source: null,
    lowConfidence: false,
    uncertain: [],
    estimatedCondition: false,
    catalog: null,
    updated: [],
    saveError: null,
    saveAnother: false,
    saved: null,
    defaults: NO_DEFAULTS,
    sessionCount: 0
  }
}

export type ScanAction =
  | { type: 'capture'; capture: Capture; requestId: string }
  | { type: 'identified'; requestId: string; result: IdentifyResult }
  | { type: 'identifyFailed'; requestId: string; failure: Failure }
  | { type: 'cancel' }
  | { type: 'retry'; requestId: string }
  | { type: 'manual' }
  | { type: 'discard' }
  | { type: 'edit'; field: FormField; value: string }
  | { type: 'apply'; values: FormValues; catalog: CatalogFields; updated: FormField[] }
  | { type: 'dropCatalog' }
  | { type: 'submit'; another: boolean }
  | { type: 'saved'; result: ScanSaveResult }
  | { type: 'saveFailed'; message: string }
  | { type: 'scanAnother' }

export const CANCELLED_MESSAGE = 'Identificación cancelada.'

function backToLive(state: ScanState): ScanState {
  return {
    ...initialScanState(),
    defaults: state.defaults,
    sessionCount: state.sessionCount
  }
}

export function scanReducer(state: ScanState, action: ScanAction): ScanState {
  switch (action.type) {
    case 'capture':
      if (state.step !== 'live') return state
      return {
        ...backToLive(state),
        step: 'identifying',
        capture: action.capture,
        requestId: action.requestId
      }

    case 'identified': {
      if (state.step !== 'identifying' || action.requestId !== state.requestId) return state
      const { result } = action
      if (result.status !== 'identified') {
        return {
          ...state,
          step: 'notRecognized',
          requestId: null,
          notRecognized: { status: result.status, reason: result.reason }
        }
      }
      return {
        ...state,
        step: 'review',
        requestId: null,
        form: formFromIdentified(result.card, state.defaults),
        errors: {},
        source: { provider: result.provider, model: result.model },
        lowConfidence: result.low_confidence,
        uncertain: result.uncertain_fields,
        estimatedCondition: result.card.condition !== null
      }
    }

    case 'identifyFailed':
      if (state.step !== 'identifying' || action.requestId !== state.requestId) return state
      return { ...state, step: 'failed', requestId: null, failure: action.failure }

    case 'cancel':
      if (state.step !== 'identifying') return state
      return {
        ...state,
        step: 'failed',
        requestId: null,
        failure: { code: 'cancelled', message: CANCELLED_MESSAGE }
      }

    case 'retry':
      if ((state.step !== 'failed' && state.step !== 'notRecognized') || !state.capture)
        return state
      return {
        ...state,
        step: 'identifying',
        requestId: action.requestId,
        failure: null,
        notRecognized: null
      }

    case 'manual':
      if ((state.step !== 'failed' && state.step !== 'notRecognized') || !state.capture)
        return state
      return {
        ...state,
        step: 'review',
        requestId: null,
        form: emptyForm(state.defaults),
        errors: {},
        source: null,
        lowConfidence: false,
        uncertain: [],
        estimatedCondition: false,
        saveError: null
      }

    case 'discard':
      if (state.step === 'live' || state.step === 'saving') return state
      return backToLive(state)

    case 'edit':
      if (state.step !== 'review') return state
      return {
        ...state,
        form: { ...state.form, [action.field]: action.value },
        errors: omitKey(state.errors, action.field),
        uncertain: withoutUncertain(state.uncertain, action.field),
        updated: state.updated.filter((field) => field !== action.field),
        estimatedCondition: action.field === 'condition' ? false : state.estimatedCondition,
        saveError: null
      }

    case 'apply':
      if (state.step !== 'review') return state
      return {
        ...state,
        form: action.values,
        errors: {},
        catalog: action.catalog,
        updated: action.updated,
        saveError: null
      }

    case 'dropCatalog':
      if (state.step !== 'review') return state
      return { ...state, catalog: null, updated: [] }

    case 'submit': {
      if (state.step !== 'review') return state
      const outcome = validateForm(state.form)
      if (!outcome.ok) return { ...state, errors: outcome.errors }
      return {
        ...state,
        step: 'saving',
        errors: {},
        saveError: null,
        saveAnother: action.another
      }
    }

    case 'saved': {
      if (state.step !== 'saving') return state
      const defaults = { folder_id: state.form.folder_id, position: state.form.position }
      const sessionCount = state.sessionCount + 1
      if (state.saveAnother) {
        return {
          ...backToLive(state),
          defaults,
          sessionCount,
          saved: action.result
        }
      }
      return { ...state, step: 'saved', saved: action.result, defaults, sessionCount }
    }

    case 'saveFailed':
      if (state.step !== 'saving') return state
      return { ...state, step: 'review', saveError: action.message }

    case 'scanAnother':
      if (state.step !== 'saved') return state
      return { ...backToLive(state), saved: null }
  }
}

function omitKey(errors: FormErrors, field: FormField): FormErrors {
  if (errors[field] === undefined) return errors
  const next = { ...errors }
  delete next[field]
  return next
}

/** A capture with data the user would lose by leaving the page. */
export function hasUnsavedCapture(state: ScanState): boolean {
  return state.step === 'review' || state.step === 'saving'
}

/** The request to abort when the page is left, if any. */
export function pendingRequestId(state: ScanState): string | null {
  return state.step === 'identifying' ? state.requestId : null
}
