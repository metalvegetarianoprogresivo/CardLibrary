import { describe, expect, it } from 'vitest'
import {
  emptyForm,
  formFromIdentified,
  isHighlighted,
  validateForm,
  withoutUncertain
} from './formModel'

const valid = { ...emptyForm(), game: 'mtg', name: 'Lightning Bolt' }

describe('validateForm', () => {
  it('requires a game and a name with Spanish messages', () => {
    const outcome = validateForm(emptyForm())
    expect(outcome).toEqual({
      ok: false,
      errors: { game: 'Elige el juego de la carta.', name: 'Escribe el nombre de la carta.' }
    })
  })

  it('rejects a whitespace-only name', () => {
    const outcome = validateForm({ ...valid, name: '   ' })
    expect(outcome.ok).toBe(false)
  })

  it.each(['0', '-1', '1.5', 'abc', '', '1e3', '1000001'])('rejects quantity %j', (qty) => {
    const outcome = validateForm({ ...valid, qty })
    expect(outcome).toMatchObject({
      ok: false,
      errors: { qty: 'La cantidad debe ser un número entero de 1 o más.' }
    })
  })

  it('rejects values outside the allowed finish and condition lists', () => {
    const outcome = validateForm({ ...valid, finish: 'Brillante', condition: 'MINT' })
    expect(outcome).toMatchObject({
      ok: false,
      errors: { finish: expect.any(String), condition: expect.any(String) }
    })
  })

  it('rejects text longer than the database limits', () => {
    const outcome = validateForm({ ...valid, number: '1'.repeat(51) })
    expect(outcome).toMatchObject({ ok: false, errors: { number: expect.any(String) } })
  })

  it('builds a payload with trimmed text, null folder and no empty optionals', () => {
    const outcome = validateForm({
      ...valid,
      name: ' Lightning Bolt ',
      number: ' 161 ',
      position: ''
    })
    expect(outcome).toEqual({
      ok: true,
      card: {
        game: 'mtg',
        name: 'Lightning Bolt',
        number: '161',
        finish: 'Normal',
        condition: 'NM',
        qty: 1,
        folder_id: null
      }
    })
  })

  it('sends the chosen folder as a number and never an image path', () => {
    const outcome = validateForm({ ...valid, folder_id: '4', position: 'Página 1', qty: '3' })
    expect(outcome).toMatchObject({
      ok: true,
      card: { folder_id: 4, position: 'Página 1', qty: 3 }
    })
    expect(outcome.ok && 'image_path' in outcome.card).toBe(false)
  })
})

describe('formFromIdentified', () => {
  it('takes absent values as empty and applies finish, condition and quantity defaults', () => {
    const form = formFromIdentified(
      {
        game: 'pokemon',
        name: 'Pikachu',
        name_en: null,
        set_name: null,
        set_code: null,
        number: null,
        rarity: null,
        type: null,
        lang: null,
        finish: null,
        condition: null
      },
      { folder_id: '2', position: 'P1' }
    )
    expect(form).toMatchObject({
      game: 'pokemon',
      number: '',
      finish: 'Normal',
      condition: 'NM',
      qty: '1',
      folder_id: '2',
      position: 'P1'
    })
  })

  it('keeps markup as literal text', () => {
    const form = formFromIdentified(
      {
        game: 'mtg',
        name: '<img src=x onerror=alert(1)>',
        name_en: null,
        set_name: null,
        set_code: null,
        number: null,
        rarity: null,
        type: null,
        lang: null,
        finish: null,
        condition: null
      },
      { folder_id: '', position: '' }
    )
    expect(form.name).toBe('<img src=x onerror=alert(1)>')
  })
})

describe('uncertain-field flags', () => {
  it('highlights listed fields until they are removed', () => {
    expect(isHighlighted('number', ['number', 'name'])).toBe(true)
    expect(isHighlighted('rarity', ['number'])).toBe(false)
    expect(withoutUncertain(['number', 'name'], 'number')).toEqual(['name'])
  })
})
