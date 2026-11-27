// Development helper: evaluates JavaScript in the running Electron window through the Chrome
// DevTools Protocol, so the app can be driven without a browser-automation dependency.
//
//   npm run dev -- -- --remote-debugging-port=9333 --use-fake-device-for-media-stream
//   node scripts/cdp-eval.mjs "document.title"
//   node scripts/cdp-eval.mjs --shot /tmp/window.png
//
// A single expression is returned as is; several statements need an explicit `return`.
// Helpers available as `q` in the evaluated expression: q.click(text), q.type(label, value),
// q.select(label, value), q.text(), q.has(text), q.waitFor(fn, ms), q.sleep(ms).
const port = process.env.CDP_PORT ?? '9333'

const HELPERS = `
(() => {
  if (window.q) return
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length)
  const byText = (selector, text) =>
    [...document.querySelectorAll(selector)].find((el) => visible(el) && el.textContent.trim() === text)
  const control = (label) => {
    const l = [...document.querySelectorAll('label')].find((el) => el.textContent.trim().startsWith(label))
    return l ? document.getElementById(l.htmlFor) : document.querySelector('[aria-label="' + label + '"]')
  }
  const setNative = (el, value) => {
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  }
  window.q = {
    sleep,
    text: () => document.body.innerText,
    has: (text) => document.body.innerText.includes(text),
    click: async (text) => {
      const el = byText('button, a, label', text)
      if (!el) throw new Error('No visible control with text: ' + text)
      el.click()
      await sleep(50)
    },
    nav: async (text) => window.q.click(text),
    type: async (label, value) => {
      const el = control(label)
      if (!el) throw new Error('No control labelled: ' + label)
      setNative(el, value)
      await sleep(30)
    },
    select: async (label, value) => window.q.type(label, value),
    value: (label) => control(label)?.value,
    waitFor: async (fn, ms = 8000) => {
      const end = Date.now() + ms
      while (Date.now() < end) {
        try { const v = await fn(); if (v) return v } catch {}
        await sleep(100)
      }
      throw new Error('Timed out waiting for condition: ' + fn.toString().slice(0, 120))
    }
  }
})()
`

async function connect() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
  const page = targets.find((target) => target.type === 'page')
  if (!page) throw new Error('No page target found')
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let id = 0
  const pending = new Map()
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message)
      pending.delete(message.id)
    }
  })
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      id += 1
      pending.set(id, resolve)
      socket.send(JSON.stringify({ id, method, params }))
    })
  return { send, close: () => socket.close() }
}

const args = process.argv.slice(2)
const client = await connect()
try {
  if (args[0] === '--shot') {
    const { writeFileSync } = await import('node:fs')
    const response = await client.send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(args[1], Buffer.from(response.result.data, 'base64'))
    console.log(`saved ${args[1]}`)
  } else {
    await client.send('Runtime.evaluate', { expression: HELPERS })
    const response = await client.send('Runtime.evaluate', {
      expression: `(async () => { ${/return |;/.test(args[0]) ? '' : 'return '}${args[0]} })()`,
      awaitPromise: true,
      returnByValue: true
    })
    if (response.result.exceptionDetails) {
      console.error(response.result.exceptionDetails.exception?.description ?? 'evaluation failed')
      process.exitCode = 1
    } else {
      const value = response.result.result.value
      console.log(typeof value === 'string' ? value : JSON.stringify(value, null, 2))
    }
  }
} finally {
  client.close()
}
