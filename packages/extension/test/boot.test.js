/**
 * Boot the background half outside Firefox.
 *
 * The extension ships as classic scripts with no bundler and no browser test
 * runner, so a typo in one of the six background files would only surface when
 * a user loads the add-on. This harness evaluates them in a `node:vm` context
 * with a permissive `browser` stub, then drives the lifecycle listeners the
 * manifest relies on, which catches load-order mistakes, missing namespace
 * members, and throws during boot.
 */

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const extensionRoot = dirname(here)

/** The background files in manifest order (`manifest.json` `background.scripts`). */
const SCRIPTS = [
  'src/shared/protocol.global.js',
  'src/shared/inject.js',
  'src/background/endpoints.js',
  'src/background/discovery.js',
  'src/background/connection.js',
  'src/background/core.js',
  'src/background/socket.js',
  'src/background/outbox.js',
  'src/background/capture.js',
  'src/background/routing.js',
  'src/background/main.js',
]

/**
 * The engine shim. It is not in the Gecko list above (Gecko exposes `browser`
 * itself), but the Chromium service worker imports it before the same files,
 * and `platform.js` is what tells `main.js` which engine it is on.
 */
const PLATFORM_SCRIPT = 'src/shared/platform.js'

/**
 * An event object whose listeners the test can fire.
 * @param {string} name
 */
function event(name) {
  const listeners = []
  return {
    name,
    listeners,
    addListener: (listener) => listeners.push(listener),
    removeListener: (listener) => {
      const index = listeners.indexOf(listener)
      if (index >= 0) listeners.splice(index, 1)
    },
    hasListener: (listener) => listeners.includes(listener),
    async fire(...args) {
      // Firefox ignores a listener's returned promise unless the caller awaits;
      // the harness awaits so a rejected boot is visible.
      for (const listener of listeners) await listener(...args)
    },
  }
}

/** @param {any} value */
function resolved(value) {
  return () => Promise.resolve(value)
}

/**
 * The `browser` surface the background touches. Anything not modelled here is
 * a deliberate failure, not a silent no-op: an unknown API means this stub and
 * the code have diverged.
 * @param {{ extensionUrl?: string }} [options] `runtime.getURL`'s prefix, which
 *   is what `platform.js` uses to tell the engines apart
 */
function createBrowserStub({ extensionUrl = 'moz-extension://test/' } = {}) {
  const onMessage = event('runtime.onMessage')
  const onInstalled = event('runtime.onInstalled')
  const onStartup = event('runtime.onStartup')
  const onAlarm = event('alarms.onAlarm')
  const onCommand = event('commands.onCommand')
  const onTabRemoved = event('tabs.onRemoved')
  const onTabUpdated = event('tabs.onUpdated')
  const onTabActivated = event('tabs.onActivated')
  const storageChanged = event('storage.onChanged')

  /** @type {Map<string, any>} */
  const stored = new Map()
  const badge = { text: '', color: undefined }
  /** @type {{ name: string, periodInMinutes?: number }[]} */
  const alarms = []

  const browser = {
    runtime: {
      getManifest: () => ({ version: '0.1.0', manifest_version: 3 }),
      getURL: (path) => `${extensionUrl}${path}`,
      id: 'dsh-marker@modenc.top',
      onMessage,
      onInstalled,
      onStartup,
      sendMessage: resolved(undefined),
      lastError: undefined,
    },
    storage: {
      local: {
        get: async (keys) => {
          if (keys === undefined || keys === null) return Object.fromEntries(stored)
          const list = Array.isArray(keys) ? keys : typeof keys === 'string' ? [keys] : Object.keys(keys)
          const out = {}
          for (const key of list) if (stored.has(key)) out[key] = stored.get(key)
          return out
        },
        set: async (patch) => {
          for (const [key, value] of Object.entries(patch)) {
            stored.set(key, value)
            void storageChanged.fire({ [key]: { newValue: value } }, 'local')
          }
        },
        remove: async (key) => {
          for (const name of Array.isArray(key) ? key : [key]) stored.delete(name)
        },
      },
      onChanged: storageChanged,
    },
    alarms: {
      onAlarm,
      create: async (name, info) => {
        alarms.push({ name, ...info })
      },
      clear: resolved(true),
      get: async () => undefined,
      getAll: resolved([]),
    },
    commands: { onCommand },
    tabs: {
      onRemoved: onTabRemoved,
      onUpdated: onTabUpdated,
      onActivated: onTabActivated,
      query: resolved([{ id: 1, url: 'https://example.com/', active: true, windowId: 1 }]),
      sendMessage: resolved(undefined),
      captureVisibleTab: resolved('data:image/png;base64,AAAA'),
      update: resolved(undefined),
    },
    windows: { getLastFocused: resolved({ id: 1 }), update: resolved(undefined) },
    action: {
      setBadgeText: async (details) => {
        badge.text = details.text
      },
      setBadgeBackgroundColor: async (details) => {
        badge.color = details.backgroundColor
      },
      setTitle: resolved(undefined),
    },
  }

  return {
    browser,
    events: {
      onMessage,
      onInstalled,
      onStartup,
      onAlarm,
      onCommand,
      onTabRemoved,
      onTabUpdated,
      onTabActivated,
      storageChanged,
    },
    stored,
    badge,
    alarms,
  }
}

