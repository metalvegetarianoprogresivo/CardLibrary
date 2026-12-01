import { describe, expect, it } from 'vitest'
import { AppError } from '../../../shared/result'
import { createImagePreviewer } from './image'
import type { FetchLike } from './http'

const SCRYFALL_IMAGE = 'https://cards.scryfall.io/normal/front/bolt.jpg'
const TCGDEX_IMAGE = 'https://assets.tcgdex.net/en/base/base1/58/high.webp'
const MAX_BYTES = 2 * 1024 * 1024

function image(bytes: Uint8Array, headers: Record<string, string> = {}): Response {
  return new Response(bytes, { status: 200, headers: { 'content-type': 'image/jpeg', ...headers } })
}

function previewer(
  fetch: FetchLike,
  devOrigin: string | null = null,
  log?: (line: string) => void
) {
  return createImagePreviewer({ fetch, devOrigin, log })
}

const signal = () => new AbortController().signal

async function failureOf(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise
  } catch (error) {
    if (error instanceof AppError) return error
    throw error
  }
  throw new Error('expected a rejection')
}

describe('image preview allowlist', () => {
  it('loads an official Scryfall image and keeps its type without parameters', async () => {
    const calls: string[] = []
    const preview = previewer(async (url) => {
      calls.push(url)
      return image(new Uint8Array([1, 2, 3]), { 'content-type': 'image/jpeg; charset=binary' })
    })
    const result = await preview.fetchPreview(SCRYFALL_IMAGE, signal())
    expect(calls).toEqual([SCRYFALL_IMAGE])
    expect(result.contentType).toBe('image/jpeg')
    expect(Array.from(result.bytes)).toEqual([1, 2, 3])
  })

  it('loads a TCGdex image', async () => {
    const preview = previewer(async () => image(new Uint8Array([9])))
    await expect(preview.fetchPreview(TCGDEX_IMAGE, signal())).resolves.toMatchObject({
      contentType: 'image/jpeg'
    })
  })

  it('refuses any other host without making a request', async () => {
    let requested = false
    const preview = previewer(async () => {
      requested = true
      return image(new Uint8Array([1]))
    })
    const error = await failureOf(preview.fetchPreview('https://evil.example.com/a.jpg', signal()))
    expect(error.code).toBe('validation')
    expect(requested).toBe(false)
  })

  it('refuses plain http for an allowed host', async () => {
    const error = await failureOf(
      previewer(async () => image(new Uint8Array([1]))).fetchPreview(
        'http://cards.scryfall.io/a.jpg',
        signal()
      )
    )
    expect(error.code).toBe('validation')
  })

  it('refuses a host that only ends with an allowed name', async () => {
    const error = await failureOf(
      previewer(async () => image(new Uint8Array([1]))).fetchPreview(
        'https://cards.scryfall.io.evil.test/a.jpg',
        signal()
      )
    )
    expect(error.code).toBe('validation')
  })

  it('refuses a value that is not a URL', async () => {
    const error = await failureOf(
      previewer(async () => image(new Uint8Array([1]))).fetchPreview('not a url', signal())
    )
    expect(error.code).toBe('validation')
  })

  it('allows only the development origin when one is set', async () => {
    const calls: string[] = []
    const preview = previewer(async (url) => {
      calls.push(url)
      return image(new Uint8Array([1]))
    }, 'http://127.0.0.1:4010')
    await preview.fetchPreview('http://127.0.0.1:4010/images/bolt.jpg', signal())
    expect(calls).toEqual(['http://127.0.0.1:4010/images/bolt.jpg'])
    await expect(
      preview.fetchPreview('http://127.0.0.1:4011/images/bolt.jpg', signal())
    ).rejects.toBeInstanceOf(AppError)
  })

  it('asks fetch to refuse redirects so the host check cannot be bypassed', async () => {
    let redirect: RequestInit['redirect']
    await previewer(async (_url, init) => {
      redirect = init.redirect
      return image(new Uint8Array([1]))
    }).fetchPreview(SCRYFALL_IMAGE, signal())
    expect(redirect).toBe('error')
  })
})

describe('image preview responses', () => {
  it('rejects a non-image body as invalid_response', async () => {
    const error = await failureOf(
      previewer(
        async () => new Response('<html></html>', { headers: { 'content-type': 'text/html' } })
      ).fetchPreview(SCRYFALL_IMAGE, signal())
    )
    expect(error.code).toBe('invalid_response')
  })

  it('rejects an error status as unavailable', async () => {
    const error = await failureOf(
      previewer(async () => new Response('nope', { status: 404 })).fetchPreview(
        SCRYFALL_IMAGE,
        signal()
      )
    )
    expect(error.code).toBe('unavailable')
  })

  it('rejects an image declared larger than the cap before reading it', async () => {
    const error = await failureOf(
      previewer(async () =>
        image(new Uint8Array([1]), { 'content-length': String(MAX_BYTES + 1) })
      ).fetchPreview(SCRYFALL_IMAGE, signal())
    )
    expect(error.code).toBe('invalid_response')
  })

  it('stops reading a stream that grows past the cap', async () => {
    const chunk = new Uint8Array(MAX_BYTES / 2 + 1)
    let pulls = 0
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1
        if (pulls > 5) controller.close()
        else controller.enqueue(chunk.slice())
      }
    })
    const error = await failureOf(
      previewer(
        async () => new Response(body, { headers: { 'content-type': 'image/png' } })
      ).fetchPreview(SCRYFALL_IMAGE, signal())
    )
    expect(error.code).toBe('invalid_response')
    expect(pulls).toBeLessThan(5)
  })

  it('reports a network failure as unavailable and logs only a category', async () => {
    const lines: string[] = []
    const error = await failureOf(
      previewer(
        async () => {
          throw new TypeError('fetch failed for https://cards.scryfall.io/secret')
        },
        null,
        (line) => lines.push(line)
      ).fetchPreview(SCRYFALL_IMAGE, signal())
    )
    expect(error.code).toBe('unavailable')
    expect(lines).toEqual(['[catalog-image] category=unavailable'])
  })
})

describe('image preview memory cache', () => {
  it('serves a repeated URL from memory', async () => {
    let downloads = 0
    const preview = previewer(async () => {
      downloads += 1
      return image(new Uint8Array([1]))
    })
    await preview.fetchPreview(SCRYFALL_IMAGE, signal())
    await preview.fetchPreview(SCRYFALL_IMAGE, signal())
    expect(downloads).toBe(1)
  })

  it('forgets the least recently used image after 20 entries', async () => {
    let downloads = 0
    const preview = previewer(async () => {
      downloads += 1
      return image(new Uint8Array([1]))
    })
    const url = (index: number) => `https://cards.scryfall.io/normal/front/${index}.jpg`
    await preview.fetchPreview(url(0), signal())
    for (let index = 1; index <= 20; index += 1) await preview.fetchPreview(url(index), signal())
    expect(downloads).toBe(21)
    await preview.fetchPreview(url(0), signal())
    expect(downloads).toBe(22)
    await preview.fetchPreview(url(20), signal())
    expect(downloads).toBe(22)
  })
})
