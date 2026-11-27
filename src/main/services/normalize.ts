import { LOW_CONFIDENCE_THRESHOLD, WireReplySchema } from '../../shared/identify'
import type { IdentifyResult } from '../../shared/identify'
import type { ProviderId } from '../../shared/schemas'
import { InvalidReplyError } from './providers/types'

const blankToNull = (value: string | null): string | null => {
  const trimmed = value?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

/**
 * Validates a provider's raw reply against the shared schema and turns it into the
 * discriminated result. Nothing unvalidated, and no extra key a model might add, reaches the
 * renderer. Throws `InvalidReplyError` for anything that does not satisfy the schema.
 */
export function normalizeReply(raw: unknown, provider: ProviderId, model: string): IdentifyResult {
  const parsed = WireReplySchema.safeParse(raw)
  if (!parsed.success) throw new InvalidReplyError('The reply does not match the schema.')
  const reply = parsed.data
  const source = { provider, model }

  if (reply.status !== 'identified') {
    return { status: reply.status, reason: blankToNull(reply.reason), ...source }
  }

  const name = blankToNull(reply.name)
  if (reply.game === null || name === null) {
    throw new InvalidReplyError('An identified card needs a game and a name.')
  }
  const uncertain = [...new Set(reply.uncertain_fields)]
  return {
    status: 'identified',
    card: {
      game: reply.game,
      name,
      name_en: blankToNull(reply.name_en),
      set_name: blankToNull(reply.set_name),
      set_code: blankToNull(reply.set_code),
      number: blankToNull(reply.number),
      rarity: blankToNull(reply.rarity),
      type: blankToNull(reply.type),
      lang: blankToNull(reply.lang),
      finish: reply.finish,
      condition: reply.condition
    },
    confidence: reply.confidence,
    uncertain_fields: uncertain,
    low_confidence: reply.confidence < LOW_CONFIDENCE_THRESHOLD || uncertain.length > 0,
    ...source
  }
}