/** @param {string} path */
async function readScript(path) {
  return readFile(join(extensionRoot, path), 'utf8')
}

/** @param {() => boolean} predicate @param {number} [timeoutMs] */
async function waitUntil(predicate, timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('the background did not reach the expected state in time')
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

/**
 * Boot the background in a fresh `vm` context and wait for its first connection
 * attempt to settle.
 *
 * `main.js` starts booting as soon as it loads, so the stored token has to exist
 * before the scripts are evaluated; otherwise the first attempt stops at
 * `no-token` and no socket is ever constructed.
 * @param {{
 *   token?: string,
 *   prefs?: Record<string, any> | null,
 *   storage?: Record<string, any> | null,
 *   fetch?: (url: string) => Promise<any>,
 *   engine?: 'gecko' | 'chromium',
 * }} [options] `engine` picks the API shape: Gecko has `browser` and no shim
 *   script, Chromium below 148 has only `chrome` and loads `platform.js` first,
 *   exactly as its service worker does
 */
async function bootBackground(options = {}) {
  const {
    token = 'test-token',
    prefs = null,
    storage = null,
    engine = 'gecko',
    fetch = async () => {
      throw new Error('offline')
    },
  } = options
  const chromium = engine === 'chromium'
  const { browser, events, stored, badge, alarms } = createBrowserStub({
    extensionUrl: chromium ? 'chrome-extension://test/' : 'moz-extension://test/',
  })
  const scripts = chromium ? [PLATFORM_SCRIPT, ...SCRIPTS] : [...SCRIPTS]
  /** @type {string[]} */
  const errors = []
  /** @type {any[]} */
  const sockets = []

  class FakeWebSocket {
    static CONNECTING = 0
    static OPEN = 1

    /** @param {string} url */
    constructor(url) {
      this.url = url
      this.readyState = FakeWebSocket.CONNECTING
      this.sent = []
      sockets.push(this)
    }

    send(data) {
      this.sent.push(data)
    }

    close() {
      this.readyState = 3
    }
  }

  const timers = []
  const sandbox = {
    WebSocket: FakeWebSocket,
    fetch,
    AbortController,
    console: {
      debug() {},
      info() {},
      warn: (...args) => errors.push(args.join(' ')),
      error: (...args) => errors.push(args.join(' ')),
    },
    setTimeout: (fn, ms) => {
      timers.push({ fn, ms })
      return timers.length
    },
    clearTimeout() {},
    setInterval: (fn, ms) => {
      timers.push({ fn, ms, repeat: true })
      return timers.length
    },
    clearInterval() {},
    structuredClone: (value) => JSON.parse(JSON.stringify(value)),
    URL,
    TextEncoder,
    TextDecoder,
    crypto: globalThis.crypto,
    btoa: (text) => Buffer.from(text, 'binary').toString('base64'),
    atob: (text) => Buffer.from(text, 'base64').toString('binary'),
    navigator: { userAgent: 'node', language: 'en-US' },
    document: undefined,
  }
  // Chrome exposes no `browser` namespace before version 148; `platform.js` is
  // what creates it, so the Chromium context must not provide one.
  if (chromium) sandbox.chrome = browser
  else sandbox.browser = browser
  sandbox.globalThis = sandbox
  const context = vm.createContext(sandbox)
  if (token !== '') stored.set('anno.token', token)
  if (prefs !== null) stored.set('anno.prefs', prefs)
  if (storage !== null) for (const [key, value] of Object.entries(storage)) stored.set(key, value)

  for (const path of scripts) {
    const code = await readScript(path)
    try {
      vm.runInContext(code, context, { filename: path })
    } catch (error) {
      throw new Error(`${path} threw while loading: ${error.message}`)
    }
  }

  const ns = sandbox.__DSH_ANNO_BG__
  assert.ok(ns !== undefined, 'background namespace was published')
  // The page load kicks off `boot()`; wait for its `connect()` to reach either
  // a constructed socket or a terminal early return.
  await waitUntil(
    () =>
      sockets.length > 0 ||
      ns.netState.connection === 'no-token' ||
      ns.netState.connection === 'offline' ||
      ns.netState.connection === 'error',
  )
  return { sandbox, ns, errors, sockets, events, stored, badge, timers, alarms }
}

/** A health body shaped like the host's, for the probe stubs below. */
function healthBody({ secure = false, wsUrl = 'ws://127.0.0.1:3080/ext/anno' } = {}) {
  return { ok: true, version: 1, secure, wsUrl }
}

test('the background boots in manifest order without throwing', async () => {
  /** @type {string[]} */
  const fetchCalls = []
  const { ns, errors, sockets, events } = await bootBackground({
    fetch: async (url) => {
      fetchCalls.push(url)
      return { ok: true, status: 200, json: async () => healthBody() }
    },
  })

  for (const member of ['PROTOCOL', 'msg', 'log', 'status', 'routing', 'outbox', 'net', 'capture', 'endpoints']) {
    assert.ok(ns[member] !== undefined, `namespace is missing ${member}`)
  }
  assert.equal(ns.PROTOCOL.PROTOCOL_VERSION, 1)
  assert.equal(ns.msg.TO_BACKGROUND.submit, 'anno.submit')

  // The event page must have registered its lifecycle listeners synchronously.
  assert.ok(events.onStartup.listeners.length >= 1, 'onStartup listener registered')
  assert.ok(events.onMessage.listeners.length >= 1, 'onMessage listener registered')
  assert.ok(events.onAlarm.listeners.length >= 1, 'onAlarm listener registered')

  await events.onStartup.fire()
  assert.deepEqual(errors, [], `boot logged problems: ${errors.join(' | ')}`)

  // The default local path is plain HTTP: one probe to http (never https), and
  // the host's `secure: false` answer yields ws://. With the MV3 default CSP
  // this request would have been upgraded to https and the socket to wss; the
  // manifest's explicit CSP is what keeps that from happening.
  assert.deepEqual(fetchCalls, ['http://127.0.0.1:3080/ext/anno/health'])
  assert.equal(sockets.length, 1)
  assert.equal(sockets[0].url, 'ws://127.0.0.1:3080/ext/anno')
  assert.equal(ns.netState.wsUrlSource, 'health')
  assert.equal(ns.netState.secure, false)

  // Message handling must answer a known type and ignore an unknown one.
  const listener = events.onMessage.listeners[0]
  const unknown = await listener({ type: 'not.a.message' }, {})
  assert.equal(unknown, undefined)
  const status = await listener({ type: 'anno.status' }, {})
  assert.equal(typeof status, 'object')
  assert.equal(status.ok, true)
  assert.ok('connection' in status)
  assert.equal(status.protocolVersion, 1)
})

test('the background connects with wss when the host advertises it', async () => {
  const { ns, sockets } = await bootBackground({
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => healthBody({ secure: true, wsUrl: 'wss://127.0.0.1:3080/ext/anno' }),
    }),
  })
  assert.equal(sockets[0].url, 'wss://127.0.0.1:3080/ext/anno')
  assert.equal(ns.netState.secure, true)
  assert.equal(ns.netState.wsUrlSource, 'health')
})

