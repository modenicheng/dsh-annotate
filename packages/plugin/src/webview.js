/**
 * Host-side routes for DSH Desktop's host and embedded `<webview>` annotation
 * layers.
 *
 * Security boundary: `<webview>` guest scripts run inside third-party pages and
 * are restricted to `GUEST_ALLOWED_TYPES`, bound to the webview's actual URL,
 * and stripped of arbitrary session routing. Privileged operations are accepted
 * only on the trusted `host` surface.
 *
 * @module dsh-marker/webview
 */

import { readFile } from 'node:fs/promises'

import { focusedSession } from './focus.js'
import { LIMITS, sameDocument, validateDirsPath, validateSessionCreateRequest } from './protocol.js'
import { defaultId } from './sessions.js'

export const WEBVIEW_BUNDLE_PATH = '/ext/anno/webview/bundle.js'
export const WEBVIEW_RPC_PATH = '/ext/anno/webview/rpc'

/** Minimal RPC allowlist for untrusted `<webview>` guest surfaces. */
export const GUEST_ALLOWED_TYPES = Object.freeze(
  new Set(['anno.content.ready', 'anno.query', 'anno.status', 'anno.submit', 'anno.pick.result']),
)

export const DEFAULT_PRESENCE_TTL_MS = 120_000

const MAX_RPC_BODY_BYTES = LIMITS.imageBase64Chars + 64 * 1024
const CONNECTED_STATUS = Object.freeze({ connected: 'ok', connection: 'connected', outbox: 0 })

/**
 * Tracks active DSH Desktop host surfaces via periodic heartbeats so
 * `annotate_pick` fast-fails on regular web sessions while staying available
 * when Desktop is mounted.
 * @param {{ ttlMs?: number, now?: () => number }} [options]
 */
export function createDesktopPresence({ ttlMs = DEFAULT_PRESENCE_TTL_MS, now = () => Date.now() } = {}) {
  /** @type {Map<string, number>} */
  const clients = new Map()
  const keyOf = (id) => (typeof id === 'string' && id !== '' ? id : 'default')
  const prune = () => {
    const cutoff = now() - ttlMs
    for (const [id, ts] of clients.entries()) {
      if (ts < cutoff) clients.delete(id)
    }
  }
  return {
    heartbeat(clientId) {
      prune()
      clients.set(keyOf(clientId), now())
    },
    leave(clientId) {
      clients.delete(keyOf(clientId))
    },
    isActive() {
      prune()
      return clients.size > 0
    },
    count() {
      prune()
      return clients.size
    },
  }
}

/**
 * Reads the pre-generated classic content-script bundle shipped inside
 * `packages/plugin/src/webview-bundle.js` (D3).
 * @returns {Promise<string>}
 */
export async function defaultBundleLoader() {
  return readFile(new URL('./webview-bundle.js', import.meta.url), 'utf8')
}

/**
 * Build the RPC dispatcher for DSH Desktop host and guest `<webview>` messages.
 * Defaults to the restricted `guest` surface when `surface` is omitted (fail-closed).
 */
