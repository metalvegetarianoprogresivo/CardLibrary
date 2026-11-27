import { describe, expect, it } from 'vitest'
import { describeFailure, describeNotRecognized } from './scanErrors'

const context = { activeProvider: 'openai', otherProviderHasKey: false } as const

describe('describeFailure', () => {
  it('names the provider that is missing a key and links to Ajustes', () => {
    const view = describeFailure(
      { code: 'no_api_key', message: 'Falta la clave de OpenAI.', details: { provider: 'openai' } },
      context
    )
    expect(view).toMatchObject({
      title: 'Falta la clave de OpenAI',
      showSettingsLink: true,
      hint: null
    })
  })

  it('suggests switching provider when only the other one has a key', () => {
    const view = describeFailure(
      { code: 'no_api_key', message: 'x', details: { provider: 'openai' } },
      { ...context, otherProviderHasKey: true }
    )
    expect(view.hint).toMatch(/cambiar de proveedor/)
  })

  it.each([
    ['auth_failed', 'rechazó la clave', true],
    ['model_not_found', 'Modelo no encontrado', true],
    ['network', 'Sin conexión', false],
    ['timeout', 'Tiempo de espera agotado', false],
    ['rate_limited', 'Demasiadas solicitudes', false],
    ['quota_exceeded', 'Sin crédito o cuota', false],
    ['invalid_response', 'Respuesta no válida', false],
    ['unavailable', 'no está disponible', false],
    ['cancelled', 'Identificación cancelada', false],
    ['internal', 'No se pudo identificar', false]
  ])('%s has a title and the main message as body', (code, title, link) => {
    const view = describeFailure(
      { code, message: 'mensaje de main', details: { provider: 'anthropic' } },
      context
    )
    expect(view.title).toContain(title)
    expect(view.body).toBe('mensaje de main')
    expect(view.showSettingsLink).toBe(link)
  })

  it('keeps the wait time that main put in the rate-limit message', () => {
    const view = describeFailure(
      { code: 'rate_limited', message: 'Espera 20 segundos.', details: { retryAfterSeconds: 20 } },
      context
    )
    expect(view.body).toContain('20 segundos')
  })

  it('does not suggest waiting when the quota is exhausted', () => {
    const view = describeFailure(
      { code: 'quota_exceeded', message: 'Revisa la facturación.' },
      context
    )
    expect(`${view.title} ${view.body} ${view.hint ?? ''}`).not.toMatch(/espera/i)
  })
})

describe('describeNotRecognized', () => {
  it('explains a missing card and uses the model reason when present', () => {
    expect(describeNotRecognized('not_a_card', 'Es una mesa vacía').body).toBe('Es una mesa vacía')
    expect(describeNotRecognized('not_a_card', null).title).toBe('No se reconoció una carta')
  })

  it('suggests lighting and framing for an unreadable card', () => {
    expect(describeNotRecognized('unreadable', null).body).toMatch(/iluminación/)
  })
})