test('a failing health probe falls back to the configured address', async () => {
  const { ns, sockets, errors } = await bootBackground({
    fetch: async () => {
      throw new Error('connection refused')
    },
  })
  assert.equal(sockets[0].url, 'ws://127.0.0.1:3080/ext/anno')
  assert.equal(ns.netState.wsUrlSource, 'configured')
  assert.match(ns.netState.discoveryError, /connection refused/)
  assert.deepEqual(errors, [], `a failed probe must not log as a warning: ${errors.join(' | ')}`)
})

test('a submitted draft keeps the click-time snapshot in the queued record', async () => {
  // The content script freezes the frame the user clicked in; the background is
  // the one that rebuilds the record, so this is the seam where a field can be
  // lost without anyone noticing until a card shows the wrong moment.
  const { ns, events } = await bootBackground({
    fetch: async () => ({ ok: true, status: 200, json: async () => healthBody() }),
  })
  const snapshot = {
    at: '2026-11-19T11:51:07.943Z',
    rect: { x: 556, y: 553, w: 920, h: 337 },
    viewport: { width: 2032, height: 1216, dpr: 1.25, scrollX: 0, scrollY: 0 },
  }
  const answer = await events.onMessage.listeners[0](
    {
      type: 'anno.submit',
      record: {
        url: 'http://127.0.0.1:3099/',
        title: 'Greeting',
        anchor: {
          kind: 'selection',
          quote: { exact: 'chip delivery', prefix: '', suffix: '' },
          rect: { x: 1, y: 2, w: 3, h: 4 },
        },
        comment: '看看这条',
        snapshot,
      },
      cropRect: snapshot.rect,
      viewport: { width: 2032, height: 1216, devicePixelRatio: 1.25 },
    },
    { tab: { id: 1, windowId: 1, url: 'http://127.0.0.1:3099/' } },
  )

  assert.equal(answer.ok, true)
  assert.equal(ns.PROTOCOL.validateRecord(answer.record).length, 0)
  // Cross-realm objects: compare the projection, not the prototypes.
  assert.deepEqual(JSON.parse(JSON.stringify(answer.record.snapshot)), snapshot)
})

