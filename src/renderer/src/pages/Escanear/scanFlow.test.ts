import type { IdentifyResult } from '@shared/identify'
import { describe, expect, it } from 'vitest'
import { hasUnsavedCapture, initialScanState, pendingRequestId, scanReducer } from './scanFlow'
import type { Capture, ScanAction, ScanState } from './scanFlow'

const capture: Capture = {
  url: 'blob:x',
  bytes: new Uint8Array([0xff, 0xd8, 0xff]),
  width: 4,
  height: 3
}
const identified: IdentifyResult = {
  status: 'identified',
  card: {
    game: 'mtg',
    name: 'Lightning Bolt',
    name_en: null,
    set_name: 'Alpha',
    set_code: 'LEA',
    number: '161',
    rarity: null,
    type: null,
    lang: 'en',
    finish: null,
    condition: 'LP'
  },
  confidence: 0.5,
  uncertain_fields: ['number'],
  low_confidence: true,
  provider: 'openai',
  model: 'gpt-x'
}

function run(actions: ScanAction[], from: ScanState = initialScanState()): ScanState {
  return actions.reduce(scanReducer, from)
}
const startIdentify = (id = 'r1'): ScanAction => ({ type: 'capture', capture, requestId: id })

describe('capture and identification', () => {
  it('moves from live to identifying on capture', () => {
    const state = run([startIdentify()])
    expect(state).toMatchObject({ step: 'identifying', requestId: 'r1', capture })
    expect(pendingRequestId(state)).toBe('r1')
  })

  it('ignores a second capture while identifying', () => {
    const state = run([startIdentify('r1'), startIdentify('r2')])
    expect(state.requestId).toBe('r1')
  })

  it('opens the review form with the result, defaults and source', () => {
    const state = run([
      startIdentify(),
      { type: 'identified', requestId: 'r1', result: identified }
    ])
    expect(state.step).toBe('review')
    expect(state.form).toMatchObject({
      game: 'mtg',
      name: 'Lightning Bolt',
      finish: 'Normal',
      condition: 'LP',
      qty: '1',
      number: '161'
    })
    expect(state.source).toEqual({ provider: 'openai', model: 'gpt-x' })
    expect(state).toMatchObject({
      lowConfidence: true,
      uncertain: ['number'],
      estimatedCondition: true
    })
    expect(pendingRequestId(state)).toBeNull()
  })

  it.each(['not_a_card', 'unreadable'] as const)('shows %s as a non-error outcome', (status) => {
    const result: IdentifyResult = { status, reason: 'borroso', provider: 'anthropic', model: 'm' }
    const state = run([startIdentify(), { type: 'identified', requestId: 'r1', result }])
    expect(state).toMatchObject({
      step: 'notRecognized',
      notRecognized: { status, reason: 'borroso' }
    })
    expect(state.failure).toBeNull()
  })

  it('ignores a result with an old request id', () => {
    const before = run([startIdentify('r2')])
    const after = scanReducer(before, { type: 'identified', requestId: 'r1', result: identified })
    expect(after).toBe(before)
    const failed = scanReducer(before, {
      type: 'identifyFailed',
      requestId: 'r1',
      failure: { code: 'network', message: 'x' }
    })
    expect(failed).toBe(before)
  })

  it('records a failure with its details', () => {
    const state = run([
      startIdentify(),
      {
        type: 'identifyFailed',
        requestId: 'r1',
        failure: { code: 'rate_limited', message: 'espera', details: { retryAfterSeconds: 20 } }
      }
    ])
    expect(state).toMatchObject({
      step: 'failed',
      failure: { code: 'rate_limited', details: { retryAfterSeconds: 20 } }
    })
  })
})

describe('cancel and stale results', () => {
  it('returns to the captured image as a cancelled failure and ignores a late result', () => {
    const cancelled = run([startIdentify(), { type: 'cancel' }])
    expect(cancelled).toMatchObject({ step: 'failed', failure: { code: 'cancelled' }, capture })
    const late = scanReducer(cancelled, { type: 'identified', requestId: 'r1', result: identified })
    expect(late).toBe(cancelled)
  })

  it('cancel does nothing outside identifying', () => {
    const state = initialScanState()
    expect(scanReducer(state, { type: 'cancel' })).toBe(state)
  })
})

