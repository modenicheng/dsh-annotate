/**
 * The connection layer's cached-discovery contract, without a browser.
 *
 * `src/background/connection.js` is a classic script resolved against the
 * shared background namespace, so it is evaluated in a `node:vm` context with
 * the real protocol/endpoints/discovery scripts and fake storage, log, and
 * fetch seams. These tests pin the parts the socket relies on: when the
 * 10-minute scheme cache may be reused (TTL, address and scheme match) and
 * what a cache hit must carry back (the instanceId the host answered with).
 */

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const extensionRoot = dirname(here)

const INSTANCE = '9f1c0b7a5e2d4c31'
const ADDRESS = { host: '127.0.0.1', port: 3080, secure: null }

const HEALTH_BODY = {
  ok: true,
  secure: false,
  wsUrl: 'ws://127.0.0.1:3080/ext/anno',
  instanceId: INSTANCE,
}

/**
 * Boot the connection layer.
 *
 * @param {{ store?: Record<string, any>, health?: any[], fetch?: (url: string) => Promise<any> }} [options]
 *   a fake storage area prefilled by the caller, a queue of health bodies the
 *   fake `fetch` answers with (each popped once, in order), or a `fetch` the
 *   test supplies outright (for answers that are not health bodies).
 */
async function loadConnection(options = {}) {
  const store = { ...(options.store || {}) }
  const healthQueue = [...(options.health || [])]
  const fetched = []
  const removed = []
  const sandbox = {
    console: { debug() {}, info() {}, warn() {}, error() {} },
    URL,
    TextEncoder,
    TextDecoder,
    AbortController,
    setTimeout,
    clearTimeout,
    fetch:
      options.fetch ??
      (async (url) => {
        fetched.push(String(url))
        const body = healthQueue.shift()
        if (body instanceof Error) throw body
        return { ok: body !== undefined, status: 200, json: async () => body }
      }),
  }
  sandbox.globalThis = sandbox
  const context = vm.createContext(sandbox)
  for (const path of ['src/shared/protocol.global.js', 'src/background/endpoints.js', 'src/background/discovery.js']) {
    vm.runInContext(await readFile(join(extensionRoot, path), 'utf8'), context, { filename: path })
  }
  const ns = sandbox.__DSH_ANNO_BG__
  ns.storageGet = async (key, fallback) => (Object.hasOwn(store, key) ? store[key] : fallback)
  ns.storageSet = async (key, value) => {
    store[key] = value
  }
  ns.storageRemove = async (key) => {
    removed.push(key)
    delete store[key]
  }
  ns.log = { debug() {}, info() {}, warn() {} }
  ns.describeError = (error) => String(error?.message ?? error)
  ns.isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
  ns.msg = { STORAGE_KEYS: { endpoint: 'anno.endpoint', address: 'anno.address' } }
  ns.setNetState = () => {}
  ns.prefs = {}
  // `scan()` reads the preference before its round and labels the result with
  // the mode core.js derives from it; neither is what these tests look at.
  ns.readPrefs = async () => {}
  ns.discoveryModeOf = () => 'manual'
  ns.publishStatus = () => Promise.resolve()
  vm.runInContext(await readFile(join(extensionRoot, 'src/background/connection.js'), 'utf8'), context, {
    filename: 'src/background/connection.js',
  })
  return { connection: ns.connection, store, removed, fetched }
}

/** A scheme-cache record exactly as `rememberDiscovery` would store it. */
function cachedRecord(overrides = {}) {
  return {
    host: ADDRESS.host,
    port: ADDRESS.port,
    configuredSecure: null,
    secure: false,
    wsUrl: 'ws://127.0.0.1:3080/ext/anno',
    healthUrl: 'http://127.0.0.1:3080/ext/anno/health',
    instanceId: INSTANCE,
    at: Date.now(),
    ...overrides,
  }
}

test('a fresh cache hit is reused and carries the stored instanceId', async () => {
  const { connection, fetched } = await loadConnection({ store: { 'anno.endpoint': cachedRecord() } })
  const found = await connection.resolve(ADDRESS, { mode: 'manual' })
  assert.equal(found.source, 'health')
  assert.equal(found.wsUrl, 'ws://127.0.0.1:3080/ext/anno')
  assert.equal(found.instanceId, INSTANCE, 'the cache hit reports which instance answered')
  assert.equal(fetched.length, 0, 'a valid cache entry means no probe at all')
})

test('a cache entry past the ten-minute TTL is probed again', async () => {
  const stale = cachedRecord({ at: Date.now() - 10 * 60_000 - 1_000 })
  const { connection, fetched } = await loadConnection({
    store: { 'anno.endpoint': stale },
    health: [HEALTH_BODY],
  })
  const found = await connection.resolve(ADDRESS, { mode: 'manual' })
  assert.equal(fetched.length, 1, 'the stale entry forces a fresh probe')
  assert.equal(found.instanceId, INSTANCE, 'the probe answer carries the instanceId too')
})