test('the page names the chip, even when no target Session was picked', async () => {
  // The Host routes an untargeted annotation to the Session on screen, so the
  // label has to survive even though `routing.sessionId` is absent: the Host
  // cannot reproduce the page's own wording for "批注 · …".
  const { ns, events } = await bootBackground({
    fetch: async () => ({ ok: true, status: 200, json: async () => healthBody() }),
  })
  const answer = await events.onMessage.listeners[0](
    {
      type: 'anno.submit',
      record: {
        url: 'http://127.0.0.1:3099/',
        title: 'Greeting',
        anchor: { kind: 'region', pageRect: { x: 1, y: 2, w: 30, h: 40 }, viewportRect: { x: 1, y: 2, w: 30, h: 40 } },
        comment: '',
        routing: { source: 'user', label: '批注 · 30×40' },
      },
      cropRect: { x: 1, y: 2, w: 30, h: 40 },
      viewport: { width: 800, height: 600, devicePixelRatio: 1 },
    },
    { tab: { id: 1, windowId: 1, url: 'http://127.0.0.1:3099/' } },
  )

  assert.equal(answer.ok, true)
  assert.equal(answer.record.routing.label, '批注 · 30×40')
  assert.equal(answer.record.routing.sessionId, undefined)
  assert.equal(ns.PROTOCOL.validateRecord(answer.record).length, 0)
})

test('a submission whose tab already shows another document is queued without a crop to retry', async () => {
  // The content script read `location.href` a moment before the background
  // read the tab; a navigation in between is the narrow form of the race the
  // outbox sees on every late crop. The rectangle was measured in the old
  // document and the host keeps only the first image, so the comment ships
  // at once with the reason on the record: no deferred entry, no retry ladder.
  const { ns, events, sandbox } = await bootBackground({
    fetch: async () => ({ ok: true, status: 200, json: async () => healthBody() }),
  })
  sandbox.browser.tabs.get = async (tabId) => ({
    id: tabId,
    windowId: 1,
    active: true,
    url: 'https://example.com/after-redirect',
  })

  const answer = await events.onMessage.listeners[0](
    {
      type: 'anno.submit',
      record: {
        url: 'https://example.com/article',
        title: 'Article',
        anchor: { kind: 'region', pageRect: { x: 1, y: 2, w: 30, h: 40 }, viewportRect: { x: 1, y: 2, w: 30, h: 40 } },
        comment: 'here',
      },
      cropRect: { x: 1, y: 2, w: 30, h: 40 },
      viewport: { width: 800, height: 600, devicePixelRatio: 1 },
    },
    { tab: { id: 1, windowId: 1, url: 'https://example.com/article' } },
  )

  assert.equal(answer.ok, true)
  assert.equal(answer.capture.status, 'unavailable')
  assert.match(answer.capture.error, /after-redirect/)
  assert.equal(answer.record.pageContext.capture.status, 'unavailable')
  assert.equal(ns.PROTOCOL.validateRecord(answer.record).length, 0)
  const [queued] = ns.outbox.entries()
  assert.equal(queued.captureRequest, null, 'nothing is left to retry')
  assert.equal(queued.captureAttempts, ns.outbox.MAX_CAPTURE_ATTEMPTS)
})

test('a submission the browser refuses for lack of permission is queued without a crop to retry', async () => {
  // Chromium with a shortcut the popup recorded, or site access withheld:
  // every `captureVisibleTab` is refused, and the refusal is not something
  // a timer can fix. The comment must go out at once, not after 21.5 s of
  // retries that each flash the page's layer.
  const { ns, events, sandbox } = await bootBackground({
    fetch: async () => ({ ok: true, status: 200, json: async () => healthBody() }),
  })
  sandbox.browser.tabs.get = async (tabId) => ({
    id: tabId,
    windowId: 1,
    active: true,
    url: 'https://example.com/article',
  })
  sandbox.browser.tabs.captureVisibleTab = async () => {
    throw new Error("Either the '<all_urls>' or 'activeTab' permission is required.")
  }

  const answer = await events.onMessage.listeners[0](
    {
      type: 'anno.submit',
      record: {
        url: 'https://example.com/article',
        title: 'Article',
        anchor: { kind: 'region', pageRect: { x: 1, y: 2, w: 30, h: 40 }, viewportRect: { x: 1, y: 2, w: 30, h: 40 } },
        comment: 'here',
      },
      cropRect: { x: 1, y: 2, w: 30, h: 40 },
      viewport: { width: 800, height: 600, devicePixelRatio: 1 },
    },
    { tab: { id: 1, windowId: 1, url: 'https://example.com/article' } },
  )

  assert.equal(answer.ok, true)
  assert.equal(answer.capture.status, 'unavailable')
  assert.match(answer.capture.error, /permission is required/)
  assert.equal(answer.record.pageContext.capture.status, 'unavailable')
  assert.equal(ns.outbox.entries()[0].captureRequest, null, 'nothing is left to retry')
})