describe('retry and manual entry', () => {
  const failed = () =>
    run([
      startIdentify(),
      { type: 'identifyFailed', requestId: 'r1', failure: { code: 'network', message: 'x' } }
    ])

  it('retry reuses the same capture with a new request id', () => {
    const state = scanReducer(failed(), { type: 'retry', requestId: 'r2' })
    expect(state).toMatchObject({ step: 'identifying', requestId: 'r2', failure: null })
    expect(state.capture).toBe(capture)
  })

  it('retry also works after a not-recognized result', () => {
    const result: IdentifyResult = {
      status: 'not_a_card',
      reason: null,
      provider: 'openai',
      model: 'm'
    }
    const state = run([
      startIdentify(),
      { type: 'identified', requestId: 'r1', result },
      { type: 'retry', requestId: 'r2' }
    ])
    expect(state.step).toBe('identifying')
  })

  it.each([['failed'], ['notRecognized']])('manual entry from %s opens an empty form', (kind) => {
    const from =
      kind === 'failed'
        ? failed()
        : run([
            startIdentify(),
            {
              type: 'identified',
              requestId: 'r1',
              result: { status: 'unreadable', reason: null, provider: 'openai', model: 'm' }
            }
          ])
    const state = scanReducer(from, { type: 'manual' })
    expect(state.step).toBe('review')
    expect(state.capture).toBe(capture)
    expect(state.form).toMatchObject({
      name: '',
      game: '',
      finish: 'Normal',
      condition: 'NM',
      qty: '1'
    })
    expect(state.source).toBeNull()
    expect(state.lowConfidence).toBe(false)
  })

  it('manual entry is not available from live', () => {
    const state = initialScanState()
    expect(scanReducer(state, { type: 'manual' })).toBe(state)
  })
})

describe('applying a verified candidate', () => {
  const review = () =>
    run([startIdentify(), { type: 'identified', requestId: 'r1', result: identified }])
  const catalog = { external_id: 'scryfall:lea-161', price_ref: 2.5, price_currency: 'USD' as const }

  it('does nothing until an apply action arrives', () => {
    const state = review()
    expect(state.catalog).toBeNull()
    expect(state.updated).toEqual([])
  })

  it('fills the form, keeps the catalog link and marks the changed fields', () => {
    const state = review()
    const values = { ...state.form, rarity: 'Common' }
    const applied = scanReducer(state, {
      type: 'apply',
      values,
      catalog,
      updated: ['rarity']
    })
    expect(applied.form.rarity).toBe('Common')
    expect(applied.form.finish).toBe(state.form.finish)
    expect(applied.catalog).toEqual(catalog)
    expect(applied.updated).toEqual(['rarity'])
  })

  it('editing an updated field removes its mark but keeps the catalog link', () => {
    const applied = scanReducer(review(), {
      type: 'apply',
      values: { ...review().form, rarity: 'Common' },
      catalog,
      updated: ['rarity', 'set_name']
    })
    const edited = scanReducer(applied, { type: 'edit', field: 'rarity', value: 'Rare' })
    expect(edited.updated).toEqual(['set_name'])
    expect(edited.catalog).toEqual(catalog)
  })

  it('ignoring drops the catalog link and the marks but keeps the form values', () => {
    const applied = scanReducer(review(), {
      type: 'apply',
      values: { ...review().form, rarity: 'Common' },
      catalog,
      updated: ['rarity']
    })
    const dropped = scanReducer(applied, { type: 'dropCatalog' })
    expect(dropped.catalog).toBeNull()
    expect(dropped.updated).toEqual([])
    expect(dropped.form.rarity).toBe('Common')
  })

  it('apply is ignored outside review', () => {
    const state = initialScanState()
    expect(
      scanReducer(state, { type: 'apply', values: state.form, catalog, updated: [] })
    ).toBe(state)
  })

  it('a new capture starts without any catalog data', () => {
    const applied = scanReducer(review(), {
      type: 'apply',
      values: review().form,
      catalog,
      updated: []
    })
    const next = scanReducer(
      scanReducer(applied, { type: 'discard' }),
      startIdentify('r2')
    )
    expect(next.catalog).toBeNull()
    expect(next.updated).toEqual([])
  })
})

