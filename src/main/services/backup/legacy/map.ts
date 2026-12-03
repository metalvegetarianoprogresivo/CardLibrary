import type { Condition, Finish } from '../../../../shared/schemas'
import type { CardCreateRequest } from '../../../../shared/schemas'

const LANGUAGE_ALIASES: Record<string, string> = {
  english: 'en',
  en: 'en',
  spanish: 'es',
  español: 'es',
  espanol: 'es',
  es: 'es',
  french: 'fr',
  français: 'fr',
  francais: 'fr',
  fr: 'fr',
  german: 'de',
  deutsch: 'de',
  de: 'de',
  italian: 'it',
  italiano: 'it',
  it: 'it',
  portuguese: 'pt',
  portugués: 'pt',
  portugues: 'pt',
  pt: 'pt',
  japanese: 'ja',
  japonés: 'ja',
  japones: 'ja',
  ja: 'ja',
  jp: 'ja',
  korean: 'ko',
  ko: 'ko',
  kr: 'ko',
  russian: 'ru',
  ru: 'ru',
  chinese: 'zhs',
  'simplified chinese': 'zhs',
  zhs: 'zhs',
  'traditional chinese': 'zht',
  zht: 'zht',
  phyrexian: 'ph'
}

export function mapLanguage(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const key = trimmed.toLowerCase()
  return LANGUAGE_ALIASES[key] ?? trimmed.slice(0, 20)
}

export function mapCondition(raw: string): Condition {
  const key = raw.trim().toLowerCase()
  if (!key) return 'NM'
  if (key === 'm' || key === 'mint' || key === 'nm' || key === 'near mint' || key === 'nearmint') {
    return 'NM'
  }
  if (key === 'lp' || key === 'lightly played' || key === 'light played' || key === 'excellent') {
    return 'LP'
  }
  if (key === 'mp' || key === 'moderately played' || key === 'played' || key === 'good') {
    return 'MP'
  }
  if (key === 'hp' || key === 'heavily played' || key === 'poor') {
    return 'HP'
  }
  if (key === 'd' || key === 'dm' || key === 'dmg' || key === 'damaged') {
    return 'DMG'
  }
  return 'NM'
}

/** Maps Moxfield Foil / Archidekt Finish into CardLibrary finishes. Etched → Otro. */
export function mapFinish(raw: string, style: 'moxfield' | 'archidekt'): Finish {
  const key = raw.trim().toLowerCase()
  if (style === 'moxfield') {
    if (!key) return 'Normal'
    if (key === 'foil') return 'Foil'
    if (key === 'etched') return 'Otro'
    return 'Normal'
  }
  if (!key || key === 'normal' || key === 'nonfoil' || key === 'false' || key === '0') return 'Normal'
  if (key === 'foil' || key === 'true' || key === '1') return 'Foil'
  if (key === 'etched') return 'Otro'
  return 'Normal'
}

export function parseQuantity(raw: string): number | null {
  if (!raw.trim()) return null
  const n = Number.parseInt(raw.trim(), 10)
  if (!Number.isFinite(n) || n <= 0) return null
  return n
}

export function parsePrice(raw: string): number | null {
  const trimmed = raw.trim().replace(/[^0-9.,-]/g, '')
  if (!trimmed) return null
  const normalized = trimmed.includes(',') && !trimmed.includes('.')
    ? trimmed.replace(',', '.')
    : trimmed.replace(/,/g, '')
  const n = Number.parseFloat(normalized)
  if (!Number.isFinite(n) || n < 0) return null
  return n
}

export function isTruthyFlag(raw: string): boolean {
  const key = raw.trim().toLowerCase()
  return key === 'true' || key === '1' || key === 'yes' || key === 'y'
}

export function baseMtgCard(
  partial: Omit<CardCreateRequest, 'game' | 'image_path'> & {
    game?: CardCreateRequest['game']
    image_path?: null
  }
): CardCreateRequest {
  return {
    game: 'mtg',
    image_path: null,
    ...partial
  }
}
