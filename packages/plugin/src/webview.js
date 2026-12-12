/**
 * Host-side routes for DSH Desktop's host and embedded `<webview>` annotation
 * layers.
 *
 * The embedded browser runs inside the Host's own GUI (`dsh-app://app/`), where
 * `packages/plugin/client.js` already holds same-origin session trust via
 * `pageGate` and an open SSE stream (`/ext/anno/events`). Serving the
 * pre-generated content bundle (`./webview-bundle.js`, D3) from inside this
 * package avoids any runtime dependency on monorepo sibling directories after
 * `dsh plugin add dsh-marker`.
 *
 * Security boundary: `<webview>` guest scripts run inside third-party pages and
 * are therefore restricted to a minimal RPC whitelist (`GUEST_ALLOWED_TYPES`),
 * bound to the webview's actual URL, and stripped of arbitrary session routing.
 * Privileged operations (`anno.sessions`, `anno.session.create`, `anno.fs.dirs`,
 * `anno.mutate`, `anno.picks`) are accepted only on the trusted `host` surface.
 *
 * @module dsh-marker/webview
 */

import { readFile } from 'node:fs/promises'

import { focusedSession } from './focus.js'
import { LIMITS, sameDocument, validateDirsPath, validateSessionCreateRequest } from './protocol.js'
import { defaultId } from './sessions.js'

export const WEBVIEW_BUNDLE_PATH = '/ext/anno/webview/bundle.js'
export const WEBVIEW_RPC_PATH = '/ext/anno/webview/rpc'

/**
 * Minimal RPC allowlist for untrusted `<webview>` guest surfaces.
 * Management, filesystem, session-catalog, and mutation RPCs are explicitly
 * excluded so a compromised or malicious embedded page cannot enumerate
 * directories, list/create sessions, or delete/edit existing annotations.
 */
export const GUEST_ALLOWED_TYPES = Object.freeze(
  new Set(['anno.content.ready', 'anno.query', 'anno.status', 'anno.submit', 'anno.pick.result']),
)

const MAX_RPC_BODY_BYTES = LIMITS.imageBase64Chars + 64 * 1024

const CONNECTED_STATUS = Object.freeze({
  connected: 'ok',
  connection: 'connected',
  outbox: 0,
})

/**
 * Default bundle loader: reads the pre-generated classic content-script bundle
 * shipped inside `packages/plugin/src/webview-bundle.js` (D3). Works identically
 * inside the monorepo and when installed standalone from npm.
 * @returns {Promise<string>}
 */
export async function defaultBundleLoader() {
  return readFile(new URL('./webview-bundle.js', import.meta.url), 'utf8')
}

/**
 * Build the RPC dispatcher for DSH Desktop host and guest `<webview>` messages.
 * @param {object} options
 * @param {any} options.bridge
 * @param {any} [options.catalog]
 * @param {any} [options.provisioner]
 * @param {any} [options.dirBrowser]
 * @param {any} [options.focus]
 * @param {{ warn?: (...args: any[]) => void }} [options.logger]
 */
