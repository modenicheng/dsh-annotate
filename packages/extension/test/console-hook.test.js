/**
 * The MAIN-world console hook, booted into a fake page world.
 *
 * `console-hook.js` is the one script the manifest declares for
 * `"world": "MAIN"`: it listens for `error` / `unhandledrejection` where only
 * the page can see them, and wraps `history.pushState` / `replaceState` so a
 * router's navigation reaches the isolated world as a `{ __dshAnno: 'route' }`
 * message — a wrapper installed from over there would only ever be an
 * expando the page never calls. `history` here is modelled the way a browser
 * has it, methods on a prototype, so the test proves the wrapper lands where
 * the page's own calls go and stays transparent on the way through.
 */

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const extensionRoot = dirname(here)
const HOOK = 'src/content/console-hook.js'

/**
 * Boot the hook into a fake page window. Running the file a second time
 * models a second injection into the same document.
 */
async function bootHook() {
  /** Every `window.postMessage` call, with the href at the time. */
  const posted = []
  /** Every native history call, in order. */
  const nativeCalls = []
  const listeners = new Map()
  const location = { href: 'https://page.test/app/one' }
  const HistoryPrototype = {
    pushState(state, title, url) {
      nativeCalls.push({ name: 'pushState', receiver: this, args: [state, title, url] })
      if (url !== undefined && url !== null) location.href = new URL(String(url), location.href).href
      return 'native-push'
    },
    replaceState(state, title, url) {
      nativeCalls.push({ name: 'replaceState', receiver: this, args: [state, title, url] })
      if (url !== undefined && url !== null) location.href = new URL(String(url), location.href).href
      return 'native-replace'
    },
  }
  const history = Object.create(HistoryPrototype)
  const window = {
    history,
    location,
    postMessage: (data, targetOrigin) => {
      posted.push({ data, targetOrigin, href: location.href })
    },
    addEventListener(type, listener, capture) {
      const list = listeners.get(type) || []
      list.push({ listener, capture })
      listeners.set(type, list)
    },
  }
  const sandbox = { window }
  const context = vm.createContext(sandbox)
  const code = await readFile(join(extensionRoot, HOOK), 'utf8')
  vm.runInContext(code, context, { filename: HOOK })

  /** A second injection into the same document (same `window`). */
  const injectAgain = () => vm.runInContext(code, context, { filename: HOOK })

  /** Fire one window listener the way the page would. */
  const fire = (type, event) => {
    for (const entry of listeners.get(type) || []) entry.listener(event)
  }

  return { window, history, location, posted, nativeCalls, listeners, injectAgain, fire }
}

/** Round-trip a vm-realm value so strict deep-equality against host objects works. */
function plain(value) {
  return JSON.parse(JSON.stringify(value))
}

test('the hook wraps pushState and replaceState in the page world', async () => {
  const hook = await bootHook()
  assert.equal(typeof hook.history.pushState, 'function')
  assert.equal(Object.hasOwn(hook.history, 'pushState'), true, 'the wrapper shadows the prototype')
  assert.equal(Object.hasOwn(hook.history, 'replaceState'), true)

  const pushed = hook.history.pushState({ step: 1 }, '', '/app/two')
  assert.equal(pushed, 'native-push', 'the native return value comes through')
  assert.equal(hook.nativeCalls[0].name, 'pushState')
  assert.equal(hook.nativeCalls[0].receiver, hook.history, 'same receiver')
  assert.deepEqual(hook.nativeCalls[0].args, [{ step: 1 }, '', '/app/two'], 'same arguments')
  assert.equal(hook.posted.length, 1)
  assert.deepEqual(plain(hook.posted[0].data), { __dshAnno: 'route' })
  assert.equal(hook.posted[0].targetOrigin, '*')
  assert.equal(hook.posted[0].href, 'https://page.test/app/two', 'posted after the native call moved the URL')

  const replaced = hook.history.replaceState({ step: 2 }, 't', '/app/two?x=1')
  assert.equal(replaced, 'native-replace')
  assert.equal(hook.nativeCalls[1].name, 'replaceState')
  assert.equal(hook.posted.length, 2)
  assert.deepEqual(plain(hook.posted[1].data), { __dshAnno: 'route' })
})

test('a second injection leaves the first wrapper in place', async () => {
  const hook = await bootHook()
  const wrapped = hook.history.pushState
  hook.injectAgain()
  assert.equal(hook.history.pushState, wrapped, 'not wrapped twice')
  assert.equal((hook.listeners.get('error') || []).length, 1)
  assert.equal((hook.listeners.get('unhandledrejection') || []).length, 1)
})

test('page errors still reach the console item channel', async () => {
  const hook = await bootHook()
  hook.fire('error', { message: 'boom', filename: 'https://page.test/a.js', lineno: 3, target: hook.window })
  assert.equal(hook.posted.length, 1)
  assert.deepEqual(plain(hook.posted[0].data), {
    __dshAnno: 'console',
    item: { kind: 'error', message: 'boom', source: 'https://page.test/a.js', line: 3 },
  })
  // A failed <img> is an error event too, but not a page error worth keeping.
  hook.fire('error', { message: 'x', target: { nodeType: 1 }, filename: '', lineno: 0 })
  assert.equal(hook.posted.length, 1, 'element errors are skipped')
})
