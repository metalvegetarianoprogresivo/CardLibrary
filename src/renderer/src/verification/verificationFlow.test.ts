import { describe, expect, it } from 'vitest'
import type { Candidate, VerificationResult } from '@shared/catalog'
import { emptyForm } from '../pages/Escanear/formModel'
import type { FormValues } from '../pages/Escanear/formModel'
import {
  INITIAL_VERIFICATION,
  applyCandidate,
  catalogFields,
  comparableFrom,
  patchFromCandidate,
  selectedCandidate,
  verificationReducer,
  verifyInputFromForm
} from './verificationFlow'
import type { VerificationState } from './verificationFlow'

function candidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    external_id: 'scryfall:bolt-lea',
    name: 'Lightning Bolt',
    name_en: 'Lightning Bolt',
    set_name: 'Limited Edition Alpha',
    set_code: 'LEA',
    number: '161',
    rarity: 'common',
    lang: 'en',
    finishes: ['Normal'],
    image_url: 'https://cards.scryfall.io/normal/front/bolt.jpg',
    price: { value: 2.5, currency: 'USD', updated_at: '2026-11-20T00:00:00.000Z', reason: null },
    differences: [],
    ...overrides
  }
}

function result(
  candidates: Candidate[],
  overrides: Partial<VerificationResult> = {}
): VerificationResult {
  return {
    status: candidates.length === 1 ? 'verified' : 'ambiguous',
    reason: null,
    message: null,
    source: 'scryfall',
    candidates,
    notes: [],
    ...overrides
  }
}

function form(overrides: Partial<FormValues> = {}): FormValues {
  return {
    ...emptyForm({ folder_id: '3', position: 'Página 1' }),
    game: 'mtg',
    name: 'Rayo',
    lang: 'es',
    set_code: 'LEA',
    number: '161',
    finish: 'Foil',
    condition: 'EX',
    qty: '2',
    notes: 'Canto blanco',
    ...overrides
  }
}

const sent = comparableFrom(form())

function resolved(
  state: VerificationState,
  requestId: string,
  value: VerificationResult
): VerificationState {
  return verificationReducer(state, { type: 'resolved', requestId, result: value })
}

function verifying(requestId = 'r1'): VerificationState {
  return verificationReducer(INITIAL_VERIFICATION, { type: 'start', requestId, sent })
}

describe('verificationReducer', () => {
  it('moves from idle to verifying and keeps the values it was sent with', () => {
    const state = verifying()
    expect(state).toMatchObject({ step: 'verifying', requestId: 'r1', sent, result: null })
  })

  it('shows a result and selects the first candidate', () => {
    const state = resolved(
      verifying(),
      'r1',
      result([candidate(), candidate({ external_id: 'scryfall:2' })])
    )
    expect(state.step).toBe('result')
    expect(state.requestId).toBeNull()
    expect(state.selectedId).toBe('scryfall:bolt-lea')
    expect(state.appliedId).toBeNull()
  })

  it('drops a late result for a request that is no longer current', () => {
    const state = verifying('r2')
    expect(resolved(state, 'r1', result([candidate()]))).toBe(state)
    expect(verificationReducer(state, { type: 'rejected', requestId: 'r1', message: 'late' })).toBe(
      state
    )
  })

  it('turns a rejected request into a failure with its message', () => {
    const state = verificationReducer(verifying(), {
      type: 'rejected',
      requestId: 'r1',
      message: 'Scryfall tardó demasiado en responder.'
    })
    expect(state).toMatchObject({
      step: 'failed',
      failure: 'Scryfall tardó demasiado en responder.',
      requestId: null
    })
  })

  it('cancel returns to idle only while verifying', () => {
    expect(verificationReducer(verifying(), { type: 'cancel' })).toEqual(INITIAL_VERIFICATION)
    const done = resolved(verifying(), 'r1', result([candidate()]))
    expect(verificationReducer(done, { type: 'cancel' })).toBe(done)
  })

  it('selects another candidate and ignores unknown ids', () => {
    const state = resolved(
      verifying(),
      'r1',
      result([candidate(), candidate({ external_id: 'scryfall:2' })])
    )
    expect(
      verificationReducer(state, { type: 'select', externalId: 'scryfall:2' }).selectedId
    ).toBe('scryfall:2')
    expect(verificationReducer(state, { type: 'select', externalId: 'nope' })).toBe(state)
  })

  it('records the applied candidate only when a result is shown', () => {
    const state = resolved(verifying(), 'r1', result([candidate()]))
    expect(
      verificationReducer(state, { type: 'applied', externalId: 'scryfall:bolt-lea' }).appliedId
    ).toBe('scryfall:bolt-lea')
    expect(
      verificationReducer(verifying(), { type: 'applied', externalId: 'x' }).appliedId
    ).toBeNull()
  })

  it('marks a shown result outdated when an identifying field is edited', () => {
    const state = resolved(verifying(), 'r1', result([candidate()]))
    expect(verificationReducer(state, { type: 'edit', field: 'number' }).step).toBe('outdated')
    expect(verificationReducer(state, { type: 'edit', field: 'set_code' }).step).toBe('outdated')
  })

  it('keeps the result when a field that does not affect the lookup is edited', () => {
    const state = resolved(verifying(), 'r1', result([candidate()]))
    expect(verificationReducer(state, { type: 'edit', field: 'notes' })).toBe(state)
    expect(verificationReducer(state, { type: 'edit', field: 'qty' })).toBe(state)
    expect(verificationReducer(state, { type: 'edit', field: 'condition' })).toBe(state)
  })

  it('keeps the applied candidate and the outdated mark after an edit following apply', () => {
    const applied = verificationReducer(resolved(verifying(), 'r1', result([candidate()])), {
      type: 'applied',
      externalId: 'scryfall:bolt-lea'
    })
    const outdated = verificationReducer(applied, { type: 'edit', field: 'number' })
    expect(outdated).toMatchObject({ step: 'outdated', appliedId: 'scryfall:bolt-lea' })
  })

  it('does not outdate an idle or verifying state', () => {
    expect(verificationReducer(INITIAL_VERIFICATION, { type: 'edit', field: 'name' })).toBe(
      INITIAL_VERIFICATION
    )
    const pending = verifying()
    expect(verificationReducer(pending, { type: 'edit', field: 'name' })).toBe(pending)
  })

  it('ignore and reset clear the verification completely', () => {
    const state = resolved(verifying(), 'r1', result([candidate()]))
    expect(verificationReducer(state, { type: 'ignore' })).toEqual(INITIAL_VERIFICATION)
    expect(verificationReducer(state, { type: 'reset' })).toEqual(INITIAL_VERIFICATION)
  })

  it('selectedCandidate returns the chosen candidate or null', () => {
    const state = resolved(
      verifying(),
      'r1',
      result([candidate(), candidate({ external_id: 'scryfall:2' })])
    )
    expect(selectedCandidate(state)?.external_id).toBe('scryfall:bolt-lea')
    expect(selectedCandidate(INITIAL_VERIFICATION)).toBeNull()
  })
})

