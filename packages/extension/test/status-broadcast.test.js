/**
 * `core.js#publishStatus`: what a status change costs the rest of the browser.
 *
 * While the host is offline the socket walks a backoff ladder, and every
 * step used to publish a "new" status — the retry position had moved — which
 * meant a `tabs.query`, a `tabs.sendMessage` to every ordinary tab and a
 * `runtime.sendMessage` to the popup, three or so times per cycle, for a
 * change no page renders. This harness boots the real `core.js` against a
 * fake `browser` and counts those fan-outs.
 */

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const extensionRoot = dirname(here)

/** Boot `core.js` with every `browser` surface it touches counted. */
async function loadCore() {
  /** `storage.local`, as the fake browser holds it. */
  const store = {}
  const counts = { writes: 0, pages: 0, tabQueries: 0, tabMessages: [] }
  const sandbox = {
    console: { debug() {}, info() {}, warn() {}, error() {} },
    setTimeout,
    clearTimeout,
    browser: {
      runtime: {
        getManifest: () => ({ version: '0.0.0-test' }),
        sendMessage: () => {
          counts.pages += 1
          return Promise.resolve()
        },
      },
      storage: {
        local: {
          set: async (bag) => {
            counts.writes += 1
            Object.assign(store, bag)
          },
          get: async (key) => ({ [key]: store[key] }),
          remove: async () => {},
        },
      },
      tabs: {
        // One ordinary page and one the status must skip.
        query: async () => {
          counts.tabQueries += 1
          return [
            { id: 1, url: 'http://127.0.0.1:5500/app' },
            { id: 2, url: 'about:blank' },
          ]
        },
        sendMessage: (tabId) => {
          counts.tabMessages.push(tabId)
          return Promise.resolve()
        },
      },
    },
    __DSH_PROTOCOL__: { PROTOCOL_VERSION: 1, MIN_PROTOCOL_VERSION: 1 },
    __DSH_ANNO_BG__: {
      endpoints: {
        DEFAULT_ADDRESS: { host: '127.0.0.1', port: 3080 },
        DEFAULT_HOST: '127.0.0.1',
        DEFAULT_PORT: 3080,
        parseAddress: () => ({ ok: true, host: '127.0.0.1', port: 3080, secure: null, explicitScheme: false }),
      },
    },
  }
  sandbox.globalThis = sandbox
  const context = vm.createContext(sandbox)
  const code = await readFile(join(extensionRoot, 'src/background/core.js'), 'utf8')
  vm.runInContext(code, context, { filename: 'src/background/core.js' })
  assert.ok(sandbox.__DSH_ANNO_BG__.publishStatus, 'core.js installed the status publisher')
  return { ns: sandbox.__DSH_ANNO_BG__, store, counts }
}

test('a changed status is persisted and reaches the popup and every ordinary tab', async () => {
  const { ns, store, counts } = await loadCore()

  await ns.publishStatus('boot')
  assert.equal(counts.writes, 1, 'persisted once for the popup first paint')
  assert.equal(counts.pages, 1, 'the popup heard once')
  assert.deepEqual(counts.tabMessages, [1], 'every http tab heard, about: pages did not')

  await ns.publishStatus('alarm')
  assert.equal(counts.writes, 1, 'an unchanged status is not written again')
  assert.equal(counts.pages, 1, 'nor broadcast again')

  ns.setNetState({ connection: 'connecting', lastError: null })
  await ns.publishStatus('connecting')
  assert.equal(counts.writes, 2)
  assert.equal(counts.pages, 2)
  assert.deepEqual(counts.tabMessages, [1, 1])
  assert.equal(store['anno.status'].connection, 'connecting', 'storage holds the latest status')
})

test('retry bookkeeping alone is persisted but not broadcast', async () => {
  const { ns, store, counts } = await loadCore()
  ns.setNetState({ connection: 'connected', attempts: 0, nextRetryAt: 0 })
  await ns.publishStatus('connected')
  assert.equal(counts.tabQueries, 1)

  // The host goes away: a real change, broadcast once.
  ns.setNetState({ connection: 'offline', lastError: 'close 1006' })
  await ns.publishStatus('socket-closed')
  assert.equal(counts.tabQueries, 2)

  // What `scheduleRetry` does after the close: the ladder moved, nothing a
  // page renders did.
  ns.setNetState({ attempts: 1, nextRetryAt: Date.now() + 1_000 })
  await ns.publishStatus('backoff')
  assert.equal(store['anno.status'].attempts, 1, 'persisted: restoreBackoff reads it back')
  assert.equal(counts.tabQueries, 2, 'no tab listed or messaged')
  assert.equal(counts.pages, 2, 'the popup was not woken')

  // The retry fires and fails: connecting and the new close are real changes.
  ns.setNetState({ connection: 'connecting', nextRetryAt: 0 })
  await ns.publishStatus('connecting')
  ns.setNetState({ connection: 'offline', lastError: 'close 1006' })
  await ns.publishStatus('socket-closed')
  assert.equal(counts.tabQueries, 4, 'two fan-outs for the cycle so far')

  // The backoff step in between is the one this change saves.
  ns.setNetState({ attempts: 2, nextRetryAt: Date.now() + 2_000 })
  await ns.publishStatus('backoff')
  assert.equal(counts.tabQueries, 4)
  assert.equal(store['anno.status'].attempts, 2, 'and still persisted')
})