/**
 * A fetch stub that answers like a locator round plus a bridge health route.
 * Anything else is a failure, so a request the chain should not make shows up.
 * @param {object} [input]
 * @param {{ port: number, body: any }[]} [input.locators] bodies by locator port
 * @param {Record<number, any>} [input.health] health bodies by bridge port
 */
function discoveryStub({ locators = [], health = {} } = {}) {
  /** @type {string[]} */
  const calls = []
  const fetch = async (url) => {
    calls.push(url)
    const parsed = new URL(url)
    if (parsed.pathname === '/ext/anno/locate') {
      const entry = locators.find((candidate) => candidate.port === Number(parsed.port))
      if (entry === undefined) throw new Error('connection refused')
      return { ok: true, status: 200, json: async () => entry.body }
    }
    if (parsed.pathname === '/ext/anno/health') {
      const body = health[Number(parsed.port)]
      if (body === undefined) throw new Error('connection refused')
      return { ok: true, status: 200, json: async () => body }
    }
    throw new Error(`unexpected request ${url}`)
  }
  return { fetch, calls }
}

/** A `/ext/anno/locate` body for one running host. */
function locateBody({ origin, instanceId, profile = 'desktop', focusAt = null }) {
  const parsed = new URL(origin)
  return {
    // Mirrors PROTOCOL.DISCOVERY_APP; the discovery test asserts they agree.
    app: 'dsh-marker',
    version: 1,
    instanceId,
    origin,
    wsUrl: `${parsed.protocol === 'https:' ? 'wss' : 'ws'}://${parsed.host}/ext/anno`,
    startedAt: '2026-11-19T13:00:00.000Z',
    focusAt,
    profile,
  }
}

/** A `/ext/anno/health` body for the host at `origin`. */
function healthFor(origin, instanceId) {
  const parsed = new URL(origin)
  return {
    ok: true,
    version: 1,
    instanceId,
    secure: false,
    wsUrl: `${parsed.protocol === 'https:' ? 'wss' : 'ws'}://${parsed.host}/ext/anno`,
    wsPath: '/ext/anno',
    openCount: 0,
    clients: 0,
  }
}

test('automatic discovery connects to the host the locator announces', async () => {
  const origin = 'http://127.0.0.1:51234'
  const id = 'aaaaaaaaaaaaaaaa'
  const stub = discoveryStub({
    locators: [{ port: 30810, body: locateBody({ origin, instanceId: id }) }],
    health: { 51234: healthFor(origin, id) },
  })
  const { ns, sockets, stored } = await bootBackground({ prefs: { connection: 'auto' }, fetch: stub.fetch })

  assert.equal(ns.PROTOCOL.DISCOVERY_APP, 'dsh-marker', 'the fixture above must match the published app name')
  assert.equal(sockets.length, 1)
  assert.equal(sockets[0].url, 'ws://127.0.0.1:51234/ext/anno')
  assert.equal(ns.netState.discoveryMode, 'auto')
  assert.equal(ns.netState.discoverySource, 'locator')
  assert.equal(ns.netState.instanceId, id)
  assert.equal(ns.netState.discovered.length, 1)
  // The host is remembered, so the next event-page start takes the fast path.
  const remembered = stored.get('anno.address')
  assert.equal(remembered?.origin, origin)
  assert.equal(remembered?.instanceId, id)
})

test('a remembered host costs one probe and no locator round', async () => {
  const origin = 'http://127.0.0.1:51234'
  const id = 'bbbbbbbbbbbbbbbb'
  const stub = discoveryStub({ health: { 51234: healthFor(origin, id) } })
  const { ns, sockets } = await bootBackground({
    prefs: { connection: 'auto' },
    storage: {
      'anno.address': { origin, instanceId: id, profile: 'desktop', startedAt: null, focusAt: null, at: Date.now() },
    },
    fetch: stub.fetch,
  })

  assert.equal(sockets[0].url, 'ws://127.0.0.1:51234/ext/anno')
  assert.equal(ns.netState.discoverySource, 'cached')
  assert.deepEqual(stub.calls, [`${origin}/ext/anno/health`])
})

