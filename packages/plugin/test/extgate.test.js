/**
 * DSH 0.3 admits every webserver route — anonymous ones included — through a
 * `webserver/authorize` bail before any handler runs, and the Connection
 * plugin's listener applies the browser source policy there. These tests pin
 * the plugin's own listener to exactly the extension-facing routes and prove
 * it decides before the host fence does.
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  EXTENSION_PATHS,
  authorizeExtensionRequest,
  isExtensionPath,
  registerExtensionAdmission,
} from '../src/extgate.js'
import {
  DIRS_PATH,
  EVENTS_PATH,
  FOCUS_PATH,
  HEALTH_PATH,
  IMAGE_PATH,
  ITEM_PATH,
  QUEUE_ACK_PATH,
  QUEUE_PATH,
  SESSIONS_PATH,
  SESSION_CREATE_PATH,
  WS_PATH,
} from '../src/protocol.js'
import { WEBVIEW_BUNDLE_PATH, WEBVIEW_RPC_PATH } from '../src/webview.js'

/** The Origin a Firefox extension sends; Chromium's is `chrome-extension://<id>`. */
const EXTENSION_ORIGIN = 'moz-extension://5a3b0c1d-1234-4abc-9def-00fedcba9876'

/**
 * The Connection listener of DSH 0.3, reduced to the source policy: a loopback
 * Host, no `sec-fetch-site: cross-site`, and an Origin that is the Host's own
 * authority. The extension's Origin fails the last clause by construction.
 * @param {{ headers: Record<string, string> }} request
 * @param {string} policy
 */
function hostFence(request, policy) {
  const headers = request.headers
  if (headers['sec-fetch-site'] === 'cross-site') return { kind: 'deny', status: 403 }
  if (headers.origin !== undefined && new URL(headers.origin).host !== headers.host) {
    return { kind: 'deny', status: 403 }
  }
  if (policy === 'anonymous') return { kind: 'allow' }
  return { kind: 'deny', status: 401 }
}

/**
 * A stand-in for cordis's event bus: `on(name, listener, options)` mirrors the
 * real signature, listeners run in registration order, `prepend` puts one
 * first, and a bail stops at the first non-undefined result.
 */
function createBus() {
  /** @type {Function[]} */
  const hooks = []
  return {
    on(_name, listener, { prepend = false } = {}) {
      if (prepend) hooks.unshift(listener)
      else hooks.push(listener)
      return () => {
        const index = hooks.indexOf(listener)
        if (index >= 0) hooks.splice(index, 1)
        return index >= 0
      }
    },
    bail(...args) {
      for (const hook of hooks) {
        const result = hook(...args)
        if (result !== null && result !== false && result !== undefined) return result
      }
      return undefined
    },
  }
}

/** The request facts the webserver hands its authorize listeners. */
function authRequest(pathname, { headers = {}, transport = 'http' } = {}) {
  return {
    headers: { host: '127.0.0.1:3080', ...headers },
    method: 'GET',
    url: new URL(pathname, 'http://x'),
    transport,
  }
}

/** The extension's own request: its Origin header on every fetch and handshake. */
function extensionHeaders() {
  return { origin: EXTENSION_ORIGIN, 'sec-fetch-site': 'cross-site' }
}

test('the allow list is the five extension routes, read from the protocol', () => {
  assert.deepEqual(EXTENSION_PATHS, [WS_PATH, HEALTH_PATH, SESSIONS_PATH, SESSION_CREATE_PATH, DIRS_PATH])
  for (const path of EXTENSION_PATHS) assert.equal(isExtensionPath(path), true, path)
  // Exact paths only: the webserver matched the route by this very pathname.
  for (const near of [`${WS_PATH}/`, `${HEALTH_PATH}/x`, '/ext/anno/healthx', '/ext', '/ext/anno/locate']) {
    assert.equal(isExtensionPath(near), false, near)
  }
  assert.equal(isExtensionPath(undefined), false)
})

test('extension-facing anonymous routes are admitted whatever Origin the browser attached', () => {
  for (const path of EXTENSION_PATHS) {
    for (const transport of ['http', 'upgrade']) {
      const request = authRequest(path, { headers: extensionHeaders(), transport })
      assert.deepEqual(authorizeExtensionRequest(request, 'anonymous'), { kind: 'allow' }, `${transport} ${path}`)
    }
  }
  // And a request with no Origin at all (curl, the smoke script) is admitted too.
  assert.deepEqual(authorizeExtensionRequest(authRequest(HEALTH_PATH), 'anonymous'), { kind: 'allow' })
})

