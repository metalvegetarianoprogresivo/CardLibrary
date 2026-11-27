import type { IpcEventLike, IpcRegistrar } from './handle'

type Listener = (event: IpcEventLike, payload: unknown) => unknown

export function createFakeRegistrar() {
  const listeners = new Map<string, Listener>()
  const registrar: IpcRegistrar = {
    handle: (channel, listener) => {
      listeners.set(channel, listener)
    }
  }
  const invoke = async (channel: string, payload?: unknown, event: IpcEventLike = {}) => {
    const listener = listeners.get(channel)
    if (!listener) throw new Error(`No handler registered for ${channel}`)
    return listener(event, payload)
  }
  return { registrar, invoke, listeners }
}
