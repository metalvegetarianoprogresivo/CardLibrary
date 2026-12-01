import { AppError } from '../../../shared/result'

export const IMAGE_HOSTS = ['cards.scryfall.io', 'assets.tcgdex.net'] as const
const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const IMAGE_TIMEOUT_MS = 10_000
const LRU_SIZE = 20

export interface PreviewImage {
  contentType: string
  bytes: Uint8Array<ArrayBuffer>
}

export interface ImagePreviewer {
  fetchPreview(url: string, signal: AbortSignal): Promise<PreviewImage>
}

export interface ImagePreviewOptions {
  fetch: (url: string, init: RequestInit) => Promise<Response>
  /** Extra origin allowed in development so the fake catalog server's images can be shown. */
  devOrigin: string | null
  log?: (line: string) => void
}

/**
 * Downloads only the official image of a selected candidate. Bytes are kept in a small memory
 * LRU and never written to disk. Redirects are refused so the host check cannot be bypassed.
 */
export function createImagePreviewer(options: ImagePreviewOptions): ImagePreviewer {
  const cache = new Map<string, PreviewImage>()
  const log = options.log ?? (() => undefined)

  function assertAllowed(url: URL): void {
    const httpsHost =
      url.protocol === 'https:' && (IMAGE_HOSTS as readonly string[]).includes(url.hostname)
    const devMatch = options.devOrigin !== null && url.origin === options.devOrigin
    if (!httpsHost && !devMatch)
      throw new AppError('validation', 'La imagen no está en un servicio permitido.')
  }

  function remember(url: string, image: PreviewImage): void {
    cache.delete(url)
    cache.set(url, image)
    if (cache.size > LRU_SIZE) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) cache.delete(oldest)
    }
  }

  return {
    async fetchPreview(rawUrl, signal) {
      let url: URL
      try {
        url = new URL(rawUrl)
      } catch {
        throw new AppError('validation', 'La dirección de la imagen no es válida.')
      }
      assertAllowed(url)

      const cached = cache.get(url.href)
      if (cached) {
        remember(url.href, cached)
        return cached
      }

      const attempt = new AbortController()
      const forward = () => attempt.abort(signal.reason)
      signal.addEventListener('abort', forward, { once: true })
      const timer = setTimeout(() => attempt.abort(new Error('timeout')), IMAGE_TIMEOUT_MS)
      try {
        const image = await download(url, attempt.signal)
        remember(url.href, image)
        return image
      } catch (error) {
        if (error instanceof AppError) throw error
        log(`[catalog-image] category=${signal.aborted ? 'cancelled' : 'unavailable'}`)
        throw new AppError('unavailable', 'La imagen oficial no se pudo cargar.')
      } finally {
        clearTimeout(timer)
        signal.removeEventListener('abort', forward)
      }
    }
  }

  async function download(url: URL, signal: AbortSignal): Promise<PreviewImage> {
    const response = await options.fetch(url.href, {
      headers: { Accept: 'image/*' },
      redirect: 'error',
      signal
    })
    if (!response.ok) throw new AppError('unavailable', 'La imagen oficial no se pudo cargar.')
    const contentType = response.headers.get('content-type') ?? ''
    if (!contentType.toLowerCase().startsWith('image/')) {
      throw new AppError('invalid_response', 'El servicio no devolvió una imagen.')
    }
    const declared = Number(response.headers.get('content-length') ?? '0')
    if (declared > MAX_IMAGE_BYTES) {
      throw new AppError('invalid_response', 'La imagen es demasiado grande para mostrarla.')
    }
    const bytes = await readCapped(response)
    return { contentType: contentType.split(';')[0]!.trim().toLowerCase(), bytes }
  }
}

async function readCapped(response: Response): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.body) return new Uint8Array(0)
  const reader = response.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_IMAGE_BYTES) {
      await reader.cancel()
      throw new AppError('invalid_response', 'La imagen es demasiado grande para mostrarla.')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}