export function createWebviewRpcHandler({ bridge, catalog, provisioner, dirBrowser, focus, presence, logger }) {
  function resolveQueryUrl(message, surface, guestUrl) {
    if (surface === 'guest') {
      if (guestUrl === '') return { error: 'Missing guest document URL' }
      return { url: guestUrl }
    }
    return { url: String(message.url ?? '') }
  }

  async function createRecordForSurface(message, surface, guestUrl) {
    if (!message.record || typeof message.record !== 'object') {
      return { error: 'record must be an object' }
    }
    let recordInput = message.record
    if (surface === 'guest') {
      if (guestUrl === '' || !sameDocument(recordInput, guestUrl)) {
        return { error: 'Guest annotation URL does not match active webview document' }
      }
      // Strip untrusted routing.sessionId so guest submissions route to the host's focused session.
      const routing = recordInput.routing && typeof recordInput.routing === 'object' ? { ...recordInput.routing } : {}
      delete routing.sessionId
      recordInput = { ...recordInput, routing }
    }
    const created = await bridge.createRecord(recordInput, {
      targetImageB64: message.targetImageB64,
      targetImageMime: message.targetImageMime,
    })
    return { record: created.record }
  }

  return async function handleMessage(message) {
    if (!message || typeof message !== 'object') return { ok: false, error: 'Invalid message' }
    const surface = message.surface === 'host' ? 'host' : 'guest'
    const guestUrl = typeof message.guestUrl === 'string' && message.guestUrl !== '' ? message.guestUrl : ''
    const type = message.type

    if (surface !== 'host' && !GUEST_ALLOWED_TYPES.has(type)) {
      return { ok: false, error: `Forbidden for guest surface: ${String(type)}` }
    }

    try {
      switch (type) {
        case 'anno.content.ready':
        case 'anno.query': {
          if (type === 'anno.content.ready' && message.restricted === true) {
            return { ok: true, records: [], status: { ...CONNECTED_STATUS } }
          }
          const resolved = resolveQueryUrl(message, surface, guestUrl)
          if (resolved.error) return { ok: false, error: resolved.error }
          const records = bridge.queryRecords(resolved.url)
          return type === 'anno.content.ready'
            ? { ok: true, records, status: { ...CONNECTED_STATUS } }
            : { ok: true, records }
        }
        case 'anno.status':
          return { ok: true, ...CONNECTED_STATUS }
        case 'anno.picks':
          return { ok: true, picks: typeof bridge.activePicks === 'function' ? bridge.activePicks() : [] }
        case 'anno.desktop.presence': {
          if (presence) {
            const clientId = typeof message.clientId === 'string' ? message.clientId : 'default'
            if (message.active === false) presence.leave(clientId)
            else presence.heartbeat(clientId)
          }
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
          return { ok: true, ...value, workspaces, defaultSessionId: defaultId(value.items, preferred) }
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
          return { ok: true, ...(await provisioner.createSession(reqBody)) }
        }
        case 'anno.fs.dirs': {
          if (!dirBrowser) return { ok: false, error: 'Directory browsing unavailable' }
          const wanted = typeof message.path === 'string' ? message.path : ''
          const errors = validateDirsPath(wanted)
          if (errors.length > 0) return { ok: false, error: errors.join('; ') }
          return { ok: true, ...(await dirBrowser.list(wanted)) }
        }
        case 'anno.submit': {
          const created = await createRecordForSurface(message, surface, guestUrl)
          return created.error ? { ok: false, error: created.error } : { ok: true, record: created.record }
        }
        case 'anno.mutate': {
          const expectedUrl = typeof message.expectedUrl === 'string' ? message.expectedUrl : ''
          if (expectedUrl !== '') {
            const matching = bridge.queryRecords(expectedUrl)
            if (!Array.isArray(matching) || !matching.some((rec) => rec && rec.id === message.id)) {
              return { ok: false, error: 'Record does not belong to target document' }
            }
          }
          const result = await bridge.mutateRecord({
            id: message.id,
            action: message.action,
            note: message.note,
            comment: message.comment,
          })
          return result.ok ? { ok: true } : { ok: false, error: result.error }
        }
        case 'anno.clear': {
          const kind = message.kind === 'resolved' ? 'resolved' : 'all'
          const urls = Array.isArray(message.urls)
            ? [...new Set(message.urls.filter((u) => typeof u === 'string' && u !== ''))]
            : []
          /** @type {Set<string>} */
          const ids = new Set()
          for (const url of urls) {
            for (const rec of bridge.queryRecords(url) || []) {
              if (
                rec &&
                typeof rec.id === 'string' &&
                rec.id !== '' &&
                (kind !== 'resolved' || rec.state === 'resolved')
              ) {
                ids.add(rec.id)
              }
            }
          }
          let deleted = 0
          let failed = 0
          for (const id of ids) {
            const result = await bridge.mutateRecord({ id, action: 'delete' })
            if (result.ok) deleted += 1
            else failed += 1
          }
          return { ok: true, deleted, failed }
        }
        case 'anno.pick.result': {
          const pickId = typeof message.pickId === 'string' ? message.pickId : ''
          if (pickId === '') return { ok: false, error: 'pickId must be a non-empty string' }
          if (message.ok !== true) {
            bridge.submitPickResult({
              pickId,
              ok: false,
              reason: typeof message.reason === 'string' ? message.reason : 'cancelled',
            })
            return { ok: true }
          }
          const created = await createRecordForSurface(message, surface, guestUrl)
          if (created.error) return { ok: false, error: created.error }
          bridge.submitPickResult({ pickId, ok: true, record: created.record })
          return { ok: true, record: created.record }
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
 * @returns {() => void} disposer
 */
export function registerWebviewRoutes(
  webServer,
  {
    bridge,
    catalog,
    provisioner,
    dirBrowser,
    focus,
    presence,
    gate = headerGate,
    bundleLoader = defaultBundleLoader,
    logger,
  },
) {
  const handleRpc = createWebviewRpcHandler({ bridge, catalog, provisioner, dirBrowser, focus, presence, logger })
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

  function checkRoute(request, response, methods) {
    const rejection = gate(request)
    if (rejection !== undefined) {
      sendJson(response, rejection, { ok: false, error: rejection === 401 ? 'auth' : 'origin' })
      return false
    }
    if (!methods.includes(request.method)) {
      sendJson(response, 405, { ok: false, error: 'method' }, { allow: methods.join(', ') })
      return false
    }
    return true
  }

  const disposeBundle = webServer.register({
    kind: 'exact',
    path: WEBVIEW_BUNDLE_PATH,
    auth: 'anonymous',
    handler: (request, response) => {
      if (!checkRoute(request, response, ['GET', 'HEAD'])) return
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
      if (!checkRoute(request, response, ['POST'])) return
      readJsonBody(request, MAX_RPC_BODY_BYTES)
        .then((body) => handleRpc(body))
        .then((reply) => sendJson(response, 200, reply))
        .catch((error) => {
          sendJson(response, error?.code === 'too-large' ? 413 : 400, { ok: false, error: messageOf(error) })
        })
    },
  })

  return () => {
    disposeBundle()
    disposeRpc()
  }
}

function sendJson(response, status, payload, extraHeaders = {}) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    vary: 'sec-fetch-site',
    ...extraHeaders,
  })
  response.end(JSON.stringify(payload))
}

function readJsonBody(request, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let done = false
    const fail = (err) => {
      if (done) return
      done = true
      reject(err)
    }
    request.on('data', (chunk) => {
      if (done) return
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))
      total += buf.length
      if (total > maxBytes) return fail(Object.assign(new Error('request body too large'), { code: 'too-large' }))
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
    request.on('error', fail)
  })
}

function headerGate(request) {
  return request.headers?.['sec-fetch-site'] === 'same-origin' ? undefined : 403
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}