test('page routes are not decided here: the listener returns undefined for them', () => {
  const pageRoutes = [
    QUEUE_PATH,
    QUEUE_ACK_PATH,
    EVENTS_PATH,
    FOCUS_PATH,
    ITEM_PATH,
    IMAGE_PATH,
    WEBVIEW_BUNDLE_PATH,
    WEBVIEW_RPC_PATH,
    '/',
    '/api',
  ]
  for (const path of pageRoutes) {
    assert.equal(
      authorizeExtensionRequest(authRequest(path, { headers: extensionHeaders() }), 'anonymous'),
      undefined,
      path,
    )
    assert.equal(authorizeExtensionRequest(authRequest(path), 'anonymous'), undefined, `${path} same-origin`)
  }
})

test('only the anonymous policy is admitted', () => {
  for (const policy of ['required', 'deny', undefined, null, { kind: 'anonymous' }]) {
    assert.equal(authorizeExtensionRequest(authRequest(WS_PATH), policy), undefined, String(policy))
  }
})

test('the listener never throws on unexpected request facts', () => {
  assert.equal(authorizeExtensionRequest(undefined, 'anonymous'), undefined)
  assert.equal(authorizeExtensionRequest({}, 'anonymous'), undefined)
  assert.equal(authorizeExtensionRequest({ url: 'not a url' }, 'anonymous'), undefined)
  // A host that passes the target as text is still answered by its pathname.
  assert.equal(authorizeExtensionRequest({ url: HEALTH_PATH }, 'anonymous')?.kind, 'allow')
  assert.equal(
    authorizeExtensionRequest({ url: 'http://127.0.0.1:3080/ext/anno/health?x=1' }, 'anonymous')?.kind,
    'allow',
  )
})

test('registered ahead of the host fence, the plugin decides first; absent, the fence denies the extension', () => {
  // DSH 0.3 as shipped: Connection is the only listener.
  const before = createBus()
  before.on('webserver/authorize', hostFence)
  assert.deepEqual(
    before.bail(authRequest(WS_PATH, { headers: extensionHeaders(), transport: 'upgrade' }), 'anonymous'),
    {
      kind: 'deny',
      status: 403,
    },
  )
  assert.deepEqual(before.bail(authRequest(HEALTH_PATH, { headers: extensionHeaders() }), 'anonymous'), {
    kind: 'deny',
    status: 403,
  })

  // With the plugin mounted: its listener is prepended, so it wins the bail.
  const after = createBus()
  after.on('webserver/authorize', hostFence)
  const dispose = registerExtensionAdmission({ on: after.on })
  for (const path of EXTENSION_PATHS) {
    const transport = path === WS_PATH ? 'upgrade' : 'http'
    assert.deepEqual(
      after.bail(authRequest(path, { headers: extensionHeaders(), transport }), 'anonymous'),
      {
        kind: 'allow',
      },
      path,
    )
  }

  // The page routes still get the fence's verdict, both ways round.
  assert.deepEqual(after.bail(authRequest(QUEUE_PATH, { headers: extensionHeaders() }), 'anonymous'), {
    kind: 'deny',
    status: 403,
  })
  const page = { 'sec-fetch-site': 'same-origin', origin: 'http://127.0.0.1:3080' }
  assert.deepEqual(after.bail(authRequest(QUEUE_PATH, { headers: page }), 'anonymous'), { kind: 'allow' })

  // Unloading the plugin restores the host's answer.
  assert.equal(dispose(), true)
  assert.deepEqual(after.bail(authRequest(HEALTH_PATH, { headers: extensionHeaders() }), 'anonymous'), {
    kind: 'deny',
    status: 403,
  })
})

test('registration listens on webserver/authorize with prepend and returns the disposer', () => {
  const calls = []
  const disposer = () => true
  const ctx = {
    on: (...args) => {
      calls.push(args)
      return disposer
    },
  }
  assert.equal(registerExtensionAdmission(ctx), disposer)
  assert.equal(calls.length, 1)
  const [name, listener, options] = calls[0]
  assert.equal(name, 'webserver/authorize')
  assert.equal(listener, authorizeExtensionRequest)
  assert.deepEqual(options, { prepend: true })
})
