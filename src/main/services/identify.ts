import type Anthropic from '@anthropic-ai/sdk'
import { DEFAULT_MODEL } from '../../shared/schemas'
import type { IdentifyInput, IdentifyResult } from '../../shared/schemas'
import { NotImplementedError } from './errors'

/** Everything the identification service needs from the rest of main, injected for testability. */
export interface IdentifyDependencies {
  /** Decrypts the stored API key on demand; returns null when none is configured. */
  getApiKey: () => string | null
  getModel: () => string
  /** Lets later changes inject a client; the stub never creates one. */
  createClient?: (apiKey: string) => Anthropic
}

export type IdentifyRequest = IdentifyInput & { model?: string }

export interface IdentifyService {
  identifyCard(request: IdentifyRequest): Promise<IdentifyResult>
}

export function createIdentifyService(
  deps: IdentifyDependencies = { getApiKey: () => null, getModel: () => DEFAULT_MODEL }
): IdentifyService {
  void deps
  return {
    async identifyCard(_request) {
      throw new NotImplementedError('Card identification (identify)')
    }
  }
}