describe('review, editing and saving', () => {
  const review = () =>
    run([startIdentify(), { type: 'identified', requestId: 'r1', result: identified }])

  it('editing clears the highlight, the field error and the estimate label', () => {
    const state = run(
      [
        { type: 'edit', field: 'number', value: '162' },
        { type: 'edit', field: 'condition', value: 'NM' }
      ],
      review()
    )
    expect(state.form.number).toBe('162')
    expect(state.uncertain).toEqual([])
    expect(state.estimatedCondition).toBe(false)
  })

  it('submit with invalid data stays in review with errors and keeps input', () => {
    const state = run(
      [
        { type: 'edit', field: 'name', value: '  ' },
        { type: 'submit', another: false }
      ],
      review()
    )
    expect(state.step).toBe('review')
    expect(state.errors.name).toBeDefined()
    expect(state.form.number).toBe('161')
    const fixed = scanReducer(state, { type: 'edit', field: 'name', value: 'Bolt' })
    expect(fixed.errors.name).toBeUndefined()
  })

  it('a save failure returns to review keeping the form and showing the error', () => {
    const state = run(
      [
        { type: 'edit', field: 'name', value: 'Bolt 2' },
        { type: 'submit', another: false },
        { type: 'saveFailed', message: 'La carpeta ya no existe.' }
      ],
      review()
    )
    expect(state).toMatchObject({ step: 'review', saveError: 'La carpeta ya no existe.' })
    expect(state.form.name).toBe('Bolt 2')
  })

  it('single save shows the saved screen and counts the session', () => {
    const result = { card: { id: 1 } as never, merged: true }
    const state = run(
      [
        { type: 'edit', field: 'folder_id', value: '3' },
        { type: 'edit', field: 'position', value: 'Página 2' },
        { type: 'submit', another: false },
        { type: 'saved', result }
      ],
      review()
    )
    expect(state).toMatchObject({ step: 'saved', saved: result, sessionCount: 1 })
    expect(hasUnsavedCapture(state)).toBe(false)
    const next = scanReducer(state, { type: 'scanAnother' })
    expect(next).toMatchObject({
      step: 'live',
      capture: null,
      defaults: { folder_id: '3', position: 'Página 2' },
      sessionCount: 1
    })
  })

  it('save and scan another returns to live and carries folder and position to the next form', () => {
    const state = run(
      [
        { type: 'edit', field: 'folder_id', value: '3' },
        { type: 'edit', field: 'position', value: 'Página 2' },
        { type: 'submit', another: true },
        { type: 'saved', result: { card: { id: 1 } as never, merged: false } },
        startIdentify('r2'),
        { type: 'identified', requestId: 'r2', result: identified }
      ],
      review()
    )
    expect(state.form).toMatchObject({ folder_id: '3', position: 'Página 2' })
    expect(state.sessionCount).toBe(1)
  })

  it('shows the last saved card on the live screen in continuous mode', () => {
    const state = run(
      [
        { type: 'submit', another: true },
        { type: 'saved', result: { card: { id: 7 } as never, merged: true } }
      ],
      review()
    )
    expect(state.step).toBe('live')
    expect(state.saved?.merged).toBe(true)
  })

  it('counts several saves in one session', () => {
    let state = review()
    for (let i = 0; i < 3; i += 1) {
      state = run(
        [
          { type: 'submit', another: true },
          { type: 'saved', result: { card: { id: i } as never, merged: false } },
          startIdentify(`n${i}`),
          { type: 'identified', requestId: `n${i}`, result: identified }
        ],
        state
      )
    }
    expect(state.sessionCount).toBe(3)
  })

  it('discard returns to live without saving and keeps defaults and counter', () => {
    const state = run([{ type: 'discard' }], review())
    expect(state).toMatchObject({ step: 'live', capture: null, saved: null })
  })

  it('does not discard while saving', () => {
    const saving = run([{ type: 'submit', another: false }], review())
    expect(scanReducer(saving, { type: 'discard' })).toBe(saving)
  })

  it('protects an open review form but not the live preview', () => {
    expect(hasUnsavedCapture(review())).toBe(true)
    expect(hasUnsavedCapture(initialScanState())).toBe(false)
  })
})