test('automatic discovery reports what it tried when nothing answers', async () => {
  const stub = discoveryStub({})
  const { ns, sockets } = await bootBackground({ prefs: { connection: 'auto' }, fetch: stub.fetch })

  assert.equal(sockets.length, 0)
  assert.equal(ns.netState.connection, 'offline')
  assert.match(ns.netState.lastError, /no host answered/)
  assert.match(ns.netState.lastError, /30810/)
  assert.match(ns.netState.lastError, /ext-bridge-endpoint\.json/)
  assert.equal(ns.netState.discoveryFailures.length, 3)
})

test('a locator answer whose health id disagrees is dropped, not connected to', async () => {
  const origin = 'http://127.0.0.1:51234'
  const stub = discoveryStub({
    locators: [{ port: 30810, body: locateBody({ origin, instanceId: 'aaaaaaaaaaaaaaaa' }) }],
    health: { 51234: healthFor(origin, 'cccccccccccccccc') },
  })
  const { ns, sockets } = await bootBackground({ prefs: { connection: 'auto' }, fetch: stub.fetch })

  assert.equal(sockets.length, 0)
  assert.equal(ns.netState.instanceId, '')
  assert.equal(ns.netState.connection, 'offline')
})

test('manual mode keeps the pre-discovery path exactly', async () => {
  const stub = discoveryStub({
    locators: [{ port: 30810, body: locateBody({ origin: 'http://127.0.0.1:51234', instanceId: 'aaaaaaaaaaaaaaaa' }) }],
  })
  const { ns, sockets } = await bootBackground({
    prefs: { connection: 'manual' },
    storage: { 'anno.prefs': { host: '127.0.0.1', port: 3099, secure: null, connection: 'manual' } },
    fetch: stub.fetch,
  })
  assert.equal(sockets[0].url, 'ws://127.0.0.1:3099/ext/anno')
  assert.equal(ns.netState.discoveryMode, 'manual')
  assert.equal(ns.netState.discoverySource, 'manual')
  // Only the configured address is probed: no locator port is touched.
  assert.deepEqual(
    stub.calls.filter((url) => url.includes('/locate')),
    [],
  )
})

test('auto mode with a typed address keeps reporting auto and honors the address', async () => {
  const stub = discoveryStub({
    locators: [{ port: 30810, body: locateBody({ origin: 'http://127.0.0.1:51234', instanceId: 'aaaaaaaaaaaaaaaa' }) }],
    health: { 3099: healthFor('http://127.0.0.1:3099', 'eeeeeeeeeeeeeeee') },
  })
  const { ns, sockets } = await bootBackground({
    prefs: { connection: 'auto', host: '127.0.0.1', port: 3099, secure: null },
    fetch: stub.fetch,
  })

  assert.equal(sockets[0].url, 'ws://127.0.0.1:3099/ext/anno')
  // The mode mirrors the preference even though the address is explicit: a
  // reconnect after a drop must not repaint the status as a mode switch.
  assert.equal(ns.netState.discoveryMode, 'auto')
  assert.equal(ns.netState.discoverySource, 'manual')
  // Only the typed address is probed: the locator round must not run.
  assert.deepEqual(
    stub.calls.filter((url) => url.includes('/locate')),
    [],
  )
})

/**
 * Choosing a host from the discovered list stores only `preferredInstanceId`.
 * The preference is a connection input, so the storage listener reconnects —
 * this is the one annotation-adjacent write that must keep doing that.
 */
test('an annotation-only preference change never drops the connection', async () => {
  const stub = discoveryStub({ health: { 3080: healthFor('http://127.0.0.1:3080', 'aaaaaaaaaaaaaaaa') } })
  const { ns, events, sockets } = await bootBackground({ fetch: stub.fetch })
  assert.equal(sockets.length, 1, 'the pre-change connection is up')

  const before = { host: '127.0.0.1', port: 3080, secure: null, connection: 'manual' }
  await events.storageChanged.fire(
    {
      'anno.prefs': {
        oldValue: before,
        newValue: { ...before, exitAfterSend: true, exitOnRightClick: false, shortcut: 'Alt+Shift+D' },
      },
    },
    'local',
  )
  // A reconnect would construct a second socket; give one time to appear if
  // the guard is wrong, then assert none did.
  await new Promise((resolve) => setTimeout(resolve, 50))
  assert.equal(sockets.length, 1, 'the exits and the shortcut are not connection settings')
  assert.equal(ns.netState.connection, 'connecting', 'the original socket keeps the status it had')
})

test('an address change still reconnects through the storage listener', async () => {
  const stub = discoveryStub({
    health: {
      3080: healthFor('http://127.0.0.1:3080', 'aaaaaaaaaaaaaaaa'),
      3099: healthFor('http://127.0.0.1:3099', 'bbbbbbbbbbbbbbbb'),
    },
  })
  const { sandbox, sockets } = await bootBackground({ fetch: stub.fetch })
  assert.equal(sockets.length, 1)

  // The popup writes first and the storage event follows, exactly as a save
  // does; the listener reconnects to the address it then reads back.
  await sandbox.browser.storage.local.set({
    'anno.prefs': { host: '127.0.0.1', port: 3099, secure: null, connection: 'manual' },
  })
  await waitUntil(() => sockets.length === 2)
  assert.equal(sockets[1].url, 'ws://127.0.0.1:3099/ext/anno', 'the new address is what connects')
})

