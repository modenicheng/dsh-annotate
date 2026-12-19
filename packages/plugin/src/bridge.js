/**
 * The `/ext/anno` bridge: one websocket endpoint on the DSH host webserver,
 * a token handshake, annotation fan-out, and the agent-initiated pick queue.
 *
 * The bridge owns no storage of its own — every mutation goes through
 * `AnnotationStore` so the browser and the model see the same record.
 */

import { createHash, timingSafeEqual } from 'node:crypto'

import { WebSocketServer } from 'ws'

import { describeEndpoint } from './endpoint.js'
import {
  HELLO_TIMEOUT_MS,
  HEALTH_PATH,
  LIMITS,
  MAX_PAYLOAD_BYTES,
  MIN_PROTOCOL_VERSION,
  PICK_TIMEOUT_MS,
  PING_INTERVAL_MS,
  PROTOCOL_VERSION,
  WS_PATH,
  encodeFrame,
  newAnnotationId,
  newPickId,
  normalizeRecord,
  parseClientFrame,
  protocolInRange,
  sameDocument,
} from './protocol.js'

const CLOSE_UNAUTHORIZED = 4401
const CLOSE_FORBIDDEN = 4403
const CLOSE_PROTOCOL = 4400

/**
 * What this host can do, advertised identically in `hello.ok` and in the
 * health body so a client can learn the caps before it connects (D15).
 */
const CAPS = Object.freeze({ pick: true, query: true, mutate: true })

/**
 * Constant-time token comparison. Hashing first gives both sides the same
 * length, which `timingSafeEqual` requires.
 * @param {string} presented
 * @param {string} expected
 */
export function tokenMatches(presented, expected) {
  if (typeof presented !== 'string' || typeof expected !== 'string') return false
  const left = createHash('sha256').update(presented).digest()
  const right = createHash('sha256').update(expected).digest()
  return timingSafeEqual(left, right)
}

