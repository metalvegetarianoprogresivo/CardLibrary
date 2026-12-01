import type { Clock, FetchLike } from './http'

/** Time that only moves when a test advances it or the queue sleeps, so spacing is exact. */
export interface VirtualClock extends Clock {
  advance(ms: number): void
  readonly sleeps: number[]
}

export function createVirtualClock(start = 1_000_000): VirtualClock {
  let current = start
  const sleeps: number[] = []
  return {
    now: () => current,
    sleep: async (ms, signal) => {
      if (signal.aborted) throw signal.reason
      sleeps.push(ms)
      current += ms
    },
    advance(ms) {
      current += ms
    },
    sleeps
  }
}

export interface FakeRequest {
  url: URL
  init: RequestInit
}

export interface FakeFetch {
  fetch: FetchLike
  requests: FakeRequest[]
}

/** Answers each request from `respond`; the handler may return a promise or never settle. */
export function fakeFetch(
  respond: (request: FakeRequest) => Response | Promise<Response>
): FakeFetch {
  const requests: FakeRequest[] = []
  return {
    requests,
    fetch: async (url, init) => {
      const request = { url: new URL(url), init }
      requests.push(request)
      return respond(request)
    }
  }
}

export function json(
  status: number,
  body: unknown,
  headers: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers }
  })
}

/** A request that stays open until the caller aborts it, as a stalled server would. */
export function hanging(request: FakeRequest): Promise<Response> {
  return new Promise<Response>((_resolve, reject) => {
    request.init.signal?.addEventListener('abort', () => reject(new Error('aborted')), {
      once: true
    })
  })
}