test('importing an endpoint record reconnects without demoting auto mode', async () => {
  const origin = 'http://127.0.0.1:51234'
  const id = 'eeeeeeeeeeeeeeee'
  const stub = discoveryStub({ health: { 51234: healthFor(origin, id) } })
  const { ns, events, stored, sockets } = await bootBackground({ prefs: { connection: 'auto' }, fetch: stub.fetch })
  assert.equal(ns.netState.connection, 'offline', 'the pre-import round found nothing')

  const answer = await events.onMessage.listeners[0](
    { type: 'anno.popup.import', origin, instanceId: id, profile: 'web', startedAt: '2026-11-19T13:00:00.000Z' },
    {},
  )
  assert.equal(answer.ok, true)

  // The typed address is untouched, so auto discovery keeps owning it.
  assert.equal(stored.get('anno.prefs')?.host, undefined)
  assert.equal(stored.get('anno.prefs')?.connection, 'auto')
  assert.equal(stored.get('anno.address')?.origin, origin)

  // The import reconnects through the seeded fast path, not a forced round.
  await waitUntil(() => sockets.some((socket) => socket.url === 'ws://127.0.0.1:51234/ext/anno'))
  assert.equal(ns.netState.discoveryMode, 'auto')
  assert.equal(ns.netState.discoverySource, 'cached')
})

test('a fresh install turns automatic discovery on, an update leaves it alone', async () => {
  const offline = async () => {
    throw new Error('offline')
  }
  const fresh = await bootBackground({ fetch: offline })
  await fresh.events.onInstalled.fire({ reason: 'install' })
  assert.equal(fresh.stored.get('anno.prefs')?.connection, 'auto')

  const updated = await bootBackground({ fetch: offline })
  await updated.events.onInstalled.fire({ reason: 'update' })
  assert.equal(updated.stored.get('anno.prefs')?.connection, undefined)
})

test('the popup can run a discovery round on demand', async () => {
  const origin = 'http://127.0.0.1:51234'
  const stub = discoveryStub({
    locators: [{ port: 30811, body: locateBody({ origin, instanceId: 'dddddddddddddddd' }) }],
  })
  const { ns, events } = await bootBackground({ prefs: { connection: 'auto' }, fetch: stub.fetch })
  const answer = await events.onMessage.listeners[0]({ type: 'anno.popup.scan' }, {})

  assert.equal(answer.ok, true)
  assert.equal(answer.hosts.length, 1)
  assert.equal(answer.hosts[0].origin, origin)
  assert.deepEqual(
    [...ns.netState.discovered].map((host) => host.origin),
    [origin],
  )
})

test('every script listed by the manifest exists', async () => {
  const manifest = JSON.parse(await readScript('manifest.json'))
  const referenced = new Set()
  for (const script of manifest.background?.scripts ?? []) referenced.add(script)
  for (const entry of manifest.content_scripts ?? []) for (const script of entry.js ?? []) referenced.add(script)
  referenced.add(manifest.action.default_popup)
  for (const path of referenced) await readScript(path)
})

/**
 * Put a harness's socket into the state `hello.ok` would leave it in, so the
 * keepalive paths can be observed.
 * @param {{ ns: any, sockets: any[] }} harness
 */
function authenticate(harness) {
  const socket = harness.sockets[0]
  assert.ok(socket !== undefined, 'a socket was created')
  socket.readyState = 1 // WebSocket.OPEN
  harness.ns.setNetState({ connection: 'connected' })
  return socket
}

/** @param {{ sent: string[] }} socket */
function frameTypes(socket) {
  return socket.sent.map((raw) => JSON.parse(String(raw)).t)
}

test('Chromium keeps the service worker alive with a 20 s ping, not the alarm', async () => {
  const harness = await bootBackground({
    engine: 'chromium',
    fetch: async () => ({ ok: true, status: 200, json: async () => healthBody() }),
  })
  // Below Chrome 148 there is no `browser`, and `platform.js` is what makes one.
  assert.equal(harness.sandbox.browser, harness.sandbox.chrome, 'the shim published `browser` from `chrome`')

  const intervals = harness.timers.filter((timer) => timer.repeat === true)
  assert.equal(intervals.length, 1, 'one interval: the keepalive')
  assert.equal(intervals[0].ms, 20_000)
  // Chrome clamps a sub-minute alarm period, so the alarm cannot beat faster
  // than 30 s: it is a whole minute here and only reconnects/refreshes.
  assert.equal(harness.alarms[0].periodInMinutes, 1)

  const socket = authenticate(harness)
  intervals[0].fn()
  assert.deepEqual(frameTypes(socket), ['ping'], 'the interval sends the frame that already exists')

  await harness.events.onAlarm.fire({ name: harness.ns.ALARM_NAME })
  assert.deepEqual(frameTypes(socket), ['ping'], 'the alarm must not add a second heartbeat')
})