test('a cache entry for another address or scheme is ignored', async () => {
  for (const label of ['another host', 'another port', 'another configured scheme']) {
    const record = cachedRecord(
      label === 'another host'
        ? { host: 'localhost' }
        : label === 'another port'
          ? { port: 8123 }
          : { configuredSecure: true },
    )
    const { connection, fetched } = await loadConnection({
      store: { 'anno.endpoint': record },
      health: [HEALTH_BODY],
    })
    const found = await connection.resolve(ADDRESS, { mode: 'manual' })
    assert.equal(fetched.length > 0, true, `${label}: the mismatched entry is not reused`)
    assert.equal(found.wsUrl, 'ws://127.0.0.1:3080/ext/anno')
  }
})

test('a successful probe remembers the instanceId for the next cache hit', async () => {
  const { connection, store } = await loadConnection({ health: [HEALTH_BODY] })
  await connection.resolve(ADDRESS, { mode: 'manual' })
  const record = store['anno.endpoint']
  assert.equal(record.instanceId, INSTANCE, 'the scheme cache stores who answered')
})

test('invalidate clears the storage key through the ns shim', async () => {
  const { connection, store, removed, fetched } = await loadConnection({
    store: { 'anno.endpoint': cachedRecord() },
    health: [HEALTH_BODY],
  })
  await connection.invalidate()
  assert.equal('anno.endpoint' in store, false)
  assert.deepEqual(removed, ['anno.endpoint'], 'the removal went through ns.storageRemove')
  await connection.resolve(ADDRESS, { mode: 'manual' })
  assert.equal(fetched.length, 1, 'the next attempt probes again')
})

test('a host whose floor is above this build is refused with both numbers (D15)', async () => {
  const { connection, fetched } = await loadConnection({
    health: [{ ...HEALTH_BODY, version: 2, minProtocol: 2 }],
  })
  const found = await connection.resolve(ADDRESS, { mode: 'manual' })
  assert.equal(fetched.length, 2, 'both scheme candidates were probed and refused')
  assert.equal(found.wsUrl, 'ws://127.0.0.1:3080/ext/anno', 'the configured address stays the fallback')
  assert.match(found.error, /needs protocol 2 or newer/)
  assert.match(found.error, /speaks 2\.\.2/)
  assert.match(found.error, /this extension speaks 1/)
  assert.match(found.error, /Update the dsh-marker extension/)
})

test('a host that cannot receive this build is refused with the plugin direction', async () => {
  const { connection } = await loadConnection({
    health: [{ ...HEALTH_BODY, version: 0 }],
  })
  const found = await connection.resolve(ADDRESS, { mode: 'manual' })
  assert.match(found.error, /speaks protocol 0/)
  assert.match(found.error, /cannot receive this extension's protocol 1/)
  assert.match(found.error, /Update the dsh-marker plugin/)
})

test('a newer host whose floor reaches back to this build connects normally', async () => {
  const { connection, fetched } = await loadConnection({
    health: [{ ...HEALTH_BODY, version: 2, minProtocol: 1 }],
  })
  const found = await connection.resolve(ADDRESS, { mode: 'manual' })
  assert.equal(fetched.length, 1, 'one probe answered and was accepted')
  assert.equal(found.error, '')
  assert.equal(found.instanceId, INSTANCE)
})

/** A non-2xx answer with the given body, the way `fetch` hands it back. */
function refusal(status, text) {
  return {
    ok: false,
    status,
    text: async () => text,
    json: async () => JSON.parse(text),
  }
}

test('a locator port answered by another server is reported by status, not as a JSON error', async () => {
  // 30810-30812 are often taken by another local server, which answers an
  // HTML 404. `readJson` parsed the body before looking at the status, so
  // the popup's failure line read "Unexpected token '<' ... is not valid
  // JSON" and the useful fact - the port is in use - was gone.
  const page = '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Other</title></head></html>'
  const calls = []
  const { connection } = await loadConnection({
    fetch: async (url) => {
      calls.push(url)
      return refusal(404, page)
    },
  })

  const round = await connection.scan()

  assert.equal(calls.length, 3, 'every locator port was probed')
  assert.equal(round.hosts.length, 0)
  assert.equal(round.failures.length, 3)
  for (const failure of round.failures) {
    assert.match(failure.error, /^HTTP 404/, 'the status leads the sentence')
    assert.doesNotMatch(failure.error, /valid JSON|Unexpected token/)
    // The first 80 characters say what answered, and nothing more.
    assert.ok(failure.error.length <= 'HTTP 404 ()'.length + 80, failure.error)
    assert.match(failure.error, /<!DOCTYPE html>/)
  }
})

test('a refusal with a JSON body still names the error the host gave', async () => {
  const { connection } = await loadConnection({ fetch: async () => refusal(503, '{"error":"the store is starting"}') })
  const round = await connection.scan()
  assert.equal(round.failures.length, 3)
  assert.equal(round.failures[0].error, 'HTTP 503 (the store is starting)')
})

test('a refusal whose body cannot be read is still reported by status', async () => {
  const { connection } = await loadConnection({
    fetch: async () => ({
      ok: false,
      status: 500,
      text: async () => {
        throw new Error('the body stream closed')
      },
    }),
  })
  const round = await connection.scan()
  assert.equal(round.failures[0].error, 'HTTP 500')
})
