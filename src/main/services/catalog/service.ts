import type {
  CatalogSource,
  VerifyInput,
  VerifySavedInput,
  VerificationResult
} from '../../../shared/catalog'
import type { PreviewImageInput, PreviewImageResult } from '../../../shared/catalog'
import { AppError } from '../../../shared/result'
import type { Card, Currency, Game } from '../../../shared/schemas'
import type { Db } from '../../db/database'
import { getCard } from '../../db/cards'
import { createCatalogCache, createCatalogClient } from './cache'
import type { CatalogConfig } from './config'
import { createCatalogHttp, realClock } from './http'
import type { FetchLike } from './http'
import { createImagePreviewer } from './image'
import type { ImagePreviewer } from './image'
import { createScryfallPort } from './scryfall'
import { createTcgdexPort } from './tcgdex'
import type { Identified } from './types'
import { unverifiedResult, verifyByIdentifier, verifyIdentified } from './verify'
import type { VerifyPorts } from './verify'

export const VERIFY_DEADLINE_MS = 30_000

interface InFlight {
  controller: AbortController
  timedOut: boolean
}

export interface CatalogSettings {
  verification: { enabled: boolean; currency: Currency }
}

export interface CatalogService {
  verify(input: VerifyInput): Promise<VerificationResult>
  verifySaved(input: VerifySavedInput): Promise<VerificationResult>
  cancel(requestId: string): void
  previewImage(input: PreviewImageInput): Promise<PreviewImageResult>
}

export interface CatalogServiceOptions {
  db: Db
  settings: { view(): { verification: CatalogSettings['verification'] } }
  config: CatalogConfig
  fetch: FetchLike
  log?: (line: string) => void
  now?: () => number
  deadlineMs?: number
  ports?: VerifyPorts
  images?: ImagePreviewer
}

/** Runs verifications and image downloads; each request id maps to one cancellable run. */
export function createCatalogService(options: CatalogServiceOptions): CatalogService {
  const { db, settings, config } = options
  const now = options.now ?? (() => Date.now())
  const log = options.log ?? ((line: string) => console.warn(line))
  const deadlineMs = options.deadlineMs ?? VERIFY_DEADLINE_MS

  const cache = createCatalogCache(db)
  cache.prune(now())

  const ports: VerifyPorts = options.ports ?? buildPorts()
  const images =
    options.images ??
    createImagePreviewer({ fetch: options.fetch, devOrigin: config.imageDevOrigin, log })
  const inFlight = new Map<string, InFlight>()

  function buildPorts(): VerifyPorts {
    const shared = { fetch: options.fetch, clock: realClock, userAgent: config.userAgent, log }
    const scryfallHttp = createCatalogHttp({
      ...shared,
      service: 'scryfall',
      baseUrl: config.scryfallBaseUrl
    })
    const tcgdexHttp = createCatalogHttp({
      ...shared,
      service: 'tcgdex',
      baseUrl: config.tcgdexBaseUrl
    })
    return {
      scryfall: createScryfallPort({
        client: createCatalogClient({ service: 'scryfall', http: scryfallHttp, cache, now }),
        now
      }),
      tcgdex: createTcgdexPort({
        client: createCatalogClient({ service: 'tcgdex', http: tcgdexHttp, cache, now })
      })
    }
  }

  async function runWithDeadline<T>(
    requestId: string,
    work: (run: { signal: AbortSignal; timedOut(): boolean }) => Promise<T>
  ): Promise<T> {
    if (inFlight.has(requestId)) {
      throw new AppError('validation', 'Ya hay una verificación en curso con ese identificador.')
    }
    const entry: InFlight = { controller: new AbortController(), timedOut: false }
    inFlight.set(requestId, entry)
    const timer = setTimeout(() => {
      entry.timedOut = true
      entry.controller.abort(new Error('deadline'))
    }, deadlineMs)
    try {
      return await work({ signal: entry.controller.signal, timedOut: () => entry.timedOut })
    } finally {
      clearTimeout(timer)
      inFlight.delete(requestId)
    }
  }

  function currentSettings(): CatalogSettings['verification'] {
    return settings.view().verification
  }

  function identifiedFromInput(input: Omit<VerifyInput, 'requestId'>): Identified {
    return {
      game: input.game,
      name: input.name,
      nameEn: input.name_en ?? null,
      setName: input.set_name ?? null,
      setCode: input.set_code ?? null,
      number: input.number ?? null,
      lang: input.lang ?? null,
      finish: input.finish ?? null
    }
  }

  function identifiedFromCard(card: Card): Identified {
    return {
      game: card.game,
      name: card.name,
      nameEn: card.name_en,
      setName: card.set_name,
      setCode: card.set_code,
      number: card.number,
      lang: card.lang,
      finish: card.finish
    }
  }

  function sourceOfCard(game: Game): CatalogSource | null {
    return game === 'mtg' ? 'scryfall' : game === 'pokemon' ? 'tcgdex' : null
  }

  return {
    async verify({ requestId, ...input }) {
      const settingsView = currentSettings()
      if (!settingsView.enabled) return unverifiedResult('disabled', null)
      const identified = identifiedFromInput(input)
      return runWithDeadline(requestId, (run) =>
        verifyIdentified(identified, settingsView.currency, ports, {
          signal: run.signal,
          timedOut: run.timedOut,
          refresh: false
        })
      )
    },

    async verifySaved({ requestId, id }) {
      const card = getCard(db, id)
      const settingsView = currentSettings()
      if (!settingsView.enabled) return unverifiedResult('disabled', sourceOfCard(card.game))
      const identified = identifiedFromCard(card)
      return runWithDeadline(requestId, (run) => {
        const verifyRun = { signal: run.signal, timedOut: run.timedOut, refresh: true }
        if (card.external_id) {
          return verifyByIdentifier(
            card.external_id,
            identified,
            settingsView.currency,
            ports,
            verifyRun
          )
        }
        return verifyIdentified(identified, settingsView.currency, ports, verifyRun)
      })
    },

    cancel(requestId) {
      inFlight.get(requestId)?.controller.abort()
    },

    async previewImage({ requestId, url }) {
      const controller = new AbortController()
      if (inFlight.has(requestId)) {
        throw new AppError('validation', 'Ya hay una imagen en curso con ese identificador.')
      }
      inFlight.set(requestId, { controller, timedOut: false })
      try {
        const image = await images.fetchPreview(url, controller.signal)
        return { contentType: image.contentType, bytes: image.bytes }
      } finally {
        inFlight.delete(requestId)
      }
    }
  }
}