test('Gecko keeps the 20 s alarm and starts no second timer', async () => {
  const harness = await bootBackground({
    fetch: async () => ({ ok: true, status: 200, json: async () => healthBody() }),
  })
  assert.deepEqual(
    harness.timers.filter((timer) => timer.repeat === true),
    [],
    'no interval on Gecko',
  )
  assert.equal(harness.alarms[0].periodInMinutes, 20 / 60)

  const socket = authenticate(harness)
  await harness.events.onAlarm.fire({ name: harness.ns.ALARM_NAME })
  assert.deepEqual(frameTypes(socket), ['ping'], 'the alarm is still the Gecko heartbeat')
})

// ── picks ───────────────────────────────────────────────────────────────────

/**
 * Hold every `tabs.query` the background makes until the test answers it, so
 * the window in which `choosePickTarget` awaits can be observed.
 * @param {{ sandbox: any }} harness
 */
function holdTabQueries(harness) {
  /** @type {((tabs: any[]) => void)[]} */
  const queries = []
  harness.sandbox.browser.tabs.query = () =>
    new Promise((resolve) => {
      queries.push(resolve)
    })
  return queries
}

/** Record what the background tells pages, as `tab:pick:type`. */
function recordPageMessages(harness) {
  /** @type {string[]} */
  const shown = []
  harness.sandbox.browser.tabs.sendMessage = async (tabId, message) => {
    shown.push(`${tabId}:${String(message.pickId)}:${message.type}`)
    return { ok: true }
  }
  return shown
}

test('a pick withdrawn while its tab is being chosen is not revived', async () => {
  // `choosePickTarget` awaits `tabs.query`; a `pick.cancel` for the same pick
  // can land in that window and clears `activePick`. Writing the chosen tab
  // into it afterwards threw a TypeError that socket.js swallowed as a
  // "frame pick.request failed" warning.
  const harness = await bootBackground({
    fetch: async () => ({ ok: true, status: 200, json: async () => healthBody() }),
  })
  const queries = holdTabQueries(harness)
  const shown = recordPageMessages(harness)

  const handling = harness.ns.routing.onHostFrame({ t: 'pick.request', pickId: 'p-1', mode: 'auto', prompt: 'one' })
  assert.equal(harness.ns.routing.stats().activePick, 'p-1')
  await harness.ns.routing.onHostFrame({ t: 'pick.cancel', pickId: 'p-1' })
  assert.equal(harness.ns.routing.stats().activePick, null)

  queries[0]([{ id: 1, url: 'https://example.com/', active: true, windowId: 1 }])
  await handling

  assert.equal(harness.ns.routing.stats().activePick, null, 'the withdrawn pick stays withdrawn')
  assert.deepEqual(shown, [], 'nothing is shown for a pick nobody is waiting for')
  assert.deepEqual(harness.errors, [])
})

test('a newer pick arriving while the first chooses its tab is the one that survives', async () => {
  // The same window, with a second `pick.request` instead of a cancel: the
  // first handler used to write its tab into the *new* pick and deliver the
  // new pick's banner twice, once per chosen tab.
  const harness = await bootBackground({
    fetch: async () => ({ ok: true, status: 200, json: async () => healthBody() }),
  })
  const queries = holdTabQueries(harness)
  const shown = recordPageMessages(harness)

  const first = harness.ns.routing.onHostFrame({ t: 'pick.request', pickId: 'p-1', mode: 'auto', prompt: 'one' })
  const second = harness.ns.routing.onHostFrame({ t: 'pick.request', pickId: 'p-2', mode: 'auto', prompt: 'two' })
  assert.equal(harness.ns.routing.stats().activePick, 'p-2')
  // The superseded pick had no tab yet, so there is nothing to withdraw.
  assert.deepEqual(shown, [])

  queries[0]([{ id: 1, url: 'https://example.com/', active: true, windowId: 1 }])
  await first
  assert.equal(harness.ns.routing.stats().activePick, 'p-2', 'the superseded pick does not clear the new one')
  assert.deepEqual(shown, [], 'the superseded pick is not shown under the new id')

  queries[1]([{ id: 2, url: 'https://example.com/two', active: true, windowId: 2 }])
  await second
  assert.equal(harness.ns.routing.stats().activePick, 'p-2')
  assert.deepEqual(shown, ['2:p-2:anno.pick.request'], 'the new pick is shown once, in its own tab')
})
