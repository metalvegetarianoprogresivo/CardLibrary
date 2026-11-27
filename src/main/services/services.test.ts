import { afterEach, describe, expect, it, vi } from 'vitest'
import { createIdentifyService } from './identify'
import { lookupPokemonTcgCard } from './pokemontcg'
import { lookupScryfallCard } from './scryfall'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('service stubs', () => {
  it('identify throws "not implemented" and never touches the network or the key', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const getApiKey = vi.fn(() => 'sk-ant-secret')
    const service = createIdentifyService({ getApiKey, getModel: () => 'any-model' })

    await expect(
      service.identifyCard({ imageBase64: 'AAAA', mediaType: 'image/jpeg' })
    ).rejects.toThrow(/not implemented/i)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(getApiKey).not.toHaveBeenCalled()
  })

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