export function createWebviewRpcHandler({ bridge, catalog, provisioner, dirBrowser, focus, logger }) {
  /**
   * Handle one content-script message from the DSH Desktop host or an embedded
   * `<webview>` guest. Defaults to the restricted `guest` surface when
   * `surface` is omitted (fail-closed).
   * @param {any} message
   * @returns {Promise<Record<string, any>>}
   */
  return async function handleMessage(message) {
    if (!message || typeof message !== 'object') {
      return { ok: false, error: 'Invalid message' }
    }
    const surface = message.surface === 'host' ? 'host' : 'guest'
    const guestUrl = typeof message.guestUrl === 'string' && message.guestUrl !== '' ? message.guestUrl : ''
    const type = message.type

    if (surface !== 'host' && !GUEST_ALLOWED_TYPES.has(type)) {
      return { ok: false, error: `Forbidden for guest surface: ${String(type)}` }
    }

    try {
      switch (type) {
        case 'anno.content.ready': {
          if (message.restricted === true) {
            return { ok: true, records: [], status: { ...CONNECTED_STATUS } }
          }
          const queryUrl = surface === 'guest' && guestUrl !== '' ? guestUrl : String(message.url ?? '')
          const records = bridge.queryRecords(queryUrl)
          return { ok: true, records, status: { ...CONNECTED_STATUS } }
        }
        case 'anno.query': {
          const queryUrl = surface === 'guest' && guestUrl !== '' ? guestUrl : String(message.url ?? '')
          const records = bridge.queryRecords(queryUrl)
          return { ok: true, records }
        }
        case 'anno.status': {
          return { ok: true, ...CONNECTED_STATUS }
        }
        case 'anno.picks': {
          const picks = typeof bridge.activePicks === 'function' ? bridge.activePicks() : []
          return { ok: true, picks }
        }
        case 'anno.mode.changed':
        case 'anno.hidden.changed':
        case 'anno.counts.changed':
        case 'anno.clear.request':
        case 'anno.composer.opened': {
          return { ok: true }
        }
        case 'anno.sessions': {
          if (!catalog) return { ok: false, error: 'Session catalog unavailable' }
          const value = await catalog.list({
            query: typeof message.query === 'string' ? message.query : '',
            ...(Number.isFinite(message.limit) ? { limit: message.limit } : {}),
            includeSubagents: message.includeSubagents === true,
          })
          let workspaces = []
          if (provisioner !== undefined) {
            try {
              workspaces = await provisioner.listWorkspaces()
            } catch (error) {
              logger?.warn?.(`annotations: workspace list unavailable (${messageOf(error)})`)
            }
          }
          const preferred = focus !== undefined ? focusedSession(focus) : undefined
          return {
            ok: true,
            ...value,
            workspaces,
            defaultSessionId: defaultId(value.items, preferred),
          }
        }
        case 'anno.session.create': {
          if (!provisioner) return { ok: false, error: 'Session creation unavailable' }
          const reqBody = {
            mode: message.mode,
            ...(message.workspaceId !== undefined ? { workspaceId: message.workspaceId } : {}),
            ...(message.path !== undefined ? { path: message.path } : {}),
            ...(message.title !== undefined ? { title: message.title } : {}),
          }
          const errors = validateSessionCreateRequest(reqBody)
          if (errors.length > 0) return { ok: false, error: errors.join('; ') }
          const created = await provisioner.createSession(reqBody)
          return { ok: true, ...created }
        }
        case 'anno.fs.dirs': {
          if (!dirBrowser) return { ok: false, error: 'Directory browsing unavailable' }
          const wanted = typeof message.path === 'string' ? message.path : ''
          const errors = validateDirsPath(wanted)
          if (errors.length > 0) return { ok: false, error: errors.join('; ') }
          const listing = await dirBrowser.list(wanted)
          return { ok: true, ...listing }
        }
        case 'anno.submit': {
          if (!message.record || typeof message.record !== 'object') {
            return { ok: false, error: 'record must be an object' }
          }
          let recordInput = message.record
          if (surface === 'guest') {
            if (guestUrl !== '' && !sameDocument(recordInput, guestUrl)) {
              return { ok: false, error: 'Guest annotation URL does not match active webview document' }
            }
            // Strip untrusted routing.sessionId so guest submissions always
            // route to the host's currently focused session.
            const routing =
              recordInput.routing && typeof recordInput.routing === 'object' ? { ...recordInput.routing } : {}
            delete routing.sessionId
            recordInput = { ...recordInput, routing }
          }
          const result = await bridge.createRecord(recordInput, {
            targetImageB64: message.targetImageB64,
            targetImageMime: message.targetImageMime,
          })
          return { ok: true, record: result.record }
        }
        case 'anno.mutate': {
          const result = await bridge.mutateRecord({
            id: message.id,
            action: message.action,
            note: message.note,
            comment: message.comment,
          })
          if (!result.ok) return { ok: false, error: result.error }
          return { ok: true }
        }
        case 'anno.pick.result': {
          bridge.submitPickResult({
            pickId: message.pickId,
            ok: message.ok === true,
            record: message.record,
            reason: message.reason,
          })
          return { ok: true }
        }
        default:
          return { ok: false, error: `Unsupported message type: ${String(type)}` }
      }
    } catch (error) {
      return { ok: false, error: messageOf(error) }
    }
  }
}