/** @param {unknown} error */
export function describeError(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * @param {object} options
 * @param {import('./store.js').AnnotationStore} options.store
 * @param {string} options.token
 * @param {(input: { data: Uint8Array, mediaType: string, name?: string }) => Promise<any>} [options.saveImage]
 * @param {(record: any) => void | Promise<void>} [options.onCreated] Side effect of one accepted create (routed delivery).
 * @param {{ info?: Function, warn?: Function, debug?: Function }} [options.logger]
 * @param {string} [options.instanceId] This process's discovery id, published so a
 *   locator answer can be matched to the health answer of the same host.
 */
export function createBridge({
  store,
  token,
  saveImage,
  onCreated,
  onBroadcast,
  hasExternalClients,
  logger = {},
  instanceId,
}) {
  const log = {
    info: logger.info ?? (() => {}),
    warn: logger.warn ?? (() => {}),
    debug: logger.debug ?? (() => {}),
  }
  /** @type {Set<any>} */
  const clients = new Set()
  /** @type {Map<string, any>} */
  const picks = new Map()
  let heartbeat = null

  /** @param {any} client @param {any} frame */
  function send(client, frame) {
    if (client.closed === true) return
    // 1 is WebSocket.OPEN; a closing socket must not throw into the caller.
    if (client.connection.readyState !== 1) return
    client.connection.send(encodeFrame(frame))
  }

  /** @param {any} frame */
  function broadcast(frame) {
    for (const client of clients) if (client.authed) send(client, frame)
    if (typeof onBroadcast === 'function') {
      try {
        onBroadcast(frame)
      } catch {
        // An external subscriber's failure must not disrupt WS fan-out.
      }
    }
  }

  /** @param {string} type @param {any} record @param {number} seq */
  function broadcastEvent(type, record, seq) {
    broadcast({ t: 'anno.event', seq, type, record: toWire(record) })
  }

  /**
   * @param {import('ws').WebSocket} connection
   * @param {import('node:http').IncomingMessage} request
   */
  function onConnection(connection, request) {
    const client = {
      connection,
      authed: false,
      closed: false,
      clientId: '',
      remote: request?.socket?.remoteAddress ?? '',
      helloDeadline: setTimeout(() => {
        if (!client.authed) connection.close(CLOSE_PROTOCOL, 'hello timeout')
      }, HELLO_TIMEOUT_MS),
    }
    client.helloDeadline.unref?.()
    clients.add(client)

    // `isAlive` is bridge state, not a ws property: the heartbeat clears it and
    // a pong restores it, which is the standard liveness check for `ws`.
    connection.isAlive = true
    connection.on('pong', () => {
      connection.isAlive = true
    })
    connection.on('message', (data) => {
      // The per-request guard below answers a store failure on the socket. This
      // is the net under it: DSH exits the whole host on an unhandled rejection,
      // so nothing a frame triggers may be left to reject into the void.
      onMessage(client, data.toString()).catch((error) => {
        log.warn(`annotations: message handler failed: ${describeError(error)}`)
      })
    })
    connection.on('close', () => {
      clearTimeout(client.helloDeadline)
      client.closed = true
      clients.delete(client)
    })
    connection.on('error', (error) => {
      log.warn(`annotations: socket error: ${describeError(error)}`)
      clearTimeout(client.helloDeadline)
      client.closed = true
      clients.delete(client)
    })
  }

  /**
   * @param {any} client
   * @param {string} text
   */
  async function onMessage(client, text) {
    const parsed = parseClientFrame(text)
    if (!parsed.ok) {
      reject(client, parsed.reason)
      return
    }
    const frame = parsed.frame

    if (frame.t === 'hello') {
      if (!tokenMatches(frame.token, token)) {
        client.connection.close(CLOSE_FORBIDDEN, 'bad token')
        return
      }
      // D15: the accepted versions are a window, not one number, so a client
      // left behind by a slow store review keeps working after a wire change.
      if (!protocolInRange(frame.version)) {
        send(client, {
          t: 'error',
          code: 'protocol-version',
          message: `host speaks protocols ${MIN_PROTOCOL_VERSION}..${PROTOCOL_VERSION}, client sent ${String(frame.version)}`,
        })
        client.connection.close(CLOSE_PROTOCOL, 'protocol version')
        return
      }
      client.authed = true
      client.clientId = typeof frame.clientId === 'string' ? frame.clientId : ''
      clearTimeout(client.helloDeadline)
      send(client, {
        t: 'hello.ok',
        version: PROTOCOL_VERSION,
        minProtocol: MIN_PROTOCOL_VERSION,
        wsPath: WS_PATH,
        openCount: store.count((record) => record.state === 'open'),
        activeSessions: [],
        caps: CAPS,
      })
      log.debug(`annotations: client ${client.clientId || '(anon)'} connected`)
      return
    }

    if (!client.authed) {
      reject(client, 'hello required before any other frame')
      client.connection.close(CLOSE_UNAUTHORIZED, 'hello required')
      return
    }

    switch (frame.t) {
      case 'ping':
        send(client, { t: 'pong' })
        return
      case 'anno.create':
        await guarded(client, frame, onCreate)
        return
      case 'anno.query':
        await guarded(client, frame, onQuery)
        return
      case 'anno.mutate':
        await guarded(client, frame, onMutate)
        return
      case 'pick.result':
        onPickResult(frame)
        return
      default:
        reject(client, `unhandled frame ${frame.t}`)
    }
  }

  /**
   * Run one store-backed request so that its failure is answered, not thrown.
   * A write can reject for reasons the host cannot fix (full disk, a file some
   * editor or scanner holds open), and the extension keeps the annotation in
   * its outbox until it is acked — so the honest answer is an error frame that
   * names the request, after which the socket and the host carry on.
   * @param {any} client
   * @param {any} frame
   * @param {(client: any, frame: any) => Promise<void>} handler
   */
  async function guarded(client, frame, handler) {
    try {
      await handler(client, frame)
    } catch (error) {
      log.warn(`annotations: ${frame.t} failed for ${client.clientId || '(anon)'}: ${describeError(error)}`)
      send(client, { t: 'error', code: 'store', message: describeError(error), reqId: frame.reqId })
    }
  }

  /** @param {any} client @param {string} reason */
  function reject(client, reason) {
    send(client, { t: 'error', code: 'protocol', message: reason })
  }

  /**
   * @param {any} client
   * @param {any} frame
   */
  async function createRecord(rawRecord, imageOpts = {}) {
    const draft = rawRecord && typeof rawRecord === 'object' ? { ...rawRecord } : {}
    if (typeof draft.id !== 'string' || draft.id === '') draft.id = newAnnotationId()
    const record = normalizeRecord(draft)
    const existing = store.get(record.id)
    if (existing !== undefined) {
      return { record: toWire(existing), seq: store.seq, state: existing.state, duplicate: true }
    }

    if (typeof imageOpts.targetImageB64 === 'string' && saveImage !== undefined) {
      try {
        const ref = await saveImage({
          data: Buffer.from(imageOpts.targetImageB64, 'base64'),
          mediaType: imageMediaType(imageOpts.targetImageMime),
          name: `${record.id}.png`,
        })
        await store.setImage(record.id, ref)
        record.host = { image: ref }
      } catch (error) {
        // A rejected crop must not cost the user their comment.
        log.warn(`annotations: crop rejected for ${record.id}: ${describeError(error)}`)
      }
    }

    const seq = await store.put(record)
    broadcastEvent('created', record, seq)
    // A routed annotation is also handed to the Web Client's queue; a delivery
    // failure must not fail the annotation itself.
    if (onCreated !== undefined) {
      try {
        await onCreated(record)
      } catch (error) {
        log.warn(`annotations: routed delivery failed for ${record.id}: ${describeError(error)}`)
      }
    }
    void store.maybeCompact().catch(() => {})
    return { record: toWire(store.get(record.id) ?? record), seq, state: record.state, duplicate: false }
  }

  async function onCreate(client, frame) {
    const result = await createRecord(frame.record, {
      targetImageB64: frame.targetImageB64,
      targetImageMime: frame.targetImageMime,
    })
    send(client, { t: 'anno.ack', reqId: frame.reqId, id: result.record.id, seq: result.seq, state: result.state })
  }

  /**
   * @param {any} client
   * @param {any} frame
   */
  function queryRecords(rawUrl) {
    const url = typeof rawUrl === 'string' ? rawUrl : ''
    const all = store.list({ status: 'all', limit: LIMITS.listLimit })
    const records = url === '' ? all : all.filter((record) => sameDocument(record, url))
    return records.map(toWire)
  }

  async function onQuery(client, frame) {
    const records = queryRecords(frame.url)
    send(client, {
      t: 'anno.query.ok',
      reqId: frame.reqId,
      records,
      openCount: records.filter((record) => record.state === 'open').length,
    })
  }

  /**
   * @param {any} client
   * @param {any} frame
   */
  async function mutateRecord(frame) {
    const current = store.get(frame.id)
    if (current === undefined) {
      return { ok: false, code: 'not-found', error: `no annotation ${frame.id}` }
    }
    if (frame.action === 'delete') {
      await store.delete(frame.id)
      broadcastEvent('deleted', { ...current, id: frame.id }, store.seq)
      return { ok: true, id: frame.id, seq: store.seq, state: 'deleted' }
    }
    /** @type {Record<string, any>} */
    const patch = { updatedAt: new Date().toISOString() }
    switch (frame.action) {
      case 'resolve':
        patch.state = 'resolved'
        patch.resolution = {
          by: 'user',
          note: typeof frame.note === 'string' ? frame.note : '',
          resolvedAt: Date.now(),
        }
        break
      case 'wont_fix':
        patch.state = 'wont_fix'
        patch.resolution = {
          by: 'user',
          note: typeof frame.note === 'string' ? frame.note : '',
          resolvedAt: Date.now(),
        }
        break
      case 'reopen':
        patch.state = 'open'
        patch.resolution = null
        break
      case 'edit':
        // The wire validator bounds the comment first; this is the second
        // gate for the webview RPC, which calls `mutateRecord` directly.
        if (typeof frame.comment !== 'string' || frame.comment.length > LIMITS.commentChars) {
          return {
            ok: false,
            code: 'protocol',
            error: `edit requires a comment of at most ${LIMITS.commentChars} characters`,
          }
        }
        patch.comment = frame.comment
        break
      default:
        return { ok: false, code: 'protocol', error: `unknown mutate action ${String(frame.action)}` }
    }
    const updated = await store.patch(frame.id, patch)
    broadcastEvent('updated', updated, store.seq)
    return { ok: true, id: frame.id, seq: store.seq, state: updated?.state }
  }

  async function onMutate(client, frame) {
    const result = await mutateRecord(frame)
    if (!result.ok) {
      if (result.code === 'not-found') send(client, { t: 'error', code: 'not-found', message: result.error })
      else reject(client, result.error)
      return
    }
    send(client, { t: 'anno.ack', reqId: frame.reqId, id: result.id, seq: result.seq, state: result.state })
  }

  /** @param {any} frame */
  function onPickResult(frame) {
    const pending = picks.get(frame.pickId)
    if (pending === undefined) {
      log.debug(`annotations: ignoring stale pick ${frame.pickId}`)
      return
    }
    clearTimeout(pending.timer)
    picks.delete(frame.pickId)
    // Dismiss the pick banner on every other connected surface (host, other
    // webviews, or browser extensions) immediately once one surface answers.
    broadcast({ t: 'pick.cancel', pickId: frame.pickId })
    if (frame.ok === true) pending.resolve({ ok: true, record: frame.record })
    else pending.resolve({ ok: false, reason: typeof frame.reason === 'string' ? frame.reason : 'cancelled' })
  }

  /**
   * Ask the browser for one annotation and wait for the answer.
   * @param {{ mode?: string, prompt: string, timeoutMs?: number, sessionId?: string, signal?: AbortSignal }} request
   * @returns {Promise<{ ok: true, record: any } | { ok: false, reason: string }>}
   */
  function requestPick({ mode, prompt, timeoutMs, sessionId, signal }) {
    const authed = [...clients].filter((client) => client.authed)
    if (authed.length === 0 && hasExternalClients?.() !== true) {
      return Promise.reject(new Error('no browser connected: open Firefox/Zen with the dsh-marker extension'))
    }
    if (signal?.aborted === true) return Promise.reject(new Error('cancelled'))
    const pickId = newPickId()
    const budget = Math.max(1_000, Math.min(Number(timeoutMs) || PICK_TIMEOUT_MS, 15 * 60_000))

    return new Promise((resolve, reject) => {
      const settle = (result) => {
        cleanup()
        resolve(result)
      }
      const fail = (error) => {
        cleanup()
        reject(error)
      }
      const timer = setTimeout(() => {
        broadcast({ t: 'pick.cancel', pickId })
        settle({ ok: false, reason: 'timeout' })
      }, budget)
      timer.unref?.()
      const onAbort = () => {
        broadcast({ t: 'pick.cancel', pickId })
        fail(new Error('cancelled'))
      }
      const cleanup = () => {
        // An abort settles the pick without going through `onPickResult`, so
        // the deadline must be disarmed here or it fires later and broadcasts
        // a second `pick.cancel` for a banner that is already gone.
        clearTimeout(timer)
        picks.delete(pickId)
        signal?.removeEventListener('abort', onAbort)
      }
      const meta = {
        pickId,
        mode: mode ?? 'auto',
        prompt,
        timeoutMs: budget,
        sessionId: sessionId ?? '',
      }
      picks.set(pickId, { resolve: settle, reject: fail, timer, meta })
      signal?.addEventListener('abort', onAbort, { once: true })
      broadcast({
        t: 'pick.request',
        pickId,
        mode: mode ?? 'auto',
        prompt,
        timeoutMs: budget,
        sessionId: sessionId ?? '',
      })
    })
  }

  /** Cancel every pending pick (profile unload). */
  function cancelAllPicks() {
    for (const [pickId, pending] of picks) {
      clearTimeout(pending.timer)
      broadcast({ t: 'pick.cancel', pickId })
      pending.resolve({ ok: false, reason: 'host shutting down' })
    }
    picks.clear()
  }

  /**
   * Register the HTTP health route and the websocket upgrade route.
   * @param {any} webServer
   * @returns {() => void} disposer
   */
  function attach(webServer) {
    // `noServer` keeps the HTTP layer owned by DSH: the upgrade route decides
    // which requests become websockets, and `ws` only frames the connection.
    // The payload limit is the protocol's: a frame the protocol would refuse
    // with an `error` frame must arrive, not die as 1009 on the framing layer.
    const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES })
    wss.on('connection', onConnection)

    const health = webServer.register({
      kind: 'exact',
      path: HEALTH_PATH,
      auth: 'anonymous',
      handler: (request, response) => {
        // Scheme negotiation: the host says which URL works, the browser does
        // not guess. `describeEndpoint` reads the serving socket, the listener
        // configuration, and the forwarding headers a TLS proxy sets.
        const endpoint = describeEndpoint({ request, webServer })
        const body = JSON.stringify({
          ok: true,
          version: PROTOCOL_VERSION,
          // D15: the accepted window and the caps, so a client can explain a
          // mismatch before it opens a socket at all.
          minProtocol: MIN_PROTOCOL_VERSION,
          caps: CAPS,
          // The locator's `instanceId` must equal this one: it is how the
          // extension drops a stale answer, or an origin another process has
          // since taken over, instead of connecting to the wrong host.
          instanceId: typeof instanceId === 'string' ? instanceId : null,
          secure: endpoint.secure,
          wsUrl: endpoint.wsUrl,
          wsPath: WS_PATH,
          openCount: store.count((record) => record.state === 'open'),
          clients: [...clients].filter((client) => client.authed).length,
        })
        response.writeHead(200, {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
          'access-control-allow-origin': '*',
          'access-control-allow-headers': 'content-type',
        })
        response.end(request.method === 'HEAD' ? undefined : body)
      },
    })

    // The upgrade route is scheme-independent on purpose: `handleUpgrade` only
    // needs the raw socket, and on a TLS listener that socket is already the
    // decrypted stream. Nothing here may read `x-forwarded-*` or the request's
    // origin to decide whether to accept the connection — a proxy that
    // terminates TLS is invisible to the handshake, and the token is the only
    // admission check. DSH 0.3 puts its own Origin fence in front of this
    // handler; `extgate.js` admits the route past it so that stays true.
    const upgrade = webServer.registerUpgrade({
      path: WS_PATH,
      auth: 'anonymous',
      handler: (request, socket, head) => {
        wss.handleUpgrade(request, socket, head, (connection) => {
          wss.emit('connection', connection, request)
        })
      },
    })

    heartbeat = setInterval(() => {
      for (const client of clients) {
        if (!client.authed) continue
        if (client.connection.isAlive === false) {
          client.connection.terminate()
          continue
        }
        client.connection.isAlive = false
        client.connection.ping()
      }
    }, PING_INTERVAL_MS)
    heartbeat.unref?.()

    return () => {
      clearInterval(heartbeat)
      heartbeat = null
      cancelAllPicks()
      for (const client of clients) client.connection.close(1001, 'host shutting down')
      clients.clear()
      wss.close()
      health()
      upgrade()
    }
  }

  return {
    attach,
    broadcast,
    /** `broadcast` for one record change: the same fan-out, with the host-only fields stripped. */
    broadcastEvent,
    createRecord,
    queryRecords,
    mutateRecord,
    submitPickResult: onPickResult,
    activePicks: () => [...picks.values()].map((entry) => ({ ...entry.meta })),
    requestPick,
    cancelAllPicks,
    stats() {
      return { clients: [...clients].filter((client) => client.authed).length, picks: picks.size }
    },
  }
}

/** @param {any} record */
function toWire(record) {
  if (!record) return record
  const { host: _host, ...wire } = record
  return wire
}

/** @param {unknown} mime */
function imageMediaType(mime) {
  return mime === 'image/jpeg' || mime === 'image/webp' ? mime : 'image/png'
}
