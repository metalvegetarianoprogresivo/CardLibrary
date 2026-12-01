import { describe, expect, it } from 'vitest'
import { formatPrice, priceAge, storedPrice } from './format'

const NOW = Date.parse('2026-11-27T12:00:00.000Z')

describe('formatPrice', () => {
  it('formats the amount with the currency symbol for the given currency', () => {
    expect(formatPrice(2.5, 'USD')).toMatch(/2\.50/)
    expect(formatPrice(2.5, 'EUR')).toMatch(/2\.50/)
    expect(formatPrice(2.5, 'EUR')).not.toEqual(formatPrice(2.5, 'USD'))
  })
})

describe('storedPrice', () => {
  it('is null without a price or with an unknown currency', () => {
    expect(
      storedPrice({ price_ref: null, price_currency: 'USD', price_updated_at: null }, NOW)
    ).toBeNull()
    expect(
      storedPrice({ price_ref: 3, price_currency: 'GBP', price_updated_at: null }, NOW)
    ).toBeNull()
  })

  it('shows the amount and its age', () => {
    const text = storedPrice(
      { price_ref: 3, price_currency: 'EUR', price_updated_at: '2026-11-27T11:00:00.000Z' },
      NOW
    )
    expect(text).toMatch(/3\.00/)
    expect(text).toContain('hace 1 h')
  })
})

describe('priceAge', () => {
  it('returns null when the time is missing or unreadable', () => {
    expect(priceAge(null, NOW)).toBeNull()
    expect(priceAge(undefined, NOW)).toBeNull()
    expect(priceAge('no es fecha', NOW)).toBeNull()
  })

  it('describes minutes, hours and days in Spanish', () => {
    expect(priceAge('2026-11-27T11:59:40.000Z', NOW)).toBe('hace menos de 1 min')
    expect(priceAge('2026-11-27T11:55:00.000Z', NOW)).toBe('hace 5 min')
    expect(priceAge('2026-11-27T09:00:00.000Z', NOW)).toBe('hace 3 h')
    expect(priceAge('2026-11-26T12:00:00.000Z', NOW)).toBe('hace 24 h')
    expect(priceAge('2026-11-25T12:00:00.000Z', NOW)).toBe('hace 2 días')
  })

  it('treats a time in the future as recent', () => {
    expect(priceAge('2026-11-27T13:00:00.000Z', NOW)).toBe('hace menos de 1 min')
  })
})