/**
 * Register the page-gated bundle and RPC routes on the DSH Host webserver.
 * @param {any} webServer
 * @param {object} options
 * @param {any} options.bridge
 * @param {any} [options.catalog]
 * @param {any} [options.provisioner]
 * @param {any} [options.dirBrowser]
 * @param {any} [options.focus]
 * @param {(request: any) => 401 | 403 | undefined} [options.gate]
 * @param {() => Promise<string>} [options.bundleLoader]
 * @param {{ warn?: (...args: any[]) => void }} [options.logger]
 * @returns {() => void} disposer
 */
export function registerWebviewRoutes(
  webServer,
  { bridge, catalog, provisioner, dirBrowser, focus, gate = headerGate, bundleLoader = defaultBundleLoader, logger },
) {
  const handleRpc = createWebviewRpcHandler({ bridge, catalog, provisioner, dirBrowser, focus, logger })
  /** @type {Promise<string> | null} */
  let cachedBundlePromise = null

  function loadBundle() {
    if (cachedBundlePromise === null) {
      cachedBundlePromise = Promise.resolve()
        .then(() => bundleLoader())
        .catch((error) => {
          cachedBundlePromise = null
          throw error
        })
    }
    return cachedBundlePromise
  }

  const disposeBundle = webServer.register({
    kind: 'exact',
    path: WEBVIEW_BUNDLE_PATH,
    auth: 'anonymous',
    handler: (request, response) => {
      const rejection = gate(request)
      if (rejection !== undefined) {
        sendJson(response, rejection, { ok: false, error: rejection === 401 ? 'auth' : 'origin' })
        return
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'method' }, { allow: 'GET, HEAD' })
        return
      }
      loadBundle()
        .then((script) => {
          response.writeHead(200, {
            'content-type': 'application/javascript; charset=utf-8',
            'cache-control': 'no-store',
            vary: 'sec-fetch-site',
          })
          response.end(request.method === 'HEAD' ? undefined : script)
        })
        .catch((error) => {
          logger?.warn?.(`annotations: failed to load webview content bundle (${messageOf(error)})`)
          sendJson(response, 500, { ok: false, error: messageOf(error) })
        })
    },
  })

  const disposeRpc = webServer.register({
    kind: 'exact',
    path: WEBVIEW_RPC_PATH,
    auth: 'anonymous',
    handler: (request, response) => {
      const rejection = gate(request)
      if (rejection !== undefined) {
        sendJson(response, rejection, { ok: false, error: rejection === 401 ? 'auth' : 'origin' })
        return
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'method' }, { allow: 'POST' })
        return
      }
      readJsonBody(request, MAX_RPC_BODY_BYTES)
        .then((body) => handleRpc(body))
        .then((reply) => sendJson(response, 200, reply))
        .catch((error) => {
          const status = error?.code === 'too-large' ? 413 : 400
          sendJson(response, status, { ok: false, error: messageOf(error) })
        })
    },
  })

  return () => {
    disposeBundle()
    disposeRpc()
  }
}

/** @param {any} response @param {number} status @param {any} payload @param {Record<string, string>} [extraHeaders] */
function sendJson(response, status, payload, extraHeaders = {}) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    vary: 'sec-fetch-site',
    ...extraHeaders,
  })
  response.end(JSON.stringify(payload))
}

/** @param {any} request @param {number} maxBytes */
function readJsonBody(request, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let done = false
    request.on('data', (chunk) => {
      if (done) return
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))
      total += buf.length
      if (total > maxBytes) {
        done = true
        const err = new Error('request body too large')
        err.code = 'too-large'
        reject(err)
        return
      }
      chunks.push(buf)
    })
    request.on('end', () => {
      if (done) return
      done = true
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text === '' ? {} : JSON.parse(text))
      } catch {
        reject(new Error('invalid json'))
      }
    })
    request.on('error', (error) => {
      if (done) return
      done = true
      reject(error)
    })
  })
}

/** @param {any} request */
function headerGate(request) {
  return request.headers?.['sec-fetch-site'] === 'same-origin' ? undefined : 403
}

/** @param {unknown} error */
function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}
