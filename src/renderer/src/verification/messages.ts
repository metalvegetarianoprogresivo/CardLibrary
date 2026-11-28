import { CATALOG_LABELS } from '@shared/catalog'
import type { Candidate, VerificationNote, VerificationResult } from '@shared/catalog'
import { formatPrice, priceAge } from './format'

export const VERIFICATION_DISABLED_TEXT =
  'La verificación está desactivada. Actívala en Ajustes para consultar el catálogo.'

export const NO_CATALOG_TEXT =
  'La verificación está disponible para cartas de Magic y Pokémon.'

export const DISCLOSURE_TEXT =
  'Se consultan Scryfall (Magic) y TCGdex (Pokémon). Solo se envían el nombre, la edición, el número y el idioma de la carta; nunca la foto ni tus datos de inventario.'

export const PRICE_DISCLAIMER = 'Precio de referencia, no una valoración.'

const NOTE_TEXT: Record<VerificationNote, string> = {
  language_fallback: 'El catálogo no ofrece el idioma de la carta: se usó la versión en inglés.',
  language_not_found:
    'No existe esta carta en el idioma de la carta: se usó la versión en inglés.',
  cache_recent: 'Los datos son recientes y vienen de la caché local.'
}

export function noteTexts(notes: readonly VerificationNote[]): string[] {
  return notes.map((note) => NOTE_TEXT[note])
}

export interface ResultHeading {
  tone: 'success' | 'warning'
  text: string
}

export function resultHeading(result: VerificationResult): ResultHeading {
  if (result.status === 'verified') return { tone: 'success', text: 'Carta verificada' }
  if (result.status === 'ambiguous') {
    return result.candidates.length > 1
      ? { tone: 'warning', text: 'Varias ediciones posibles: elige una' }
      : { tone: 'warning', text: 'Coincidencia dudosa: revísala antes de aplicarla' }
  }
  return { tone: 'warning', text: 'No verificada' }
}

export function unverifiedText(result: VerificationResult): string {
  return result.message ?? 'No se pudo verificar la carta.'
}

export function retryHint(result: VerificationResult): string | null {
  if (result.reason !== 'rate_limited' || result.retryAfterSeconds === undefined) return null
  return `Puedes volver a intentarlo en ${result.retryAfterSeconds} s.`
}

export function sourceLabel(result: VerificationResult): string {
  return result.source ? CATALOG_LABELS[result.source] : 'el catálogo'
}

export function priceSummary(candidate: Candidate, now: number): string {
  const { price } = candidate
  if (price.value === null) {
    return price.reason === 'finish_not_offered'
      ? 'Este acabado no tiene precio de referencia en esta fuente.'
      : 'Sin precio de referencia.'
  }
  const amount = formatPrice(price.value, price.currency)
  const age = priceAge(price.updated_at, now)
  return age ? `${amount} · ${age}` : amount
}