describe('applyCandidate', () => {
  it('fills only the official fields and reports which ones changed', () => {
    const applied = applyCandidate(form(), candidate())
    expect(applied.values).toMatchObject({
      name: 'Lightning Bolt',
      name_en: 'Lightning Bolt',
      set_name: 'Limited Edition Alpha',
      set_code: 'LEA',
      number: '161',
      rarity: 'common'
    })
    expect(applied.changed).toEqual(
      expect.arrayContaining(['name', 'name_en', 'set_name', 'rarity'])
    )
    expect(applied.changed).not.toContain('set_code')
  })

  it('leaves the user data untouched', () => {
    const before = form()
    const { values } = applyCandidate(before, candidate())
    for (const field of [
      'lang',
      'finish',
      'condition',
      'qty',
      'folder_id',
      'position',
      'notes',
      'type'
    ] as const) {
      expect(values[field]).toBe(before[field])
    }
  })

  it('keeps a field the candidate does not have', () => {
    const { values } = applyCandidate(form({ rarity: 'rare' }), candidate({ rarity: null }))
    expect(values.rarity).toBe('rare')
  })

  it('carries the identifier, image and a priced candidate', () => {
    const { catalog } = applyCandidate(form(), candidate())
    expect(catalog).toEqual({
      external_id: 'scryfall:bolt-lea',
      official_image_url: 'https://cards.scryfall.io/normal/front/bolt.jpg',
      price_ref: 2.5,
      price_currency: 'USD',
      price_updated_at: '2026-11-20T00:00:00.000Z'
    })
  })

  it('omits the price fields when the candidate has no price', () => {
    const fields = catalogFields(
      candidate({
        image_url: null,
        price: { value: null, currency: 'USD', updated_at: null, reason: 'no_price' }
      })
    )
    expect(fields).toEqual({ external_id: 'scryfall:bolt-lea' })
    expect(Object.keys(fields)).not.toContain('price_ref')
  })

  it('builds a saved-card patch with the same official fields and no user data', () => {
    const patch = patchFromCandidate(
      { name: 'Rayo', name_en: null, set_name: null, set_code: null, number: null, rarity: null },
      candidate()
    )
    expect(patch).toMatchObject({
      name: 'Lightning Bolt',
      set_code: 'LEA',
      external_id: 'scryfall:bolt-lea'
    })
    expect(patch).not.toHaveProperty('lang')
    expect(patch).not.toHaveProperty('qty')
    expect(patch).not.toHaveProperty('notes')
  })
})

describe('verifyInputFromForm', () => {
  it('builds the lookup from the current values and drops blank optional text', () => {
    expect(verifyInputFromForm(form({ name_en: ' ', set_name: '' }), 'req-1')).toEqual({
      requestId: 'req-1',
      game: 'mtg',
      name: 'Rayo',
      name_en: null,
      set_name: null,
      set_code: 'LEA',
      number: '161',
      lang: 'es',
      finish: 'Foil'
    })
  })

  it('needs a known game and a name', () => {
    expect(verifyInputFromForm(form({ game: '' }), 'r')).toBeNull()
    expect(verifyInputFromForm(form({ name: '   ' }), 'r')).toBeNull()
  })

  it('sends no finish when the form has none it knows', () => {
    expect(verifyInputFromForm(form({ finish: 'Shiny' }), 'r')?.finish).toBeNull()
  })
})
