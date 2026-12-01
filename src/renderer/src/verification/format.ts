import type { Currency } from '@shared/schemas'

export function formatPrice(value: number, currency: Currency): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency }).format(value)
}

/** A card's saved reference price with its age, or null when the card has none in a known currency. */
export function storedPrice(
  card: {
    price_ref: number | null
    price_currency: string | null
    price_updated_at: string | null
  },
  now: number
): string | null {
  if (card.price_ref === null) return null
  if (card.price_currency !== 'USD' && card.price_currency !== 'EUR') return null
  const amount = formatPrice(card.price_ref, card.price_currency)
  const age = priceAge(card.price_updated_at, now)
  return age ? `${amount} · ${age}` : amount
}

/** How long ago a reference price was updated, in Spanish; null when the time is unknown. */
export function priceAge(updatedAt: string | null | undefined, now: number): string | null {
  if (!updatedAt) return null
  const time = Date.parse(updatedAt)
  if (Number.isNaN(time)) return null
  const minutes = Math.floor((now - time) / 60_000)
  if (minutes < 1) return 'hace menos de 1 min'
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return `hace ${hours} h`
  return `hace ${Math.floor(hours / 24)} días`
}
