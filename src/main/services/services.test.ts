import { afterEach, describe, expect, it, vi } from 'vitest'
import { lookupPokemonTcgCard } from './pokemontcg'
import { lookupScryfallCard } from './scryfall'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('lookup service stubs', () => {
  it('scryfall throws "not implemented" without a network request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await expect(lookupScryfallCard({ name: 'Lightning Bolt' })).rejects.toThrow(/not implemented/i)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('pokemontcg throws "not implemented" without a network request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await expect(lookupPokemonTcgCard({ name: 'Charizard' })).rejects.toThrow(/not implemented/i)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
