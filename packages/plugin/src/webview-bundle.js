// GENERATED FILE — do not edit. Source: packages/extension/manifest.json + content scripts
// Regenerate with: pnpm run sync-webview-bundle

// ── src/shared/protocol.global.js ──
// GENERATED FILE — do not edit. Source: packages/protocol/src/index.js
// Regenerate with: pnpm run sync-protocol
(function () {
'use strict'
/**
 * `@dsh-marker/protocol` — the single source of truth for the wire format
 * shared by the DSH host plugin and the Firefox/Zen extension.
 *
 * Deliberately one dependency-free file: `scripts/sync-protocol.mjs` copies it
 * verbatim into the plugin and the extension, so nothing has to bundle, build,
 * or resolve a workspace package at runtime.
 */

// ── constants ───────────────────────────────────────────────────────────────

/** Bumped whenever a frame or record shape changes incompatibly. */
const PROTOCOL_VERSION = 1

/**
 * The oldest protocol version this build still speaks (D15).
 *
 * A host accepts a client whose `hello.version` lies in
 * `MIN_PROTOCOL_VERSION..PROTOCOL_VERSION`; a client accepts a host whose
 * advertised window can receive the version the client offers. The window
 * spans at least the previous protocol version, and shrinking it is an
 * announced decision, never a side effect of a release — a store review that
 * takes days must not turn into an outage for every installed half.
 */
const MIN_PROTOCOL_VERSION = 1

/**
 * Whether `version` is a protocol this build can put on the wire, checked
 * against the window a peer advertised (`min..max`). Called with defaults it
 * is the host-side check on a client's `hello.version`.
 * @param {unknown} version
 * @param {number} [min]
 * @param {number} [max]
 */
function protocolInRange(version, min = MIN_PROTOCOL_VERSION, max = PROTOCOL_VERSION) {
  if (!Number.isInteger(version) || !Number.isInteger(min) || !Number.isInteger(max)) return false
  return version >= min && version <= max
}

/**
 * Whether a peer that advertises `version` (its newest) with `minProtocol`
 * (its oldest) can receive this build's own `PROTOCOL_VERSION` — the offer
 * every client actually sends, so no version is picked inside the window.
 * A peer that does not advertise a floor is a pre-window build and speaks
 * exactly its version.
 * @param {unknown} version
 * @param {unknown} [minProtocol]
 */
function protocolCompatibleWith(version, minProtocol = version) {
  if (!Number.isInteger(version) || !Number.isInteger(minProtocol)) return false
  return minProtocol <= PROTOCOL_VERSION && PROTOCOL_VERSION <= version
}

/** Exact websocket path registered on the DSH host webserver. */
const WS_PATH = '/ext/anno'

/** Health/discovery endpoint served next to the socket. */
const HEALTH_PATH = '/ext/anno/health'

/**
 * Flat, newest-first Session catalog backing the overlay's target picker.
 *
 * The picker answers "which conversation does this annotation belong to?", so
 * the list is ordered by activity and never grouped by workspace.
 */
const SESSIONS_PATH = '/ext/anno/sessions'

/**
 * Online session creation for the overlay's "new session" target.
 *
 * POST only, token-gated like the catalog. Creation is never queued: a session
 * that does not exist yet has no outbox entry to replay, so the route answers
 * or fails while the composer is still open.
 */
const SESSION_CREATE_PATH = '/ext/anno/session-create'

/**
 * One level of host directories for the same target's 新建工作区 mode
 * (M4.7b, D26). GET only, token-gated like the catalog; directories only,
 * symlinks skipped, bounded. An older host has no route here and the
 * extension falls back to its anchors, so nothing about this is negotiated:
 * no frame or record shape changes and `PROTOCOL_VERSION` does not move.
 */
const DIRS_PATH = '/ext/anno/dirs'

/**
 * Durable hand-off from the extension to the Web Client: mentions waiting to be
 * appended to one Session's composer. Same-origin only — the GUI is the page
 * this Host serves, and it never sees the extension's bridge token.
 */
const QUEUE_PATH = '/ext/anno/queue'

/** Acknowledged queue entries are removed here; POST `{ids}`. */
const QUEUE_ACK_PATH = '/ext/anno/queue/ack'

/**
 * The page's push channel: one server-sent event stream per Web Client, telling
 * a mounted Session that something it may own just changed. Same-origin only.
 *
 * It carries a *nudge*, never the data — the queue above stays the authority,
 * so a missed event costs a slower delivery rather than a lost one.
 */
const EVENTS_PATH = '/ext/anno/events'

/**
 * The Session the Web Client is showing, reported by that Client so the Host
 * can answer "where does an annotation go by default?". Same-origin only, for
 * the same reason the queue is: the GUI is this Host's own page.
 */
const FOCUS_PATH = '/ext/anno/focus'

/**
 * One annotation read back for display, by id — the Web Client's chip hover
 * card. Same-origin only; a cross-site page has no business reading what the
 * user marked.
 */
const ITEM_PATH = '/ext/anno/item'

/** The screenshot that belongs to one annotation; `?id=` names it. Same-origin only. */
const IMAGE_PATH = '/ext/anno/image'

/** Bridge token file name, relative to `$DSH_HOME`. */
const TOKEN_FILE = 'ext-bridge-token'

// ── discovery ───────────────────────────────────────────────────────────────
//
// A host whose port the launcher chose (`--port 0`, DSH Desktop) has to say
// where it is. Two addresses-only artifacts do that, and neither may ever
// carry the token: the token answers "whether", these answer "where".

/**
 * The name a host publishes so a client can tell a DSH bridge from whatever
 * else happens to answer on the same port.
 */
const DISCOVERY_APP = 'dsh-marker'

/**
 * Where a host publishes its current origin on a fixed loopback port. `GET`
 * only and anonymous by design: it returns an address, never the token.
 */
const LOCATE_PATH = '/ext/anno/locate'

/**
 * Locator ports, tried in order. They sit above the default webserver port and
 * below every OS ephemeral range, so the OS is unlikely to hand one out; three
 * of them survive one being taken by an unrelated process or a second host.
 */
const LOCATE_PORTS = [30810, 30811, 30812]

/** The locator binds IPv4 loopback only, never the host's configured address. */
const LOCATE_HOST = '127.0.0.1'

/**
 * Endpoint record: the address a host last bound to, written on every start so
 * a human, a script, or a popup file import can read it. Address only — the
 * token has exactly one home, {@link TOKEN_FILE}.
 */
const ENDPOINT_FILE = 'ext-bridge-endpoint.json'

/** A per-process host id, 16 lowercase hex characters. */
const INSTANCE_ID = /^[0-9a-f]{16}$/

/**
 * Whether a value could be a host's `instanceId`.
 *
 * It ties a locator answer to the health answer for the same host, so a stale
 * answer — or a different process reusing an origin — is dropped rather than
 * connected to.
 * @param {unknown} value
 */
function isInstanceId(value) {
  return typeof value === 'string' && INSTANCE_ID.test(value)
}

/** The extension must say hello within this window or the socket is closed. */
const HELLO_TIMEOUT_MS = 5_000

/** Server-side ping cadence; the client answers with `pong`. */
const PING_INTERVAL_MS = 25_000

/** Default budget for an agent-initiated pick. */
const PICK_TIMEOUT_MS = 120_000

/** Movement below this many CSS pixels still counts as a click, not a drag. */
const MAX_CLICK_MOVEMENT_PX = 6

/** Anchor modalities, in the order the UI cycles through them. */
const ANCHOR_KINDS = ['selection', 'element', 'region']

/** Annotation lifecycle states. */
const STATES = ['open', 'resolved', 'wont_fix']

/** Who produced the annotation. */
const SOURCES = ['user', 'agent']

/** Optional intent tags offered by the composer. */
const INTENTS = ['bug', 'change', 'question', 'reference']

/** Upper bounds enforced on both sides. */
const LIMITS = {
  commentChars: 20_000,
  noteChars: 8_000,
  urlChars: 8_192,
  titleChars: 1_024,
  selectorChars: 4_096,
  excerptChars: 2_000,
  outerHtmlChars: 4_096,
  quoteChars: 4_000,
  /** Context either side of a selection quote; the overlay sends 32 each. */
  quoteContextChars: 64,
  imageBase64Chars: 32 * 1024 * 1024,
  /**
   * Whole frame, in characters, on top of the per-field bounds: two
   * screenshots at the per-image cap plus a mebibyte for the record and
   * JSON escaping. A frame above it is refused with an `error` frame, so the
   * transport must accept at least this much (see `MAX_PAYLOAD_BYTES`) or it
   * drops the socket before the protocol can answer.
   */
  frameChars: 2 * 32 * 1024 * 1024 + 1024 * 1024,
  listLimit: 200,
  sessionsLimit: 100,
  /** Chip label carried by a routed mention; presentation only, never identity. */
  labelChars: 200,
  /** Absolute workspace directory path in a session-create request body. */
  workspacePathChars: 1_024,
  /** Workspace title in a session-create request body. */
  workspaceTitleChars: 200,
  /** Whole session-create request body, far below any parser's limits. */
  createBodyChars: 4_096,
  /** Directory entries one /ext/anno/dirs answer may carry. */
  fsEntries: 500,
}

/**
 * Bytes the websocket transport must accept for one frame (`ws` `maxPayload`).
 *
 * `ws` counts bytes and closes the socket with 1009 above its limit; the
 * protocol counts characters and answers with an `error` frame. So the
 * transport sits above `LIMITS.frameChars` rather than at it: the base64
 * screenshots are ASCII at one byte per character, and the record — the only
 * part UTF-8 can inflate, up to three bytes per code unit — fits in the second
 * half many times over. A frame the protocol refuses is thus never one the
 * socket drops first; only a frame no conformant client sends reaches 1009.
 */
const MAX_PAYLOAD_BYTES = LIMITS.frameChars * 2

/** Session-create workspace modes, in the order the picker offers them. */
const SESSION_CREATE_MODES = ['default', 'existing', 'new']

/**
 * Validate one session-create request body.
 *
 * @param {unknown} body
 * @returns {string[]} human-readable violations; empty means usable
 */
function validateSessionCreateRequest(body) {
  if (!isPlainObject(body)) return ['body must be a JSON object']
  /** @type {string[]} */
  const errors = []
  if (!SESSION_CREATE_MODES.includes(body.mode)) {
    return [`mode must be one of ${SESSION_CREATE_MODES.join('|')}`]
  }
  if (body.mode === 'existing') {
    if (!isString(body.workspaceId) || body.workspaceId.length === 0) {
      errors.push('workspaceId is required when mode is existing')
    } else if (body.workspaceId.length > 200) {
      errors.push('workspaceId exceeds 200 characters')
    }
  }
  if (body.mode === 'new') {
    const path = body.path
    if (!isString(path) || path.length === 0) errors.push('path is required when mode is new')
    else errors.push(...pathShapeErrors(path))
  }
  if (body.title !== undefined) {
    if (!isString(body.title)) errors.push('title must be a string')
    else if (body.title.trim().length === 0) errors.push('title must not be blank')
    else if (body.title.length > LIMITS.workspaceTitleChars) {
      errors.push(`title exceeds ${LIMITS.workspaceTitleChars} characters`)
    }
  }
  return errors
}

/**
 * The host-side path rules every accepting route shares: the host resolves a
 * path against its own filesystem, so a relative path would silently land
 * wherever the process happens to run.
 * @param {string} path
 * @returns {string[]}
 */
function pathShapeErrors(path) {
  const errors = []
  if (path.length > LIMITS.workspacePathChars) {
    errors.push(`path exceeds ${LIMITS.workspacePathChars} characters`)
  }
  if (!path.startsWith('/') && !path.startsWith('\\') && !/^[A-Za-z]:[\\/]/.test(path)) {
    errors.push('path must be absolute')
  }
  if (path.includes('\0')) errors.push('path must not contain null bytes')
  return errors
}

/**
 * Validate the `path` query value of one `/ext/anno/dirs` request. An absent
 * or empty value is valid: it asks for the roots view (home plus drive
 * roots) rather than a directory.
 * @param {unknown} value
 * @returns {string[]} human-readable violations; empty means usable
 */
function validateDirsPath(value) {
  if (value === undefined || value === null || value === '') return []
  if (!isString(value)) return ['path must be a string']
  return pathShapeErrors(value)
}

/** Every frame a client may send to the host. */
const CLIENT_FRAMES = ['hello', 'ping', 'anno.create', 'anno.query', 'anno.mutate', 'pick.result']

/** Every frame the host may send to a client. */
const SERVER_FRAMES = [
  'hello.ok',
  'pong',
  'anno.ack',
  'anno.query.ok',
  'anno.event',
  'pick.request',
  'pick.cancel',
  'error',
]

/** `anno.ack.state`: a record state, or `deleted` from a delete. */
const ACK_STATES = [...STATES, 'deleted']

/** `anno.event.type`, in the store's vocabulary. */
const EVENT_TYPES = ['created', 'updated', 'deleted']

// ── model ───────────────────────────────────────────────────────────────────

const ID_PATTERN = /^an-\d{8}-[0-9a-f]{6}$/
const HEX = '0123456789abcdef'

/** @param {number} n */
function pad(n) {
  return String(n).padStart(2, '0')
}

/**
 * Allocate an annotation id: `an-<yyyymmdd>-<6 hex>`.
 * @param {Date} [now]
 * @param {(max: number) => number} [random] injected for deterministic tests
 */
function newAnnotationId(now = new Date(), random = Math.random) {
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
  let tail = ''
  for (let index = 0; index < 6; index += 1) tail += HEX[Math.floor(random() * 16) % 16]
  return `an-${stamp}-${tail}`
}

/** Allocate a pick id (`pk-<6 hex>`). */
function newPickId(random = Math.random) {
  let tail = ''
  for (let index = 0; index < 6; index += 1) tail += HEX[Math.floor(random() * 16) % 16]
  return `pk-${tail}`
}

/** @param {unknown} value */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** @param {unknown} value */
function isRect(value) {
  if (!isPlainObject(value)) return false
  return ['x', 'y', 'w', 'h'].every((key) => typeof value[key] === 'number' && Number.isFinite(value[key]))
}

/** @param {unknown} value */
function isString(value) {
  return typeof value === 'string'
}

/** @param {unknown} value */
function isAnnotationId(value) {
  return isString(value) && ID_PATTERN.test(value)
}

/**
 * Record a violation when a string field runs past its bound. Non-strings are
 * left to the type checks, so one field reports one problem.
 * @param {string[]} errors
 * @param {string} field
 * @param {unknown} value
 * @param {number} max
 */
function boundedString(errors, field, value, max) {
  if (isString(value) && value.length > max) errors.push(`${field} exceeds ${max} characters`)
}

/**
 * Validate one anchor and return human-readable violations.
 *
 * The text bounds are the ones the overlay already cuts to; a frame that
 * ignores them is refused here rather than stored, so the host never holds a
 * selector or excerpt larger than its own limit.
 * @param {unknown} anchor
 * @param {string} [path]
 * @returns {string[]}
 */
function validateAnchor(anchor, path = 'anchor') {
  /** @type {string[]} */
  const errors = []
  if (!isPlainObject(anchor)) return [`${path} must be an object`]
  if (!ANCHOR_KINDS.includes(anchor.kind)) {
    return [`${path}.kind must be one of ${ANCHOR_KINDS.join('|')}`]
  }
  if (anchor.kind !== 'region' && !isRect(anchor.rect)) {
    errors.push(`${path}.rect must be {x,y,w,h} numbers`)
  }
  if (anchor.kind === 'selection') {
    const quote = anchor.quote
    if (!isPlainObject(quote)) errors.push(`${path}.quote must be an object`)
    else {
      if (!isString(quote.exact) || quote.exact.length === 0)
        errors.push(`${path}.quote.exact must be a non-empty string`)
      else boundedString(errors, `${path}.quote.exact`, quote.exact, LIMITS.quoteChars)
      if (!isString(quote.prefix)) errors.push(`${path}.quote.prefix must be a string`)
      else boundedString(errors, `${path}.quote.prefix`, quote.prefix, LIMITS.quoteContextChars)
      if (!isString(quote.suffix)) errors.push(`${path}.quote.suffix must be a string`)
      else boundedString(errors, `${path}.quote.suffix`, quote.suffix, LIMITS.quoteContextChars)
    }
    if (isPlainObject(anchor.domRange)) {
      boundedString(errors, `${path}.domRange.blockSelector`, anchor.domRange.blockSelector, LIMITS.selectorChars)
    }
  } else if (anchor.kind === 'element') {
    const selectors = anchor.selectors
    if (!isPlainObject(selectors)) errors.push(`${path}.selectors must be an object`)
    else {
      if (!isString(selectors.cssPath) && !isString(selectors.xpath) && !isString(selectors.stable)) {
        errors.push(`${path}.selectors needs at least one of stable|cssPath|xpath`)
      }
      for (const key of ['stable', 'cssPath', 'xpath']) {
        boundedString(errors, `${path}.selectors.${key}`, selectors[key], LIMITS.selectorChars)
      }
    }
    const fingerprint = anchor.fingerprint
    if (!isPlainObject(fingerprint)) errors.push(`${path}.fingerprint must be an object`)
    else {
      boundedString(errors, `${path}.fingerprint.textExcerpt`, fingerprint.textExcerpt, LIMITS.excerptChars)
      boundedString(errors, `${path}.fingerprint.outerHtmlPreview`, fingerprint.outerHtmlPreview, LIMITS.outerHtmlChars)
    }
  } else {
    if (!isRect(anchor.pageRect)) errors.push(`${path}.pageRect must be {x,y,w,h} numbers`)
    if (!isRect(anchor.viewportRect)) errors.push(`${path}.viewportRect must be {x,y,w,h} numbers`)
    if (isPlainObject(anchor.anchorElement)) {
      boundedString(errors, `${path}.anchorElement.selector`, anchor.anchorElement.selector, LIMITS.selectorChars)
    }
    if (anchor.intersectingElements !== undefined && !Array.isArray(anchor.intersectingElements)) {
      errors.push(`${path}.intersectingElements must be an array when present`)
    } else if (Array.isArray(anchor.intersectingElements)) {
      anchor.intersectingElements.forEach((entry, index) => {
        if (!isPlainObject(entry)) return
        boundedString(errors, `${path}.intersectingElements[${index}].selector`, entry.selector, LIMITS.selectorChars)
        boundedString(
          errors,
          `${path}.intersectingElements[${index}].textExcerpt`,
          entry.textExcerpt,
          LIMITS.excerptChars,
        )
      })
    }
  }
  return errors
}

/**
 * Validate the click-time snapshot: what the page looked like at the instant
 * the user marked it, which is the only thing a later reader may rely on.
 * @param {unknown} snapshot
 * @param {string} [path]
 * @returns {string[]}
 */
function validateSnapshot(snapshot, path = 'snapshot') {
  if (!isPlainObject(snapshot)) return [`${path} must be an object`]
  const errors = []
  if (!isString(snapshot.at) || Number.isNaN(Date.parse(snapshot.at))) {
    errors.push(`${path}.at must be an ISO timestamp`)
  }
  if (!isRect(snapshot.rect)) errors.push(`${path}.rect must be {x,y,w,h} numbers`)
  const viewport = snapshot.viewport
  if (!isPlainObject(viewport)) errors.push(`${path}.viewport must be an object`)
  else {
    for (const key of ['width', 'height']) {
      if (typeof viewport[key] !== 'number' || !Number.isFinite(viewport[key])) {
        errors.push(`${path}.viewport.${key} must be a number`)
      }
    }
  }
  return errors
}

/**
 * Validate a whole record as it crosses the wire.
 * @param {unknown} record
 * @returns {string[]}
 */
function validateRecord(record) {
  /** @type {string[]} */
  const errors = []
  if (!isPlainObject(record)) return ['record must be an object']
  if (!isAnnotationId(record.id)) errors.push('record.id must match an-<yyyymmdd>-<6 hex>')
  if (!isString(record.url) || record.url.length === 0) errors.push('record.url must be a non-empty string')
  else if (record.url.length > LIMITS.urlChars) errors.push(`record.url exceeds ${LIMITS.urlChars} characters`)
  if (!isString(record.comment)) errors.push('record.comment must be a string')
  else if (record.comment.length > LIMITS.commentChars) {
    errors.push(`record.comment exceeds ${LIMITS.commentChars} characters`)
  }
  if (record.intent !== undefined && !INTENTS.includes(record.intent)) {
    errors.push(`record.intent must be one of ${INTENTS.join('|')}`)
  }
  if (!STATES.includes(record.state)) errors.push(`record.state must be one of ${STATES.join('|')}`)
  errors.push(...validateAnchor(record.anchor))
  if (record.snapshot !== undefined) errors.push(...validateSnapshot(record.snapshot))
  const routing = record.routing
  if (!isPlainObject(routing)) errors.push('record.routing must be an object')
  else if (!SOURCES.includes(routing.source)) errors.push(`record.routing.source must be one of ${SOURCES.join('|')}`)
  if (isPlainObject(routing) && routing.label !== undefined) {
    if (!isString(routing.label) || routing.label.length > LIMITS.labelChars) {
      errors.push(`record.routing.label must be a string of at most ${LIMITS.labelChars} characters`)
    }
  }
  if (!isString(record.createdAt) || Number.isNaN(Date.parse(record.createdAt))) {
    errors.push('record.createdAt must be an ISO timestamp')
  }
  return errors
}

/**
 * Fill the fields a client may omit. Never mutates the input.
 * @param {Record<string, any>} input
 * @param {{ now?: () => Date }} [clock]
 */
function normalizeRecord(input, clock = { now: () => new Date() }) {
  const now = (clock.now ?? (() => new Date()))().toISOString()
  const url = String(input.url ?? '')
  let origin = ''
  let pathname = ''
  try {
    const parsed = new URL(url)
    // Only http(s) documents carry a routable origin; opaque schemes
    // (`about:`, `file:`, `data:`) keep their raw URL and nothing else.
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      origin = parsed.origin
      pathname = parsed.pathname
    }
  } catch {
    // A restricted page has no parseable URL; the raw value still routes it.
  }
  const crops = isPlainObject(input.crops) ? input.crops : {}
  const routing = isPlainObject(input.routing) ? input.routing : {}
  const snapshot = normalizeSnapshot(input.snapshot)
  return {
    id: input.id,
    url,
    origin,
    pathname,
    title: String(input.title ?? '').slice(0, LIMITS.titleChars),
    anchor: input.anchor,
    comment: String(input.comment ?? '').slice(0, LIMITS.commentChars),
    ...(input.intent === undefined ? {} : { intent: input.intent }),
    ...(snapshot === undefined ? {} : { snapshot }),
    crops: {
      ...(isString(crops.target) ? { target: crops.target } : {}),
      ...(isString(crops.viewport) ? { viewport: crops.viewport } : {}),
    },
    ...(isPlainObject(input.pageContext) ? { pageContext: input.pageContext } : {}),
    routing: {
      source: SOURCES.includes(routing.source) ? routing.source : 'user',
      ...(isString(routing.sessionId) ? { sessionId: routing.sessionId } : {}),
      ...(isString(routing.workspaceHint) ? { workspaceHint: routing.workspaceHint } : {}),
      ...(isString(routing.label) ? { label: routing.label.slice(0, LIMITS.labelChars) } : {}),
    },
    state: STATES.includes(input.state) ? input.state : 'open',
    createdAt: isString(input.createdAt) ? input.createdAt : now,
    updatedAt: now,
  }
}

/**
 * Keep the click-time snapshot that arrived on the wire, minus anything the
 * reader could not render: it is a frozen fact, never recomputed, so a field it
 * does not carry cannot be filled in later.
 * @param {unknown} value
 */
function normalizeSnapshot(value) {
  if (!isPlainObject(value) || !isRect(value.rect)) return undefined
  if (!isString(value.at) || Number.isNaN(Date.parse(value.at))) return undefined
  const viewport = isPlainObject(value.viewport) ? value.viewport : {}
  const number = (key) => (typeof viewport[key] === 'number' && Number.isFinite(viewport[key]) ? viewport[key] : 0)
  const scrollX = number('scrollX')
  const scrollY = number('scrollY')
  return {
    at: value.at,
    rect: value.rect,
    viewport: {
      width: number('width'),
      height: number('height'),
      dpr: number('dpr'),
      scrollX,
      scrollY,
    },
  }
}

/** @param {string} text @param {number} max */
function truncate(text, max) {
  const value = String(text ?? '')
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`
}

/**
 * Compact one-line preview used by `annotate_list` and the popup.
 * @param {Record<string, any>} record
 */
function describeAnchor(record) {
  const anchor = record.anchor
  if (!anchor || typeof anchor !== 'object') return 'unknown anchor'
  if (anchor.kind === 'selection') return `selection "${truncate(anchor.quote?.exact ?? '', 60)}"`
  if (anchor.kind === 'element') {
    const tag = anchor.fingerprint?.tag ?? 'element'
    const text = truncate(anchor.fingerprint?.textExcerpt ?? '', 40)
    return `element <${tag}>${text ? ` ${JSON.stringify(text)}` : ''}`
  }
  const page = anchor.pageRect ?? { x: 0, y: 0, w: 0, h: 0 }
  return `region ${Math.round(page.w)}x${Math.round(page.h)} at ${Math.round(page.x)},${Math.round(page.y)}`
}

// ── mentions ────────────────────────────────────────────────────────────────

/**
 * URI scheme of an annotation mention. The Web Client renders the Markdown
 * mention as one atomic chip, and the Host resolves it at `agent/pre-step`;
 * neither side ever trusts the label to carry identity.
 */
const ANNO_SCHEME = 'dsh-anno:'

/** Annotation ids are already URL-safe; anything else cannot be a mention. */
const ANNO_ID = /^[A-Za-z0-9_-]+$/

/** @param {string} label */
function escapeMentionLabel(label) {
  return String(label).replace(/[\\[\]]/gu, (match) => `\\${match}`)
}

/** @param {string} label */
function unescapeMentionLabel(label) {
  return label.replace(/\\(.)/gu, '$1')
}

/**
 * Render the canonical mention for one annotation.
 *
 * The label is presentation only: it is what the chip shows and what the model
 * reads in place of the token, so it may be localized and may repeat.
 * @param {{ id: string, label: string }} reference
 * @returns escaped `@[label](dsh-anno:id)` mention, or `''` for an unusable id.
 */
function formatAnnoMention(reference) {
  const id = String(reference && reference.id)
  if (!ANNO_ID.test(id)) return ''
  const label = escapeMentionLabel(reference.label == null ? id : reference.label)
  return `@[${label}](${ANNO_SCHEME}${id})`
}

/**
 * One pattern for both mention forms: `@[label](dsh-anno:id)` and the bare
 * `dsh-anno:id` a paste leaves behind. Compiled once; `String.replace` with a
 * global pattern starts every call from `lastIndex` 0, so sharing it is safe.
 */
const MENTION_PATTERN =
  /@\[((?:\\.|[^\\\]\n])*)\]\((dsh-anno:([A-Za-z0-9_-]+))\)|(?<![(\w])(dsh-anno:([A-Za-z0-9_-]+))/gu

/**
 * Extract annotation mentions from one text value.
 *
 * Malformed mentions are left exactly as written: a user discussing the syntax
 * must not lose their text, and a broken token is not a reference. Bare URIs
 * are recognized too, because pasted text drops the Markdown brackets.
 * @param {string} text
 * @returns {{ text: string, references: { id: string, label: string }[] }} readable
 * text with `@label` in place of each token, plus the references in appearance order.
 */
function parseAnnoText(text) {
  const references = []
  const source = String(text ?? '')
  const rendered = source.replace(MENTION_PATTERN, (match, rawLabel, _markdownUri, markdownId, _bareUri, bareId) => {
    const id = markdownId ?? bareId
    /* istanbul ignore next -- the two-alternative regex always captures exactly one id. */
    if (id === undefined) return match
    const label = rawLabel === undefined ? id : unescapeMentionLabel(rawLabel)
    references.push({ id, label })
    return `@${label}`
  })
  return { text: rendered, references }
}

// ── frames ──────────────────────────────────────────────────────────────────

/** @param {unknown} value @param {number} [max] */
function optionalString(value, max = 200) {
  if (value === undefined) return true
  return typeof value === 'string' && value.length <= max
}

/**
 * A string when present, with no bound of its own: for host-authored text
 * (a pick prompt, an error message) the frame budget is the only limit.
 * @param {unknown} value
 */
function optionalText(value) {
  return value === undefined || isString(value)
}

/** @param {unknown} value */
function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

/** @param {unknown} value */
function optionalNumber(value) {
  return value === undefined || isFiniteNumber(value)
}

/**
 * The least the extension needs to keep a record it is shown: an object with
 * a string id. The record rules are the host's to enforce when it stores.
 * @param {unknown} record
 */
function isWireRecord(record) {
  return isPlainObject(record) && isString(record.id)
}

/** @param {unknown} value */
function optionalBase64(value) {
  if (value === undefined) return true
  return typeof value === 'string' && value.length > 0 && value.length <= LIMITS.imageBase64Chars
}

/**
 * One decoder for every frame on the byte path: `decode()` without `stream`
 * keeps no state between calls. Created on first use rather than at module
 * scope, so the classic build can be evaluated where `TextDecoder` is absent
 * (a content script only ever hands over text).
 */
let decoder = null

/** @param {Uint8Array} bytes */
function decodeUtf8(bytes) {
  decoder ??= new TextDecoder()
  return decoder.decode(bytes)
}

/**
 * Parse text (or an already-decoded value) into a client frame.
 * @param {string | Uint8Array | unknown} raw
 * @returns {{ ok: true, frame: Record<string, any> } | { ok: false, reason: string }}
 */
function parseClientFrame(raw) {
  let value = raw
  if (typeof raw === 'string' || raw instanceof Uint8Array) {
    const text = typeof raw === 'string' ? raw : decodeUtf8(raw)
    if (text.length > LIMITS.frameChars) return { ok: false, reason: 'frame exceeds the size budget' }
    try {
      value = JSON.parse(text)
    } catch {
      return { ok: false, reason: 'frame is not valid JSON' }
    }
  }
  if (!isPlainObject(value)) return { ok: false, reason: 'frame must be a JSON object' }
  const type = value.t
  if (typeof type !== 'string' || !CLIENT_FRAMES.includes(type)) {
    return { ok: false, reason: `unknown client frame type ${JSON.stringify(type)}` }
  }
  if (!optionalString(value.reqId, 120)) return { ok: false, reason: 'reqId must be a short string' }

  switch (type) {
    case 'hello':
      if (typeof value.token !== 'string' || value.token.length === 0) {
        return { ok: false, reason: 'hello.token is required' }
      }
      if (typeof value.version !== 'number') return { ok: false, reason: 'hello.version must be a number' }
      return { ok: true, frame: value }
    case 'ping':
      return { ok: true, frame: value }
    case 'anno.create': {
      const errors = validateRecord(value.record)
      if (errors.length > 0) return { ok: false, reason: errors.join('; ') }
      if (!optionalBase64(value.targetImageB64))
        return { ok: false, reason: 'targetImageB64 is not a bounded base64 string' }
      if (!optionalBase64(value.viewportImageB64)) {
        return { ok: false, reason: 'viewportImageB64 is not a bounded base64 string' }
      }
      return { ok: true, frame: value }
    }
    case 'anno.query':
      if (!optionalString(value.url, LIMITS.urlChars)) return { ok: false, reason: 'url filter must be a string' }
      if (value.state !== undefined && value.state !== 'all' && !STATES.includes(value.state)) {
        return { ok: false, reason: `state must be one of ${STATES.join('|')}|all` }
      }
      return { ok: true, frame: value }
    case 'anno.mutate': {
      // Only a stored id can be mutated, and every stored id passed
      // `validateRecord`; anything else is a protocol error, not a miss.
      if (!isAnnotationId(value.id)) {
        return { ok: false, reason: 'anno.mutate.id must match an-<yyyymmdd>-<6 hex>' }
      }
      const actions = ['resolve', 'wont_fix', 'reopen', 'delete', 'edit']
      if (!actions.includes(value.action))
        return { ok: false, reason: `anno.mutate.action must be one of ${actions.join('|')}` }
      if (!optionalString(value.note, LIMITS.noteChars)) return { ok: false, reason: 'note must be a bounded string' }
      // Unlike `note`, the comment is what an edit writes, so it is required.
      if (
        value.action === 'edit' &&
        (typeof value.comment !== 'string' || value.comment.length > LIMITS.commentChars)
      ) {
        return { ok: false, reason: 'edit requires a bounded comment' }
      }
      return { ok: true, frame: value }
    }
    case 'pick.result': {
      if (typeof value.pickId !== 'string') return { ok: false, reason: 'pick.result.pickId is required' }
      if (typeof value.ok !== 'boolean') return { ok: false, reason: 'pick.result.ok must be a boolean' }
      if (value.ok) {
        const errors = validateRecord(value.record)
        if (errors.length > 0) return { ok: false, reason: errors.join('; ') }
      } else if (!optionalString(value.reason, 400)) {
        return { ok: false, reason: 'pick.result.reason must be a short string' }
      }
      return { ok: true, frame: value }
    }
    default:
      return { ok: false, reason: `unhandled client frame ${type}` }
  }
}

/**
 * Parse a host frame. The extension uses this to reject a compromised or
 * stale host instead of trusting whatever arrives on the socket, so the
 * payload is checked the way a client frame is: the fields the extension
 * branches on, and the same whole-frame budget.
 *
 * Only shape, never the record rules: the host lists whatever it stored —
 * including records written by an older build — and refusing the whole
 * snapshot over one of them would blank every badge on the page.
 * @param {string | Uint8Array | unknown} raw
 * @returns {{ ok: true, frame: Record<string, any> } | { ok: false, reason: string }}
 */
function parseServerFrame(raw) {
  let value = raw
  if (typeof raw === 'string' || raw instanceof Uint8Array) {
    const text = typeof raw === 'string' ? raw : decodeUtf8(raw)
    if (text.length > LIMITS.frameChars) return { ok: false, reason: 'frame exceeds the size budget' }
    try {
      value = JSON.parse(text)
    } catch {
      return { ok: false, reason: 'frame is not valid JSON' }
    }
  }
  if (!isPlainObject(value)) return { ok: false, reason: 'frame must be a JSON object' }
  if (typeof value.t !== 'string' || !SERVER_FRAMES.includes(value.t)) {
    return { ok: false, reason: `unknown server frame type ${JSON.stringify(value.t)}` }
  }
  if (!optionalString(value.reqId, 120)) return { ok: false, reason: 'reqId must be a short string' }

  switch (value.t) {
    case 'hello.ok':
      if (!Number.isInteger(value.version)) return { ok: false, reason: 'hello.ok.version must be an integer' }
      if (value.minProtocol !== undefined && !Number.isInteger(value.minProtocol)) {
        return { ok: false, reason: 'hello.ok.minProtocol must be an integer' }
      }
      if (!optionalNumber(value.openCount)) return { ok: false, reason: 'hello.ok.openCount must be a number' }
      if (!optionalString(value.wsPath)) return { ok: false, reason: 'hello.ok.wsPath must be a string' }
      if (value.caps !== undefined && !isPlainObject(value.caps)) {
        return { ok: false, reason: 'hello.ok.caps must be an object' }
      }
      if (value.activeSessions !== undefined && !Array.isArray(value.activeSessions)) {
        return { ok: false, reason: 'hello.ok.activeSessions must be an array' }
      }
      return { ok: true, frame: value }
    case 'pong':
      return { ok: true, frame: value }
    case 'anno.ack':
      if (!isAnnotationId(value.id)) return { ok: false, reason: 'anno.ack.id must match an-<yyyymmdd>-<6 hex>' }
      if (!isFiniteNumber(value.seq)) return { ok: false, reason: 'anno.ack.seq must be a number' }
      if (!ACK_STATES.includes(value.state)) {
        return { ok: false, reason: `anno.ack.state must be one of ${ACK_STATES.join('|')}` }
      }
      return { ok: true, frame: value }
    case 'anno.query.ok':
      if (!Array.isArray(value.records)) return { ok: false, reason: 'anno.query.ok.records must be an array' }
      if (value.records.length > LIMITS.listLimit) {
        return { ok: false, reason: `anno.query.ok.records exceeds the list limit of ${LIMITS.listLimit}` }
      }
      if (!value.records.every(isWireRecord))
        return { ok: false, reason: 'anno.query.ok.records must be objects with an id' }
      if (!optionalNumber(value.openCount)) {
        return { ok: false, reason: 'anno.query.ok.openCount must be a number' }
      }
      return { ok: true, frame: value }
    case 'anno.event':
      if (!EVENT_TYPES.includes(value.type)) {
        return { ok: false, reason: `anno.event.type must be one of ${EVENT_TYPES.join('|')}` }
      }
      if (!isFiniteNumber(value.seq)) return { ok: false, reason: 'anno.event.seq must be a number' }
      if (!isWireRecord(value.record)) return { ok: false, reason: 'anno.event.record must be an object with an id' }
      return { ok: true, frame: value }
    case 'pick.request':
    case 'pick.cancel':
      if (typeof value.pickId !== 'string' || value.pickId === '' || value.pickId.length > 120) {
        return { ok: false, reason: `${value.t}.pickId must be a short non-empty string` }
      }
      if (value.t === 'pick.cancel') return { ok: true, frame: value }
      if (![value.mode, value.prompt, value.sessionId].every(optionalText)) {
        return { ok: false, reason: 'pick.request mode, prompt and sessionId must be strings' }
      }
      if (!optionalNumber(value.timeoutMs)) return { ok: false, reason: 'pick.request.timeoutMs must be a number' }
      return { ok: true, frame: value }
    default:
      // `error`: the socket layer shows `code` and `message` when present.
      if (!optionalText(value.code) || !optionalText(value.message)) {
        return { ok: false, reason: 'error code and message must be strings' }
      }
      return { ok: true, frame: value }
  }
}

/** Encode a frame for the wire. */
function encodeFrame(frame) {
  return JSON.stringify(frame)
}

/**
 * Two URLs point at the same document when only query and hash differ.
 * @param {{ url?: string }} record
 * @param {string} url
 */
function sameDocument(record, url) {
  if (!record || typeof record.url !== 'string' || typeof url !== 'string') return false
  if (record.url === url) return true
  try {
    const left = new URL(record.url)
    const right = new URL(url)
    return left.origin === right.origin && left.pathname === right.pathname
  } catch {
    return false
  }
}

globalThis.__DSH_PROTOCOL__ = { PROTOCOL_VERSION, MIN_PROTOCOL_VERSION, protocolInRange, protocolCompatibleWith, WS_PATH, HEALTH_PATH, SESSIONS_PATH, SESSION_CREATE_PATH, DIRS_PATH, QUEUE_PATH, QUEUE_ACK_PATH, EVENTS_PATH, FOCUS_PATH, ITEM_PATH, IMAGE_PATH, TOKEN_FILE, DISCOVERY_APP, LOCATE_PATH, LOCATE_PORTS, LOCATE_HOST, ENDPOINT_FILE, isInstanceId, HELLO_TIMEOUT_MS, PING_INTERVAL_MS, PICK_TIMEOUT_MS, MAX_CLICK_MOVEMENT_PX, ANCHOR_KINDS, STATES, SOURCES, INTENTS, LIMITS, MAX_PAYLOAD_BYTES, SESSION_CREATE_MODES, validateSessionCreateRequest, validateDirsPath, CLIENT_FRAMES, SERVER_FRAMES, newAnnotationId, newPickId, isPlainObject, isRect, validateAnchor, validateSnapshot, validateRecord, normalizeRecord, truncate, describeAnchor, ANNO_SCHEME, formatAnnoMention, parseAnnoText, parseClientFrame, parseServerFrame, encodeFrame, sameDocument }
})()

// ── src/content/anchor.js ──
/**
 * dsh-marker content script 1/4 — anchor extraction.
 *
 * Turns what the user pointed at (a text selection, an element, a marquee
 * region) into the exact anchor shapes `@dsh-marker/protocol` validates, plus
 * the page facts the host attaches to every record.
 *
 * Loaded as a classic script, after `shared/protocol.global.js` (which
 * publishes `globalThis.__DSH_PROTOCOL__`) and before the other content
 * scripts. Everything it exposes lives on the shared isolated-world namespace
 * `globalThis.__DSH_ANNO__`; nothing here touches the page's own JS.
 */
;(function installAnchor(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})

  // `scripting.executeScript` may inject these files a second time when the
  // manifest-declared content script has not answered yet, so installing twice
  // must be a no-op rather than a second set of listeners.
  if (ns.anchor) return

  // The generated classic build of the protocol; never duplicate its numbers.
  const P = global.__DSH_PROTOCOL__
  if (!P) return

  const HOST_ID = 'dsh-anno-root'
  const LIMITS = P.LIMITS
  const NODE_FILTER = global.NodeFilter || { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 }
  const MAX_TEXT_NODES = 20_000
  const MAX_INDEX_CHARS = 400_000
  const MAX_INDEX_NODES = 10_000
  const MAX_ATTRIBUTES = 8
  /**
   * Upper bound on the line boxes `markLineRects` reports for one text mark, so
   * a paragraph-sized mark cannot grow the line-box list the capture object
   * carries in memory (it is never written to the record) without limit. This is
   * a payload cap, not a paint budget: the overlay culls the lines outside the
   * viewport before it draws them.
   */
  const MAX_MARK_LINES = 240

  /** Elements whose text never belongs to an anchor or a highlight. */
  const SKIP_TEXT_PARENTS = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'TEMPLATE',
    'IFRAME',
    'OBJECT',
    'EMBED',
    'CANVAS',
    'TEXTAREA',
    'SELECT',
    'OPTION',
    'HEAD',
    'TITLE',
    'META',
    'LINK',
  ])

  /** Tags that are never an annotation target on their own. */
  const SKIP_TARGET_TAGS = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'TITLE', 'HEAD', 'NOSCRIPT', 'TEMPLATE'])

  /** Values of `display` that mean "keep climbing, the real target is outside". */
  const INLINE_DISPLAY = /^(inline|inline-block|inline-flex|inline-grid|contents)$/

  const ns_geom = {}

  // ── small helpers ──────────────────────────────────────────────────────────

  function round1(value) {
    const number = Number(value)
    if (!Number.isFinite(number)) return 0
    return Math.round(number * 10) / 10
  }

  function normalizeWs(value) {
    return String(value == null ? '' : value)
      .replace(/\s+/g, ' ')
      .trim()
  }

  /** Drop empty/undefined keys so anchors stay small on the wire. */
  function compact(object) {
    const out = {}
    for (const key of Object.keys(object)) {
      const value = object[key]
      if (value === undefined || value === null) continue
      if (typeof value === 'string' && value === '') continue
      out[key] = value
    }
    return out
  }

  // ── geometry: everything on the wire is a plain {x,y,w,h} ──────────────────

  function rectOf(box) {
    if (!box) return { x: 0, y: 0, w: 0, h: 0 }
    return {
      x: Number(box.left ?? box.x ?? 0),
      y: Number(box.top ?? box.y ?? 0),
      w: Number(box.width ?? box.w ?? 0),
      h: Number(box.height ?? box.h ?? 0),
    }
  }

  function roundRect(rect) {
    return { x: round1(rect.x), y: round1(rect.y), w: round1(rect.w), h: round1(rect.h) }
  }

  function areaOf(rect) {
    return Math.max(0, rect.w) * Math.max(0, rect.h)
  }

  function unionRects(rects) {
    let minX = Number.POSITIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY
    let maxX = Number.NEGATIVE_INFINITY
    let maxY = Number.NEGATIVE_INFINITY
    for (const rect of rects || []) {
      if (!rect || !Number.isFinite(rect.x) || !Number.isFinite(rect.y)) continue
      if (rect.w <= 0 && rect.h <= 0) continue
      minX = Math.min(minX, rect.x)
      minY = Math.min(minY, rect.y)
      maxX = Math.max(maxX, rect.x + rect.w)
      maxY = Math.max(maxY, rect.y + rect.h)
    }
    if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
  }

  function intersection(left, right) {
    const x = Math.max(left.x, right.x)
    const y = Math.max(left.y, right.y)
    const right2 = Math.min(left.x + left.w, right.x + right.w)
    const bottom = Math.min(left.y + left.h, right.y + right.h)
    return { x, y, w: Math.max(0, right2 - x), h: Math.max(0, bottom - y) }
  }

  /** Reject NaNs and negative sizes coming from reversed drags. */
  function normalizeRect(rect) {
    if (!rect) return null
    const x = Number(rect.x)
    const y = Number(rect.y)
    const w = Number(rect.w)
    const h = Number(rect.h)
    if (![x, y, w, h].every((value) => Number.isFinite(value))) return null
    return { x: Math.min(x, x + w), y: Math.min(y, y + h), w: Math.abs(w), h: Math.abs(h) }
  }

  function viewportToPage(rect) {
    return {
      x: rect.x + (Number(global.scrollX) || 0),
      y: rect.y + (Number(global.scrollY) || 0),
      w: rect.w,
      h: rect.h,
    }
  }

  function pageToViewport(rect) {
    return {
      x: rect.x - (Number(global.scrollX) || 0),
      y: rect.y - (Number(global.scrollY) || 0),
      w: rect.w,
      h: rect.h,
    }
  }

  /**
   * Client rects of a range, one per line box. Zero-area rects are collapsed
   * lines and would drag a union to the wrong corner. `limit` bounds the result
   * for callers that paint one node per line.
   */
  function rangeClientRects(range, limit) {
    if (!range) return []
    const rects = []
    const max = Number(limit) > 0 ? Math.trunc(Number(limit)) : Number.POSITIVE_INFINITY
    try {
      const list = typeof range.getClientRects === 'function' ? range.getClientRects() : null
      if (list) {
        for (let index = 0; index < list.length && rects.length < max; index += 1) {
          const box = list[index]
          if (box && (box.width > 0 || box.height > 0)) rects.push(rectOf(box))
        }
      }
    } catch {
      // A range whose endpoints were removed by the page: no lines to report.
    }
    return rects
  }

  function unionRangeRects(range) {
    if (!range) return { x: 0, y: 0, w: 0, h: 0 }
    const rects = rangeClientRects(range)
    if (rects.length === 0 && typeof range.getBoundingClientRect === 'function') {
      try {
        const box = range.getBoundingClientRect()
        if (box) rects.push(rectOf(box))
      } catch {
        // Callers fall back to the stored rect.
      }
    }
    return unionRects(rects)
  }

  /**
   * Line boxes a text mark is drawn with, in document coordinates.
   * `MAX_MARK_LINES` bounds the list this returns, which is the payload a
   * capture carries; the overlay's band painter culls the lines outside the
   * viewport when it paints, so the cap is not what keeps the overlay cheap. A
   * mark past the cap loses only its tail lines.
   */
  function markLineRects(range) {
    return rangeClientRects(range, MAX_MARK_LINES).map((line) => roundRect(viewportToPage(line)))
  }

  ns_geom.rectOf = rectOf
  ns_geom.rectOfRange = unionRangeRects
  ns_geom.markLineRects = markLineRects
  ns_geom.roundRect = roundRect
  ns_geom.areaOf = areaOf
  ns_geom.unionRects = unionRects
  ns_geom.intersection = intersection
  ns_geom.normalizeRect = normalizeRect
  ns_geom.viewportToPage = viewportToPage
  ns_geom.pageToViewport = pageToViewport

  // ── text traversal ─────────────────────────────────────────────────────────

  /**
   * Is this node part of our own annotation layer? The host and every
   * `<mark data-dsh-anno>` we insert must be invisible to extraction, or a
   * re-anchor would read its own highlight back as page content.
   */
  function isOurs(node) {
    if (!node) return false
    const element = node.nodeType === 1 ? node : node.parentElement
    if (!element) return false
    if (element.id === HOST_ID) return true
    try {
      return typeof element.closest === 'function' && element.closest('[data-dsh-anno]') !== null
    } catch {
      return false
    }
  }

  function isMark(node) {
    if (!node) return false
    const element = node.nodeType === 1 ? node : node.parentElement
    if (!element) return false
    try {
      return element.hasAttribute('data-dsh-anno')
    } catch {
      return false
    }
  }

  function acceptTextNode(node) {
    if (!node || !node.nodeValue) return NODE_FILTER.FILTER_SKIP
    const parent = node.parentElement
    if (!parent) return NODE_FILTER.FILTER_SKIP
    if (SKIP_TEXT_PARENTS.has(parent.nodeName)) return NODE_FILTER.FILTER_SKIP
    if (isOurs(parent)) return NODE_FILTER.FILTER_SKIP
    return NODE_FILTER.FILTER_ACCEPT
  }

  function walkTextNodes(root, document, visit) {
    if (!root || !document || typeof document.createTreeWalker !== 'function') return
    const walker = document.createTreeWalker(root, NODE_FILTER.SHOW_TEXT, acceptTextNode)
    let node = walker.nextNode()
    let guard = 0
    while (node) {
      guard += 1
      if (guard > MAX_TEXT_NODES) break
      visit(node)
      node = walker.nextNode()
    }
  }

  /** Text nodes the range actually covers, in document order. */
  function nodesInRange(range, scope) {
    const document = (scope && scope.ownerDocument) || global.document
    const root = scope || document.body || document.documentElement
    const result = []
    if (!range || !root) return result
    walkTextNodes(root, document, (node) => {
      let hit = false
      try {
        hit = range.intersectsNode(node)
      } catch {
        hit = false
      }
      if (hit) result.push(node)
    })
    return result
  }

  /**
   * The element the range's own common ancestor lives in — the smallest tree
   * that can contain every block the range touches, and cheap to compute.
   * @param {any} range
   */
  function scopeRootFor(range) {
    let node = null
    try {
      node = range.commonAncestorContainer
    } catch {
      node = null
    }
    const element = node ? (node.nodeType === 1 ? node : node.parentElement) : null
    return element || document.body || null
  }

  /**
   * Flatten a subtree into one string plus the offsets of every text node, so
   * quote/offset maths is a substring search instead of a DOM walk per probe.
   */
  function textIndexOf(root) {
    const document = (root && root.ownerDocument) || global.document
    const index = { root: root || null, text: '', entries: [], byNode: new Map(), truncated: false }
    if (!root || !document) return index
    walkTextNodes(root, document, (node) => {
      if (index.entries.length >= MAX_INDEX_NODES || index.text.length >= MAX_INDEX_CHARS) {
        index.truncated = true
        return
      }
      const value = node.nodeValue || ''
      const entry = { node, start: index.text.length, end: index.text.length + value.length }
      index.entries.push(entry)
      index.byNode.set(node, entry)
      index.text += value
    })
    return index
  }

  function offsetOf(index, node) {
    if (!index || !index.byNode) return -1
    const entry = index.byNode.get(node)
    return entry ? entry.start : -1
  }

  /**
   * Binary-search the text node that owns a flattened offset. A boundary offset
   * is ambiguous (it is both the end of one node and the start of the next);
   * both answers describe the same document position, so either is safe.
   */
  function entryForOffset(index, offset, forEnd) {
    const entries = index.entries
    let low = 0
    let high = entries.length - 1
    let position = -1
    while (low <= high) {
      const middle = (low + high) >> 1
      const entry = entries[middle]
      const startsBefore = forEnd ? entry.start < offset : entry.start <= offset
      if (startsBefore) {
        position = middle
        low = middle + 1
      } else {
        high = middle - 1
      }
    }
    if (position < 0) position = 0
    let entry = entries[position]
    if (offset > entry.end && position + 1 < entries.length) entry = entries[position + 1]
    return entry
  }

  function rangeFromOffsets(document, index, start, end) {
    if (!document || !index || !index.entries || index.entries.length === 0) return null
    if (!(end > start)) return null
    const first = entryForOffset(index, start, false)
    const last = entryForOffset(index, end, true)
    if (!first || !last) return null
    const firstLength = (first.node.nodeValue || '').length
    const lastLength = (last.node.nodeValue || '').length
    const startOffset = Math.max(0, Math.min(start - first.start, firstLength))
    const endOffset = Math.max(0, Math.min(end - last.start, lastLength))
    try {
      const range = document.createRange()
      range.setStart(first.node, startOffset)
      if (first === last) {
        if (endOffset <= startOffset) return null
        range.setEnd(first.node, endOffset)
      } else {
        range.setEnd(last.node, endOffset)
      }
      return range
    } catch {
      return null
    }
  }

  /** Child-index path such as `1/0/3`; the inverse of `nodeAtPath`. */
  function pathWithin(node, root) {
    const parts = []
    let current = node
    let guard = 0
    while (current && current !== root) {
      guard += 1
      if (guard > 64) return ''
      const parent = current.parentNode
      if (!parent) return ''
      let index = -1
      for (let child = 0; child < parent.childNodes.length; child += 1) {
        if (parent.childNodes[child] === current) {
          index = child
          break
        }
      }
      if (index < 0) return ''
      parts.unshift(String(index))
      current = parent
    }
    return current === root ? parts.join('/') : ''
  }

  function nodeAtPath(root, path) {
    if (!root) return null
    if (typeof path !== 'string' || path === '') return root
    const parts = path.split('/')
    let current = root
    for (const part of parts) {
      const index = Number(part)
      if (!Number.isInteger(index) || index < 0) return null
      if (!current || !current.childNodes || index >= current.childNodes.length) return null
      current = current.childNodes[index]
      if (!current) return null
    }
    return current
  }

  ns.text = {
    normalizeWs,
    isOurs,
    isMark,
    acceptTextNode,
    nodesInRange,
    indexOf: textIndexOf,
    offsetOf,
    rangeFromOffsets,
    pathWithin,
    nodeAtPath,
    // Shared with hydrator.js, which used to carry a byte-identical copy.
    clampOffset,
    MAX_INDEX_CHARS,
  }

  // ── selectors ──────────────────────────────────────────────────────────────

  function cssEscape(value) {
    const text = String(value)
    if (global.CSS && typeof global.CSS.escape === 'function') return global.CSS.escape(text)
    return text.replace(/[^a-zA-Z0-9_-]/g, (character) => `\\${character}`)
  }

  function cssString(value) {
    return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  }

  function xpathLiteral(value) {
    const text = String(value)
    if (text.indexOf('"') === -1) return `"${text}"`
    if (text.indexOf("'") === -1) return `'${text}'`
    // XPath 1.0 has no escapes: both quote kinds present needs concat().
    const chunks = text.split('"')
    const pieces = []
    for (let index = 0; index < chunks.length; index += 1) {
      if (index > 0) pieces.push("'\"'")
      if (chunks[index] !== '') pieces.push(`"${chunks[index]}"`)
    }
    return `concat(${pieces.join(', ')})`
  }

  function safeQuery(root, selector) {
    if (!root || typeof selector !== 'string' || selector === '') return null
    try {
      return root.querySelector(selector)
    } catch {
      return null
    }
  }

  function byXpath(document, expression) {
    if (!document || typeof expression !== 'string' || expression === '') return null
    try {
      const result = document.evaluate(
        expression,
        document,
        null,
        (global.XPathResult && global.XPathResult.FIRST_ORDERED_NODE_TYPE) || 9,
        null,
      )
      const node = result && result.singleNodeValue
      return node && node.nodeType === 1 ? node : null
    } catch {
      return null
    }
  }

  /** The selector is only a "stable" one if it resolves to exactly this element. */
  function uniqueSelector(candidate, element) {
    if (!candidate) return false
    try {
      const root = element.ownerDocument
      const found = root.querySelectorAll(candidate)
      return found.length === 1 && found[0] === element
    } catch {
      return false
    }
  }

  function classList(element) {
    const raw = element && typeof element.getAttribute === 'function' ? element.getAttribute('class') : ''
    return normalizeWs(raw)
      .split(' ')
      .filter((name) => name !== '' && name.length <= 40)
  }

  /**
   * A selector that survives a rebuild of the DOM around it: an id, or a
   * test-id/name/aria-label that is unique in the document. Deliberately
   * refuses positional paths — `cssPath` already covers those.
   *
   * Bounded like `cssPath` and `xpath`, because an id may be any length and
   * the host refuses a selector past `LIMITS.selectorChars`. Uniqueness is
   * decided on the whole selector before it is cut.
   */
  function stableSelector(element) {
    return P.truncate(uniqueStableSelector(element), LIMITS.selectorChars)
  }

  function uniqueStableSelector(element) {
    const tag = String(element.tagName || '').toLowerCase()
    if (element.id && /^[A-Za-z][\w:.-]*$/.test(element.id)) {
      const candidate = `#${cssEscape(element.id)}`
      if (uniqueSelector(candidate, element)) return candidate
    }
    const attributes = ['data-testid', 'data-test', 'data-qa', 'name', 'aria-label', 'role']
    for (const attribute of attributes) {
      const value = typeof element.getAttribute === 'function' ? element.getAttribute(attribute) : null
      if (!value || value.length > 120) continue
      const quoted = `[${attribute}="${cssString(value)}"]`
      const withTag = `${tag}${quoted}`
      if (uniqueSelector(withTag, element)) return withTag
      if (uniqueSelector(quoted, element)) return quoted
    }
    if (tag === 'a') {
      const href = typeof element.getAttribute === 'function' ? element.getAttribute('href') : null
      if (href && href.length <= 200) {
        const candidate = `a[href="${cssString(href)}"]`
        if (uniqueSelector(candidate, element)) return candidate
      }
    }
    return ''
  }

  /**
   * Positional CSS path from the document root, stopping early at a unique id
   * so ordinary pages do not produce 40-segment selectors.
   */
  function cssPath(element) {
    const document = element.ownerDocument
    const root = document.documentElement
    const parts = []
    let node = element
    let guard = 0
    while (node && node.nodeType === 1 && node !== root && guard < 40) {
      guard += 1
      if (node.id && /^[A-Za-z][\w:.-]*$/.test(node.id)) {
        const candidate = `#${cssEscape(node.id)}`
        if (uniqueSelector(candidate, node)) {
          parts.unshift(candidate)
          break
        }
      }
      const tag = String(node.tagName || '').toLowerCase()
      const parent = node.parentElement
      if (!parent) {
        parts.unshift(tag)
        break
      }
      let index = 0
      for (let child = 0; child < parent.children.length; child += 1) {
        const sibling = parent.children[child]
        if (sibling.tagName === node.tagName) {
          index += 1
          if (sibling === node) break
        }
      }
      parts.unshift(index > 0 ? `${tag}:nth-of-type(${index})` : tag)
      node = parent
    }
    return P.truncate(parts.join(' > '), LIMITS.selectorChars)
  }

  function xpath(element) {
    const document = element.ownerDocument
    const parts = []
    let node = element
    let guard = 0
    while (node && node.nodeType === 1 && guard < 40) {
      guard += 1
      if (node.id && node.id.indexOf('"') === -1 && node.id.indexOf("'") === -1) {
        parts.unshift(`//*[@id=${xpathLiteral(node.id)}]`)
        break
      }
      const tag = String(node.tagName || '').toLowerCase()
      let index = 1
      const parent = node.parentNode
      if (parent) {
        for (let child = 0; child < parent.childNodes.length; child += 1) {
          const sibling = parent.childNodes[child]
          if (sibling === node) break
          if (sibling.nodeType === 1 && sibling.tagName === node.tagName) index += 1
        }
      }
      parts.unshift(`${tag}[${index}]`)
      if (node === document.documentElement) break
      node = parent
    }
    return P.truncate(parts.join('/'), LIMITS.selectorChars)
  }

  // ── fingerprint + diagnostics ──────────────────────────────────────────────

  function textExcerptOf(element) {
    let text = ''
    try {
      text = typeof element.innerText === 'string' ? element.innerText : ''
    } catch {
      text = ''
    }
    if (!text) {
      try {
        text = element.textContent || ''
      } catch {
        text = ''
      }
    }
    return normalizeWs(text)
  }

  /** Cheap text for similarity scans: no layout, unlike `innerText`. */
  function cheapText(element) {
    try {
      return normalizeWs(element.textContent || '')
    } catch {
      return ''
    }
  }

  function attributesOf(element) {
    const out = {}
    const source = element.attributes || []
    for (let index = 0; index < source.length; index += 1) {
      const attribute = source[index]
      if (!attribute || !attribute.name) continue
      // Inline handlers are code, not identity. `value` may hold what the user
      // typed into a form (possibly a password), so it never leaves the page.
      if (/^on/i.test(attribute.name)) continue
      if (attribute.name === 'value') continue
      if (attribute.name === 'style' || attribute.name === 'srcset') continue
      const value = normalizeWs(attribute.value)
      if (value === '') continue
      out[attribute.name] = P.truncate(value, 200)
    }
    return out
  }

  /**
   * A shallow stand-in for `outerHTML`: the real subtree can be megabytes, and
   * the consumer only needs "which element was this, and what did it say".
   */
  function outerHtmlPreview(element, limit) {
    const tag = String(element.tagName || '').toLowerCase()
    const attributes = element.attributes || []
    const parts = []
    for (let index = 0; index < attributes.length && parts.length < MAX_ATTRIBUTES; index += 1) {
      const attribute = attributes[index]
      if (!attribute || !attribute.name) continue
      if (/^on/i.test(attribute.name)) continue
      if (attribute.name === 'value') continue
      parts.push(`${attribute.name}="${P.truncate(normalizeWs(attribute.value), 64)}"`)
    }
    const open = `<${tag}${parts.length ? ` ${parts.join(' ')}` : ''}>`
    const text = normalizeWs(cheapText(element))
    const body = text ? `${open}${P.truncate(text, 120)}</${tag}>` : open
    return P.truncate(body, limit)
  }

  const STYLE_KEYS = [
    'display',
    'position',
    'z-index',
    'visibility',
    'opacity',
    'color',
    'background-color',
    'font-size',
    'font-weight',
    'border-radius',
    'overflow',
  ]

  function pickStyles(element) {
    const out = {}
    let style = null
    try {
      style = global.getComputedStyle(element)
    } catch {
      style = null
    }
    if (!style) return out
    for (const key of STYLE_KEYS) {
      let value = ''
      try {
        value = style.getPropertyValue(key)
      } catch {
        value = ''
      }
      if (value) out[key] = P.truncate(normalizeWs(value), 80)
    }
    return out
  }

  function a11yRole(element) {
    const explicit = typeof element.getAttribute === 'function' ? element.getAttribute('role') : null
    if (explicit) return normalizeWs(explicit).split(' ')[0].slice(0, 40)
    const tag = String(element.tagName || '').toLowerCase()
    if (tag === 'a' || tag === 'area') return element.hasAttribute('href') ? 'link' : ''
    if (/^h[1-6]$/.test(tag)) return 'heading'
    if (tag === 'button' || tag === 'summary') return 'button'
    if (tag === 'select') return 'combobox'
    if (tag === 'textarea') return 'textbox'
    if (tag === 'img') return element.hasAttribute('alt') ? 'img' : ''
    if (tag === 'nav') return 'navigation'
    if (tag === 'main') return 'main'
    if (tag === 'aside') return 'complementary'
    if (tag === 'header') return 'banner'
    if (tag === 'footer') return 'contentinfo'
    if (tag === 'form') return 'form'
    if (tag === 'dialog') return 'dialog'
    if (tag === 'table') return 'table'
    if (tag === 'tr') return 'row'
    if (tag === 'td') return 'cell'
    if (tag === 'th') return 'columnheader'
    if (tag === 'ul' || tag === 'ol') return 'list'
    if (tag === 'li') return 'listitem'
    if (tag === 'p') return 'paragraph'
    if (tag === 'figure') return 'figure'
    if (tag === 'input') {
      const type = (element.getAttribute('type') || 'text').toLowerCase()
      if (type === 'checkbox') return 'checkbox'
      if (type === 'radio') return 'radio'
      if (type === 'range') return 'slider'
      if (type === 'search') return 'searchbox'
      if (type === 'submit' || type === 'button' || type === 'reset') return 'button'
      if (type === 'number') return 'spinbutton'
      return 'textbox'
    }
    return ''
  }

  /**
   * Which framework rendered this node, when it can be told.
   *
   * Firefox content scripts see Xray wrappers: expandos set by page scripts
   * (React's `_reactFiber$…`, Vue's `__vueParentComponent`) are hidden there, so
   * the page's own object is inspected instead. Absence is normal — this is a
   * hint for the agent, never a dependency.
   */
  function frameworkHint(element) {
    const candidates = [element]
    try {
      if (element.wrappedJSObject) candidates.push(element.wrappedJSObject)
    } catch {
      // Cross-compartment access can be refused; the Xray alone may still work.
    }
    for (const target of candidates) {
      let keys = []
      try {
        keys = Object.keys(target)
      } catch {
        keys = []
      }
      for (const key of keys) {
        if (key.startsWith('_reactFiber$') || key.startsWith('__reactFiber$')) return 'react'
        if (key.startsWith('_reactInternalInstance$') || key.startsWith('__reactInternalInstance$')) return 'react'
        if (key === '__vueParentComponent' || key === '__vue__') return 'vue'
        if (key === '__svelte_meta') return 'svelte'
      }
    }
    try {
      if (element.closest('[ng-version]')) return 'angular'
      const page = element.wrappedJSObject
      if (page && typeof page.ngContext === 'number') return 'angular'
    } catch {
      // No ancestor check available; no hint.
    }
    return ''
  }

  // ── element targeting ─────────────────────────────────────────────────────

  function displayOf(element) {
    try {
      const style = global.getComputedStyle(element)
      return style ? String(style.display || '').toLowerCase() : ''
    } catch {
      // Detached or in a display:none subtree: stop climbing rather than guess.
      return 'block'
    }
  }

  /**
   * Inline elements are wrappers around the thing the user means (`<span>`
   * inside `<button>`, `<strong>` inside `<p>`), so the target is the nearest
   * non-inline ancestor.
   */
  function promoteElement(element) {
    let node = element
    let guard = 0
    while (node && guard < 8) {
      guard += 1
      if (!INLINE_DISPLAY.test(displayOf(node))) break
      const parent = node.parentElement
      if (!parent || parent === document.body || parent === document.documentElement) break
      node = parent
    }
    return node
  }

  /** Elements that end the Tab walk: the page shell is never a subject. */
  function isShellElement(element) {
    const name = element.nodeName
    return name === 'BODY' || name === 'HTML'
  }

  /**
   * The element `level` parentElement steps above `element`, without ever
   * landing on the page shell. `0` is the element itself; a level that would
   * step onto `body`/`html` clamps at the last real ancestor, so Tabbing up a
   * deeply nested node simply stops growing at the outermost wrapper.
   * @param {Element|null} element
   * @param {number} level
   * @returns {Element|null}
   */
  function ancestorAt(element, level) {
    let node = element
    let remaining = Math.max(0, Math.trunc(Number(level) || 0))
    let guard = 0
    while (node && remaining > 0 && guard < 64) {
      guard += 1
      const parent = node.parentElement
      if (!parent || isShellElement(parent)) break
      node = parent
      remaining -= 1
    }
    return node
  }

  /**
   * How many parentElement steps `node` sits below `ancestor`; `-1` when the
   * two are not on one chain. The Tab expansion uses it to keep an expanded
   * outline stable while the pointer wanders inside it, and to find where a
   * new chain rejoins the old subject.
   * @param {Node|null} node
   * @param {Element|null} ancestor
   * @returns {number}
   */
  function stepsTo(node, ancestor) {
    if (!node || !ancestor) return -1
    let current = node
    let steps = 0
    let guard = 0
    while (current && guard < 64) {
      guard += 1
      if (current === ancestor) return steps
      current = current.parentElement
      steps += 1
    }
    return -1
  }

  /** Deepest meaningful element under a viewport point, overlay excluded. */
  function meaningfulAt(x, y) {
    if (!document) return null
    let stack = []
    try {
      stack = document.elementsFromPoint(x, y) || []
    } catch {
      stack = []
    }
    if (stack.length === 0) {
      try {
        const single = document.elementFromPoint ? document.elementFromPoint(x, y) : null
        if (single) stack = [single]
      } catch {
        stack = []
      }
    }
    for (const node of stack) {
      if (!node || node.nodeType !== 1) continue
      if (isOurs(node) || node.id === HOST_ID) continue
      if (SKIP_TARGET_TAGS.has(node.nodeName)) continue
      if (node === document.documentElement) continue
      // An Electron <webview> hosts its own injected marker; stop here so the
      // host layer yields to the guest instead of boxing the whole pane.
      if (String(node.nodeName || node.tagName || '').toUpperCase() === 'WEBVIEW') return null
      // The page background is not a target; a click there should do nothing.
      if (node === document.body) return null
      return promoteElement(node)
    }
    return null
  }

  /**
   * Caret position under a viewport point. Gecko has `caretPositionFromPoint`;
   * `caretRangeFromPoint` is the older spelling Chromium still uses. Returns
   * null when neither answers, so the caller can fall back to dropping the
   * selection outright.
   */
  function caretPosition(x, y) {
    if (!document) return null
    try {
      if (typeof document.caretPositionFromPoint === 'function') {
        const position = document.caretPositionFromPoint(x, y)
        if (position && position.offsetNode) {
          return { node: position.offsetNode, offset: Math.max(0, Math.trunc(Number(position.offset) || 0)) }
        }
      }
      if (typeof document.caretRangeFromPoint === 'function') {
        const range = document.caretRangeFromPoint(x, y)
        if (range && range.startContainer) {
          return { node: range.startContainer, offset: Math.max(0, Math.trunc(Number(range.startOffset) || 0)) }
        }
      }
    } catch {
      // A detached document or a native-shadow retarget: no caret to report.
    }
    return null
  }

  /** `<tag.class · W×H>` chip text for the hover highlight. */
  function chipLabel(element, rect) {
    const tag = String(element.tagName || '').toLowerCase()
    const classes = classList(element)
      .slice(0, 2)
      .map((name) => `.${name}`)
      .join('')
    const size = `${Math.max(0, Math.round(rect.w))}×${Math.max(0, Math.round(rect.h))}`
    return P.truncate(`${tag}${classes} · ${size}`, 64)
  }

  // ── the three anchor builders ──────────────────────────────────────────────

  /**
   * Nearest non-inline container around a range endpoint: the block that owns
   * the selected text, used as the scope for domRange and quote matching.
   */
  function blockFor(node) {
    let element = node ? (node.nodeType === 1 ? node : node.parentElement) : null
    if (!element) return document.body || null
    let guard = 0
    while (element && element !== document.body && element !== document.documentElement && guard < 30) {
      guard += 1
      if (!INLINE_DISPLAY.test(displayOf(element))) return element
      element = element.parentElement
    }
    return element || document.body || null
  }

  /**
   * The scope a multi-block selection is anchored to: the nearest non-inline
   * element that contains both of its endpoint text nodes. A selection that
   * spans paragraphs is one gesture over all of them, so its quote, paths,
   * text position and geometry must cover the same whole span — anchoring it to
   * the start block alone would silently drop every later paragraph.
   * @param {any} first @param {any} last
   */
  function commonBlockFor(first, last) {
    const ancestors = new Set()
    for (let node = first; node; node = node.parentNode) {
      if (node.nodeType === 1) ancestors.add(node)
    }
    let shared = null
    for (let node = last; node; node = node.parentNode) {
      if (node.nodeType === 1 && ancestors.has(node)) {
        shared = node
        break
      }
    }
    return blockFor(shared)
  }

  function clampOffset(offset, node) {
    const length = node && node.nodeValue ? node.nodeValue.length : 0
    const value = Number(offset)
    if (!Number.isFinite(value)) return 0
    return Math.max(0, Math.min(Math.trunc(value), length))
  }

  /**
   * Selection anchor. `rect` is in document coordinates (the validator requires
   * it), while the composer's crop rect is kept in viewport pixels separately.
   * The anchor is scoped to the nearest non-inline container that holds the
   * whole selection: one gesture over several paragraphs is one annotation that
   * carries all of them, and the quote, the paths, the text position and the
   * geometry all describe the same span.
   */
  function selectionState(selection) {
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null
    const range = selection.getRangeAt(0)
    if (!range) return null
    let text = ''
    try {
      text = String(range.toString() || '')
    } catch {
      text = ''
    }
    if (text.trim() === '') return null

    // The walk must see every block the range touches, so it is rooted at the
    // range's common ancestor — the start block alone would hide the rest.
    const nodes = nodesInRange(range, scopeRootFor(range))
    if (nodes.length === 0) return null
    const first = nodes[0]
    const last = nodes[nodes.length - 1]
    const block = commonBlockFor(first, last)
    if (!block) return null
    // A range endpoint that sits on an element boundary is not inside a text
    // node, so the first/last text node it touches is fully selected.
    const startOffset = first === range.startContainer ? clampOffset(range.startOffset, first) : 0
    const endOffset = last === range.endContainer ? clampOffset(range.endOffset, last) : (last.nodeValue || '').length
    const startPath = pathWithin(first, block)
    const endPath = pathWithin(last, block)
    if (!startPath || !endPath) return null

    const index = textIndexOf(block)
    const blockStart = offsetOf(index, first)
    const blockEnd = offsetOf(index, last)
    if (blockStart < 0 || blockEnd < 0) return null
    const startPosition = blockStart + startOffset
    const endPosition = blockEnd + endOffset
    const quoteText = index.text.slice(startPosition, endPosition) || text
    // No ellipsis: `exact` is what the hydrator searches for.
    const exact = quoteText.slice(0, LIMITS.quoteChars)
    if (exact.trim() === '') return null

    // The quote, the dom paths and the text position all describe the same
    // span as the geometry: the clamped range runs from the first to the last
    // covered text node, which for a cross-block selection is the whole
    // gesture, and never text the quote does not mention.
    let geometryRange = range
    try {
      const owner = block.ownerDocument || global.document
      if (owner && typeof owner.createRange === 'function') {
        const clamped = owner.createRange()
        clamped.setStart(first, startOffset)
        clamped.setEnd(last, endOffset)
        geometryRange = clamped
      }
    } catch {
      // Without a usable range constructor the raw range stands in: the
      // geometry may overhang the block, the anchor still holds.
    }
    let viewportRect = unionRangeRects(geometryRange)
    if (viewportRect.w === 0 && viewportRect.h === 0) viewportRect = rectOf(block.getBoundingClientRect())
    // The line boxes are what the overlay paints over the marked words: the
    // composer takes focus, and with it the browser's own selection highlight,
    // so without them the user could not see what the annotation is about.
    const lineRects = markLineRects(geometryRange)

    const anchor = {
      kind: 'selection',
      quote: {
        exact,
        prefix: index.text.slice(Math.max(0, startPosition - 32), startPosition),
        suffix: index.text.slice(endPosition, endPosition + 32),
      },
      domRange: {
        blockSelector: cssPath(block),
        startPath,
        startOffset,
        endPath,
        endOffset,
      },
      textPosition: { start: startPosition, end: endPosition },
      rect: roundRect(viewportToPage(viewportRect)),
    }
    return { anchor, viewportRect, lineRects, live: { kind: 'range', range: geometryRange } }
  }

  /** Element anchor: selectors, a fingerprint for re-finding it, diagnostics. */
  function elementState(element) {
    if (!element || element.nodeType !== 1) return null
    const viewportRect = rectOf(element.getBoundingClientRect())
    const selectors = {}
    const stable = stableSelector(element)
    if (stable) selectors.stable = stable
    const path = cssPath(element)
    if (path) selectors.cssPath = path
    const xp = xpath(element)
    if (xp) selectors.xpath = xp
    if (!selectors.stable && !selectors.cssPath && !selectors.xpath) return null

    const hint = frameworkHint(element)
    const anchor = {
      kind: 'element',
      selectors,
      fingerprint: {
        tag: String(element.tagName || '').toLowerCase(),
        textExcerpt: P.truncate(textExcerptOf(element), Math.min(LIMITS.excerptChars, 200)),
        attrs: attributesOf(element),
        outerHtmlPreview: outerHtmlPreview(element, Math.min(LIMITS.outerHtmlChars, 500)),
      },
      diagnostics: compact({
        computedStyles: pickStyles(element),
        a11yRole: a11yRole(element),
        frameworkHint: hint,
      }),
      rect: roundRect(viewportToPage(viewportRect)),
    }
    return { anchor, viewportRect, live: { kind: 'element', element } }
  }

  function gridPoints(rect, steps) {
    const points = []
    for (let row = 0; row < steps; row += 1) {
      for (let column = 0; column < steps; column += 1) {
        points.push({
          x: rect.x + ((column + 0.5) * rect.w) / steps,
          y: rect.y + ((row + 0.5) * rect.h) / steps,
        })
      }
    }
    return points
  }

  /**
   * Sample a 4×4 grid instead of scanning every element on the page: the stack
   * at each point already contains the region's ancestors, and the sampling
   * cost is constant regardless of document size.
   */
  function intersectingElementsOf(viewportRect) {
    const found = new Map()
    const regionArea = areaOf(viewportRect)
    if (regionArea <= 0) return []
    for (const point of gridPoints(viewportRect, 4)) {
      let stack = []
      try {
        stack = document.elementsFromPoint(point.x, point.y) || []
      } catch {
        stack = []
      }
      for (const element of stack) {
        if (!element || element.nodeType !== 1) continue
        if (isOurs(element) || element.id === HOST_ID) continue
        // The document shell always intersects, so it says nothing about what
        // the user boxed.
        if (element === document.documentElement || element === document.body) continue
        if (found.has(element)) continue
        const rect = rectOf(element.getBoundingClientRect())
        const ratio = areaOf(intersection(rect, viewportRect)) / regionArea
        if (ratio <= 0.02) continue
        found.set(element, ratio)
      }
    }
    return (
      [...found.entries()]
        .sort((left, right) => right[1] - left[1])
        // Three is enough to describe a region; a longer list is payload, not context.
        .slice(0, 3)
        .map(([element, ratio]) => {
          const text = cheapText(element)
          return compact({
            tag: String(element.tagName || '').toLowerCase(),
            selector: cssPath(element),
            // Page frameworks inline their state as text; quoting it back to the
            // model is noise the user cannot recognise.
            textExcerpt: text && !looksLikePayload(text) ? P.truncate(text, Math.min(LIMITS.excerptChars, 80)) : '',
            intersectionRatio: Math.round(ratio * 100) / 100,
          })
        })
    )
  }

  /**
   * Whether a text node's content is a serialized payload rather than prose.
   * GitHub (and most SSR frameworks) embed `{"props":…}` blobs in the tree.
   * @param {string} text
   */
  function looksLikePayload(text) {
    const head = text.trimStart().slice(0, 1)
    return head === '{' || head === '['
  }

  function anchorElementFor(viewportRect, pageRect) {
    const point = { x: viewportRect.x + viewportRect.w / 2, y: viewportRect.y + viewportRect.h / 2 }
    const element = meaningfulAt(point.x, point.y)
    if (!element) return null
    const selector = cssPath(element)
    if (!selector) return null
    const elementPageRect = viewportToPage(rectOf(element.getBoundingClientRect()))
    return {
      selector,
      offsetX: round1(pageRect.x - elementPageRect.x),
      offsetY: round1(pageRect.y - elementPageRect.y),
    }
  }

  /** Region anchor: the dragged box, in both coordinate systems. */
  function regionState(viewportRect) {
    const normalized = normalizeRect(viewportRect)
    if (!normalized || normalized.w < 1 || normalized.h < 1) return null
    // A drag that starts past an edge (or runs past one) must not persist a
    // negative or off-screen box: the page rect would point outside the
    // document and the crop would be clipped anyway.
    const inside = intersection(normalized, {
      x: 0,
      y: 0,
      w: Number(global.innerWidth) || 0,
      h: Number(global.innerHeight) || 0,
    })
    if (!inside || inside.w < 1 || inside.h < 1) return null
    const pageRect = roundRect(viewportToPage(inside))
    const anchorElement = anchorElementFor(inside, pageRect)
    const anchor = {
      kind: 'region',
      pageRect,
      viewportRect: roundRect(inside),
      ...(anchorElement ? { anchorElement } : {}),
      intersectingElements: intersectingElementsOf(inside),
    }
    return { anchor, viewportRect: inside, live: null }
  }

  // ── page context ───────────────────────────────────────────────────────────

  function pageContext(consoleErrors) {
    return {
      viewport: {
        width: Math.round(Number(global.innerWidth) || 0),
        height: Math.round(Number(global.innerHeight) || 0),
        dpr: Math.round((Number(global.devicePixelRatio) || 1) * 100) / 100,
        scrollX: Math.round(Number(global.scrollX) || 0),
        scrollY: Math.round(Number(global.scrollY) || 0),
      },
      consoleErrors: Array.isArray(consoleErrors) ? consoleErrors.slice(-10) : [],
    }
  }

  /**
   * Where the anchor is on screen *now*, for the screenshot crop. Elements and
   * ranges are re-measured (the page may have scrolled or re-laid-out since the
   * click); regions follow their stored page rect.
   */
  function liveViewportRect(state) {
    if (!state || !state.anchor) return null
    const anchor = state.anchor
    if (anchor.kind === 'region') return pageToViewport(anchor.pageRect)
    const live = state.live
    if (live) {
      try {
        if (live.kind === 'element' && live.element && live.element.isConnected) {
          return rectOf(live.element.getBoundingClientRect())
        }
        if (live.kind === 'range' && live.range && live.range.startContainer && live.range.startContainer.isConnected) {
          return unionRangeRects(live.range)
        }
      } catch {
        // Removed by the page between click and send: use the captured rect.
      }
    }
    if (state.viewportRect) return { ...state.viewportRect }
    if (anchor.rect) return pageToViewport(anchor.rect)
    return null
  }

  ns.HOST_ID = HOST_ID
  ns.geom = ns_geom
  ns.dom = {
    safeQuery,
    byXpath,
    cssPath,
    stableSelector,
    xpath,
    textExcerptOf,
    cheapText,
    classList,
  }
  ns.anchor = {
    selection: selectionState,
    element: elementState,
    region: regionState,
    meaningfulAt,
    ancestorAt,
    stepsTo,
    caretPosition,
    chipLabel,
    liveViewportRect,
    pageContext,
    /** Empty when the anchor matches the protocol; used as a last guard. */
    validate(anchor) {
      try {
        return P.validateAnchor(anchor)
      } catch {
        return ['validateAnchor threw']
      }
    },
  }
})(globalThis)

// ── src/content/hydrator.js ──
/**
 * dsh-marker content script 2/4 — re-anchoring ("hydrator").
 *
 * Given a stored anchor, find where it is on the page *now*. Every modality has
 * an ordered fallback chain; the last resort is always a floating pin at the
 * stored rect so a re-render can degrade the highlight but never lose the
 * annotation.
 *
 *   selection → exact domRange → quote inside the block → whole-document quote
 *               (exact, then whitespace-normalised) → pin
 *   element   → stable selector → cssPath → xpath → tag+text/attrs similarity
 *               → pin
 *   region    → anchorElement + offsets → stored pageRect
 *
 * Also owns the `<mark data-dsh-anno>` highlights. `Range.surroundContents` is
 * deliberately not used: it throws whenever a range splits an element, and it
 * would wreck pages mid-render. Text nodes are split and wrapped individually.
 */
;(function installHydrator(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})
  if (ns.hydrate) return

  const P = global.__DSH_PROTOCOL__
  if (!P || !ns.text || !ns.geom || !ns.dom) return

  const text = ns.text
  const geom = ns.geom
  const MIN_ELEMENT_SCORE = 0.45
  const MAX_CANDIDATES = 1500
  const MAX_QUOTE_OCCURRENCES = 40

  // ── placements ─────────────────────────────────────────────────────────────

  /**
   * A placement is `{ method, pageRect, target, range }`. `pageRect` is always
   * document coordinates so scrolling never invalidates it; the UI converts to
   * viewport pixels at paint time.
   */
  function pinPlacement(pageRect, method) {
    const rect = geom.normalizeRect(pageRect)
    if (!rect) return null
    return { method, pageRect: geom.roundRect(rect), target: null, range: null }
  }

  function placementFromElement(element, method) {
    const viewportRect = geom.rectOf(element.getBoundingClientRect())
    return {
      method,
      pageRect: geom.roundRect(geom.viewportToPage(viewportRect)),
      target: element,
      range: null,
    }
  }

  function placementFromRange(range, method) {
    let viewportRect = geom.rectOfRange(range)
    if (viewportRect.w === 0 && viewportRect.h === 0) {
      const common = range.commonAncestorContainer
      const element = common && (common.nodeType === 1 ? common : common.parentElement)
      if (element && element.getBoundingClientRect) viewportRect = geom.rectOf(element.getBoundingClientRect())
    }
    return {
      method,
      pageRect: geom.roundRect(geom.viewportToPage(viewportRect)),
      target: range.commonAncestorContainer || null,
      range,
    }
  }

  /**
   * A placement is stale when its node left the document. Pin placements carry
   * no node, so they are always re-checked: that is how a quote whose text only
   * appears after an SPA route change gets upgraded to a real highlight.
   */
  function isFresh(placement) {
    if (!placement || !placement.target) return false
    try {
      return placement.target.isConnected !== false
    } catch {
      return false
    }
  }

  // ── selection ──────────────────────────────────────────────────────────────

  // `clampOffset` and the whitespace normalizer live on `ns.text` (anchor.js,
  // the script this one loads after); they were local byte-identical copies
  // here until the duplication drifted once too often.

  function rangeFromPaths(document, first, last, domRange) {
    try {
      const range = document.createRange()
      range.setStart(first, text.clampOffset(domRange.startOffset, first))
      range.setEnd(last, text.clampOffset(domRange.endOffset, last))
      return range
    } catch {
      return null
    }
  }

  /** Cheap sanity check that a reconstructed range really holds the quote. */
  function matchesQuote(range, quote) {
    const exact = quote && typeof quote.exact === 'string' ? quote.exact : ''
    if (exact === '') return false
    let actual = ''
    try {
      actual = String(range.toString() || '')
    } catch {
      return false
    }
    if (actual === '') return false
    if (actual === exact) return true
    // Formatting inside the selection (`<b>`, `<a>`) is invisible to
    // `toString()` but survives as characters, so compare normalised prefixes.
    const expected = text.normalizeWs(exact)
    const got = text.normalizeWs(actual)
    if (expected === '') return false
    const probe = expected.slice(0, Math.min(40, expected.length))
    return got.slice(0, probe.length) === probe
  }

  /**
   * Whitespace-insensitive view of an indexed text, plus a position map back to
   * the original offsets. Built lazily: most pages never need it.
   */
  function normalizedIndexOf(index) {
    if (index.__normalized) return index.__normalized
    const source = index.text
    const characters = []
    const map = []
    let pendingSpace = false
    for (let position = 0; position < source.length; position += 1) {
      const character = source[position]
      if (/\s/.test(character)) {
        pendingSpace = true
        continue
      }
      if (pendingSpace && characters.length > 0) {
        characters.push(' ')
        map.push(position)
      }
      pendingSpace = false
      characters.push(character)
      map.push(position)
    }
    index.__normalized = { text: characters.join(''), map }
    return index.__normalized
  }

  function commonPrefixLength(left, right) {
    let index = 0
    while (index < left.length && index < right.length && left[index] === right[index]) index += 1
    return index
  }

  function commonSuffixLength(left, right) {
    let leftIndex = left.length - 1
    let rightIndex = right.length - 1
    let found = 0
    while (leftIndex >= 0 && rightIndex >= 0 && left[leftIndex] === right[rightIndex]) {
      leftIndex -= 1
      rightIndex -= 1
      found += 1
    }
    return found
  }

  /** How much of the stored prefix/suffix surrounds this occurrence. */
  function contextScore(source, at, length, prefix, suffix) {
    let score = 0
    if (prefix) {
      const before = source.slice(Math.max(0, at - prefix.length), at)
      score += commonSuffixLength(before, prefix) / prefix.length
    }
    if (suffix) {
      const after = source.slice(at + length, at + length + suffix.length)
      score += commonPrefixLength(after, suffix) / suffix.length
    }
    return score
  }

  /**
   * Locate the quote in an indexed text. Exact occurrences are ranked by how
   * much stored context they reproduce, so a repeated sentence lands on the
   * right one. If the raw text is gone (reflowed whitespace) the normalised
   * index is tried before giving up.
   */
  function findByQuote(index, quote) {
    if (!index || !quote || typeof quote.exact !== 'string') return null
    const exact = quote.exact
    if (exact === '') return null
    const prefix = typeof quote.prefix === 'string' ? quote.prefix : ''
    const suffix = typeof quote.suffix === 'string' ? quote.suffix : ''

    let best = null
    let from = 0
    let occurrences = 0
    while (occurrences < MAX_QUOTE_OCCURRENCES) {
      const at = index.text.indexOf(exact, from)
      if (at < 0) break
      occurrences += 1
      const score = contextScore(index.text, at, exact.length, prefix, suffix)
      if (!best || score > best.score) {
        best = { start: at, end: at + exact.length, score, approach: 'exact' }
      }
      from = at + 1
    }
    if (best) return best

    const needle = text.normalizeWs(exact)
    if (needle === '') return null
    const normalized = normalizedIndexOf(index)
    const at = normalized.text.indexOf(needle)
    if (at < 0) return null
    const start = normalized.map[at]
    const lastCharacter = normalized.map[at + needle.length - 1]
    if (!Number.isFinite(start) || !Number.isFinite(lastCharacter)) return null
    return {
      start,
      end: lastCharacter + 1,
      score: contextScore(normalized.text, at, needle.length, prefix, suffix),
      approach: 'normalized',
    }
  }

  function getDocumentIndex(context) {
    if (!context || !context.document) return null
    if (!context.cache.documentIndex) {
      const document = context.document
      context.cache.documentIndex = text.indexOf(document.body || document.documentElement)
    }
    return context.cache.documentIndex
  }

  function resolveSelection(anchor, context) {
    const document = context.document
    const domRange = anchor.domRange

    if (domRange && domRange.blockSelector) {
      const block = ns.dom.safeQuery(document, domRange.blockSelector)
      if (block) {
        // 1. the recorded block + child-index paths, verified against the quote
        const first = text.nodeAtPath(block, domRange.startPath)
        const last = text.nodeAtPath(block, domRange.endPath)
        if (first && last && first.nodeType === 3 && last.nodeType === 3) {
          const range = rangeFromPaths(document, first, last, domRange)
          if (range && matchesQuote(range, anchor.quote)) return placementFromRange(range, 'dom-range')
        }

        // 2. the same block still exists but its children were rebuilt: search
        //    the block's text, which is much cheaper than the whole document.
        const blockIndex = text.indexOf(block)
        const insideBlock = findByQuote(blockIndex, anchor.quote)
        if (insideBlock) {
          const range = text.rangeFromOffsets(document, blockIndex, insideBlock.start, insideBlock.end)
          if (range) return placementFromRange(range, 'quote-block')
        }
      }
    }

    // 3. whole-document fuzzy
    const documentIndex = getDocumentIndex(context)
    if (documentIndex) {
      const found = findByQuote(documentIndex, anchor.quote)
      if (found) {
        const range = text.rangeFromOffsets(document, documentIndex, found.start, found.end)
        if (range) return placementFromRange(range, found.approach === 'exact' ? 'quote-document' : 'quote-fuzzy')
      }
    }
    return null
  }

  // ── element ────────────────────────────────────────────────────────────────

  function diceCoefficient(left, right) {
    if (!left || !right) return 0
    if (left === right) return 1
    if (left.length < 2 || right.length < 2) return 0
    const bigrams = new Map()
    for (let index = 0; index < left.length - 1; index += 1) {
      const pair = left.slice(index, index + 2)
      bigrams.set(pair, (bigrams.get(pair) || 0) + 1)
    }
    let hits = 0
    for (let index = 0; index < right.length - 1; index += 1) {
      const pair = right.slice(index, index + 2)
      const count = bigrams.get(pair)
      if (count) {
        hits += 1
        bigrams.set(pair, count - 1)
      }
    }
    return (2 * hits) / (left.length - 1 + right.length - 1)
  }

  function attributeOf(element, name) {
    try {
      return typeof element.getAttribute === 'function' ? element.getAttribute(name) : null
    } catch {
      return null
    }
  }

  /** How much a perfect text match adds to an element's similarity. */
  const TEXT_WEIGHT = 0.3

  /**
   * The highest Dice two strings of these bigram counts can reach: a bigram
   * of the shorter side matches at most once, so a candidate whose text is
   * far longer or shorter than the excerpt is bounded well below 1 before a
   * single bigram is counted.
   */
  function diceCeiling(leftGrams, rightGrams) {
    if (leftGrams < 1 || rightGrams < 1) return 0
    return (2 * Math.min(leftGrams, rightGrams)) / (leftGrams + rightGrams)
  }

  /**
   * Weighted similarity between a stored fingerprint and a live element.
   *
   * `floor` is the score a candidate has to beat to be worth remembering. The
   * text comparison is the expensive part — it walks the candidate's subtree
   * and builds a bigram map — so once the cheap parts cannot reach the floor
   * even with a perfect text match, the text is skipped and the partial score
   * is returned: it loses that comparison either way. Without a floor the
   * score is always complete.
   * @param {number} [floor]
   */
  function similarity(anchor, element, floor) {
    const fingerprint = anchor.fingerprint || {}
    const attributes = fingerprint.attrs || {}
    const tag = String(element.tagName || '').toLowerCase()
    let score = 0
    if (fingerprint.tag && tag === fingerprint.tag) score += 0.25
    if (attributes.id && element.id && element.id === attributes.id) score += 0.35
    const probes = ['name', 'role', 'aria-label', 'type', 'placeholder', 'href']
    for (const probe of probes) {
      const expected = attributes[probe]
      if (!expected) continue
      const actual = attributeOf(element, probe)
      if (actual && actual === expected) score += probe === 'href' ? 0.2 : 0.1
    }
    const expectedClasses = String(attributes.class || '')
      .split(/\s+/)
      .filter((name) => name !== '')
    if (expectedClasses.length > 0) {
      const actualClasses = new Set(ns.dom.classList(element))
      let shared = 0
      for (const name of expectedClasses) if (actualClasses.has(name)) shared += 1
      score += 0.2 * (shared / expectedClasses.length)
    }
    if (floor !== undefined && score + TEXT_WEIGHT <= floor) return Math.min(1, score)
    const expectedText = text.normalizeWs(fingerprint.textExcerpt || '')
    if (expectedText !== '') {
      const left = expectedText.slice(0, 200)
      const actualText = ns.dom.cheapText(element).slice(0, 400)
      const ceiling = diceCeiling(left.length - 1, actualText.length - 1)
      if (floor !== undefined && score + TEXT_WEIGHT * ceiling <= floor) return Math.min(1, score)
      score += TEXT_WEIGHT * diceCoefficient(left, actualText)
    }
    return Math.min(1, score)
  }

  /**
   * A selector that still resolves to the same node is trusted even if the tag
   * changed; if the tag changed *and* the content does not match, keep falling
   * through so similarity can find the real twin.
   */
  function plausible(anchor, element) {
    const fingerprint = anchor.fingerprint || {}
    if (!fingerprint.tag) return true
    if (String(element.tagName || '').toLowerCase() === fingerprint.tag) return true
    return similarity(anchor, element) >= 0.3
  }

  function bestBySimilarity(anchor, document) {
    const fingerprint = anchor.fingerprint || {}
    const tag = typeof fingerprint.tag === 'string' ? fingerprint.tag.toLowerCase() : ''
    if (!tag) return null
    let candidates
    try {
      candidates = document.getElementsByTagName(tag)
    } catch {
      return null
    }
    if (!candidates || candidates.length === 0) return null
    const limit = Math.min(candidates.length, MAX_CANDIDATES)
    let best = null
    for (let index = 0; index < limit; index += 1) {
      const element = candidates[index]
      if (!element || element.nodeType !== 1) continue
      if (element.id === ns.HOST_ID) continue
      // The bar only rises, so a candidate told it early cannot have been
      // scored past it: see `similarity`.
      const floor = best ? best.score : MIN_ELEMENT_SCORE
      const score = similarity(anchor, element, floor)
      if (score > floor) best = { element, score }
    }
    return best
  }

  function resolveElement(anchor, context) {
    const document = context.document
    const selectors = anchor.selectors || {}
    const attempts = [
      ['stable', selectors.stable],
      ['css-path', selectors.cssPath],
      ['xpath', selectors.xpath],
    ]
    for (const [method, selector] of attempts) {
      if (!selector) continue
      const element = method === 'xpath' ? ns.dom.byXpath(document, selector) : ns.dom.safeQuery(document, selector)
      if (!element || element.nodeType !== 1) continue
      if (plausible(anchor, element)) return placementFromElement(element, method)
    }
    const best = bestBySimilarity(anchor, document)
    if (best) return placementFromElement(best.element, 'similarity')
    return null
  }

  // ── region ─────────────────────────────────────────────────────────────────

  function resolveRegion(anchor, context) {
    const document = context.document
    const stored = geom.normalizeRect(anchor.pageRect)
    const anchorElement = anchor.anchorElement
    if (anchorElement && anchorElement.selector) {
      const element = ns.dom.safeQuery(document, anchorElement.selector)
      if (element) {
        const elementPageRect = geom.viewportToPage(geom.rectOf(element.getBoundingClientRect()))
        const fallbackWidth = stored ? stored.w : 0
        const fallbackHeight = stored ? stored.h : 0
        const pageRect = geom.roundRect({
          x: elementPageRect.x + (Number(anchorElement.offsetX) || 0),
          y: elementPageRect.y + (Number(anchorElement.offsetY) || 0),
          w: fallbackWidth,
          h: fallbackHeight,
        })
        return { method: 'anchor-element', pageRect, target: element, range: null }
      }
    }
    if (stored) return { method: 'page-rect', pageRect: geom.roundRect(stored), target: null, range: null }
    return null
  }

  // ── entry points ───────────────────────────────────────────────────────────

  /**
   * `record` is only read for its anchor; pass a `cache` across many records so
   * the document text index is built once per pass.
   */
  function resolve(record, document, cache) {
    if (!record || !record.anchor) return null
    const context = { document: document || global.document, cache: cache || {} }
    if (!context.document) return null
    const anchor = record.anchor
    if (anchor.kind === 'selection') return resolveSelection(anchor, context) || pinPlacement(anchor.rect, 'pin')
    if (anchor.kind === 'element') return resolveElement(anchor, context) || pinPlacement(anchor.rect, 'pin')
    if (anchor.kind === 'region') return resolveRegion(anchor, context) || pinPlacement(anchor.pageRect, 'page-rect')
    return null
  }

  function resolveAll(records, document) {
    const context = { document: document || global.document, cache: {} }
    const out = []
    for (const record of records || []) {
      const placement = resolve(record, context.document, context.cache)
      if (placement) out.push({ record, placement })
    }
    return out
  }

  // ── highlights ─────────────────────────────────────────────────────────────

  /** Unwraps everything this script has marked, so a re-anchor starts clean. */
  function clearMarks() {
    for (const nodes of markNodes.values()) {
      for (const node of nodes) unwrapMark(node)
    }
    markNodes.clear()
  }

  const markNodes = new Map()

  /**
   * Whether the highlights are currently painted transparent for a screenshot.
   * The marks are extension content in the frame like any badge, but they
   * cannot leave it the way the overlay layer does: `display:none` on a mark
   * would pull its words out of the line and reflow the paragraph the agent is
   * about to be shown. Suppression paints the tint away instead, and the text
   * keeps its exact layout.
   */
  let marksSuppressed = false

  /**
   * Switch the tint of every painted mark. Idempotent; the caller owns the
   * depth counting across concurrent captures.
   * @param {boolean} suppressed
   */
  function setMarksSuppressed(suppressed) {
    const value = suppressed === true
    if (value === marksSuppressed) return
    marksSuppressed = value
    for (const nodes of markNodes.values()) {
      for (const mark of nodes) {
        try {
          mark.style.setProperty('background', value ? 'transparent' : MARK_STYLE.background, 'important')
        } catch {
          // A mark the page detached: the next paint pass rebuilds it.
        }
      }
    }
  }

  function unwrapMark(mark) {
    const parent = mark.parentNode
    if (!parent) return
    const first = mark.firstChild
    if (first && first.nodeType === 3) {
      try {
        parent.replaceChild(first, mark)
        // Merge the split text node back so page code that walks text siblings
        // sees the same structure it rendered.
        if (typeof parent.normalize === 'function') parent.normalize()
        return
      } catch {
        // Fall through to a plain removal.
      }
    }
    try {
      parent.removeChild(mark)
    } catch {
      // The page replaced the subtree already.
    }
  }

  const MARK_STYLE = {
    // The resting highlight: a faint tint behind the words and nothing else, so
    // a marked page still reads as a page. While it is being annotated the same
    // mark is drawn by the overlay instead, at full strength and underlined.
    background: 'rgba(245, 158, 11, 0.1)',
    color: 'inherit',
    padding: '0',
    margin: '0',
    font: 'inherit',
    'text-decoration': 'inherit',
  }

  function applyMarkStyle(mark) {
    // The mark has to live in the page's text flow to read as a highlight, so
    // it cannot be inside our shadow root. `!important` keeps page rules (and
    // any `mark { background: yellow }`) from deforming it.
    for (const key of Object.keys(MARK_STYLE)) {
      try {
        const value = key === 'background' && marksSuppressed ? 'transparent' : MARK_STYLE[key]
        mark.style.setProperty(key, value, 'important')
      } catch {
        // A style property the page's engine rejected: skip it.
      }
    }
  }

  function wrapSegment(document, node, start, end, id) {
    const parent = node.parentNode
    if (!parent || node.nodeType !== 3) return null
    const length = (node.nodeValue || '').length
    const from = Math.max(0, Math.min(start, length))
    const to = Math.max(0, Math.min(end, length))
    if (!(to > from)) return null
    try {
      let middle = node
      if (to < length) node.splitText(to)
      if (from > 0) middle = node.splitText(from)
      const mark = document.createElement('mark')
      mark.setAttribute('data-dsh-anno', id)
      applyMarkStyle(mark)
      parent.replaceChild(mark, middle)
      mark.appendChild(middle)
      return mark
    } catch {
      return null
    }
  }

  /**
   * Wrap every text node the range covers in its own `<mark>`. Doing it per
   * node is the whole point: a range that crosses element boundaries cannot be
   * wrapped by one element without restructuring the page.
   */
  function markRange(range, id) {
    const created = []
    if (!range || !range.startContainer) return created
    const document = range.startContainer.ownerDocument
    if (!document) return created
    let scope = range.commonAncestorContainer
    if (scope && scope.nodeType === 3) scope = scope.parentElement
    if (!scope) return created
    const nodes = text.nodesInRange(range, scope)
    for (const node of nodes) {
      const start = node === range.startContainer ? range.startOffset : 0
      const end = node === range.endContainer ? range.endOffset : (node.nodeValue || '').length
      if (!(end > start)) continue
      const mark = wrapSegment(document, node, start, end, id)
      if (mark) created.push(mark)
    }
    return created
  }

  /**
   * Rebuild highlights for a whole placement pass. Callers pause their
   * MutationObserver around this: wrapping text is a page mutation by design.
   */
  function applyMarks(placements) {
    clearMarks()
    for (const item of placements || []) {
      if (!item || !item.record || !item.placement) continue
      if (!item.record.anchor || item.record.anchor.kind !== 'selection') continue
      if (!item.placement.range) continue
      const created = markRange(item.placement.range, item.record.id)
      if (created.length > 0) markNodes.set(item.record.id, created)
    }
    return markNodes.size
  }

  /**
   * Line boxes of the highlight currently painted for one record, in document
   * coordinates. The `<mark>` elements are the truth at rest: the `Range` a
   * placement carries dies the moment the text it points at is wrapped (a live
   * Range whose node is reparented into the mark is reset), so geometry read
   * back from that Range after painting is empty. Returns `[]` when the record
   * is not painted right now — during annotation mode the marks are removed on
   * purpose and callers fall back to the placement's range.
   * @param {string} id
   * @param {number} [limit] cap on returned line boxes, 240 by default
   */
  function markLineBoxes(id, limit) {
    const nodes = markNodes.get(String(id))
    if (!nodes || nodes.length === 0) return []
    const max = Number(limit) > 0 ? Math.trunc(Number(limit)) : 240
    const lines = []
    for (const node of nodes) {
      if (!node || typeof node.getClientRects !== 'function') continue
      let rects
      try {
        rects = node.getClientRects()
      } catch {
        continue
      }
      for (const rect of rects) {
        if (!rect || !(rect.width > 0 || rect.height > 0)) continue
        // `rectOf` first: a DOMRect says `width`/`height`, the geometry helpers
        // below speak `w`/`h`.
        lines.push(geom.roundRect(geom.viewportToPage(geom.rectOf(rect))))
        if (lines.length >= max) return lines
      }
    }
    return lines
  }

  // ── throttle ───────────────────────────────────────────────────────────────

  /**
   * At most one run per `intervalMs` (250 ms ≈ 4 Hz): SPA re-renders fire
   * MutationObserver in bursts, and a full re-anchor per record is not cheap.
   * Requests that arrive while a run is queued are coalesced. `stop()` is the
   * lifecycle contract of that queue — a stopped scheduler stays quiet — and
   * hydrator.test.js pins it; nothing calls it during a normal page lifetime,
   * where the scheduler lives exactly as long as the content script and a
   * pending timer with no page left is the browser's to reap.
   */
  function createScheduler(run, intervalMs) {
    const budget = Math.max(50, Number(intervalMs) || 250)
    let timer = 0
    let lastRun = 0
    let stopped = false
    function fire() {
      timer = 0
      if (stopped) return
      lastRun = Date.now()
      try {
        run()
      } catch {
        // A page that throws mid-walk must not kill the loop; the next
        // mutation retries.
      }
    }
    return {
      request() {
        if (stopped || timer) return
        const wait = Math.max(0, budget - (Date.now() - lastRun))
        timer = global.setTimeout(fire, wait)
      },
      stop() {
        stopped = true
        if (timer) {
          global.clearTimeout(timer)
          timer = 0
        }
      },
      get pending() {
        return timer !== 0
      },
    }
  }

  ns.hydrate = {
    resolve,
    resolveAll,
    isFresh,
    applyMarks,
    clearMarks,
    markLineBoxes,
    setMarksSuppressed,
    createScheduler,
    MIN_ELEMENT_SCORE,
  }
})(globalThis)

// ── src/shared/shortcut.js ──
/**
 * dsh-marker — one shortcut spec shared by the popup recorder and the page.
 *
 * A shortcut is stored as a canonical string such as `Alt+Shift+A`. The popup
 * turns a recorded `KeyboardEvent` into that string and hands it to
 * `commands.update`; the content script parses the same string and matches
 * keydowns, which is the fallback on browsers that cannot change an extension
 * command (Chromium) and the safety net when Firefox rejects a combination.
 *
 * `event.code` is the input, never `event.key`: on a non-Latin layout `key` is
 * the character produced (e.g. `ф`), while the physical key is still KeyA and
 * that is what the browser command format names.
 */
;(function installShortcut(global) {
  const ns = (global.__DSH_SHORTCUT__ = global.__DSH_SHORTCUT__ || {})
  if (ns.ready) return

  const DEFAULT = 'Alt+Shift+A'
  /** Modifier tokens in the order every rendered spec uses. */
  const MODIFIERS = ['Ctrl', 'Alt', 'Shift', 'Meta']
  /** Lower-case spellings accepted on input, mapped to the canonical token. */
  const MODIFIER_ALIASES = {
    ctrl: 'Ctrl',
    control: 'Ctrl',
    macctrl: 'Ctrl',
    alt: 'Alt',
    shift: 'Shift',
    meta: 'Meta',
    command: 'Meta',
  }
  /** `event.code` → the key token the browser command format accepts. */
  const CODES = {
    KeyA: 'A',
    KeyB: 'B',
    KeyC: 'C',
    KeyD: 'D',
    KeyE: 'E',
    KeyF: 'F',
    KeyG: 'G',
    KeyH: 'H',
    KeyI: 'I',
    KeyJ: 'J',
    KeyK: 'K',
    KeyL: 'L',
    KeyM: 'M',
    KeyN: 'N',
    KeyO: 'O',
    KeyP: 'P',
    KeyQ: 'Q',
    KeyR: 'R',
    KeyS: 'S',
    KeyT: 'T',
    KeyU: 'U',
    KeyV: 'V',
    KeyW: 'W',
    KeyX: 'X',
    KeyY: 'Y',
    KeyZ: 'Z',
    Digit0: '0',
    Digit1: '1',
    Digit2: '2',
    Digit3: '3',
    Digit4: '4',
    Digit5: '5',
    Digit6: '6',
    Digit7: '7',
    Digit8: '8',
    Digit9: '9',
    F1: 'F1',
    F2: 'F2',
    F3: 'F3',
    F4: 'F4',
    F5: 'F5',
    F6: 'F6',
    F7: 'F7',
    F8: 'F8',
    F9: 'F9',
    F10: 'F10',
    F11: 'F11',
    F12: 'F12',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    Space: 'Space',
    Comma: 'Comma',
    Period: 'Period',
  }
  /** One key token → the `event.code` that produces it. */
  const REVERSE = new Map(Object.entries(CODES).map(([code, token]) => [token, code]))

  /** @param {string} value */
  function isFunctionKey(value) {
    return /^F([1-9]|1[0-2])$/.test(value)
  }

  /**
   * Canonicalize a shortcut string, or return null when it is not a shortcut
   * this extension can match and the browser can receive. At least one of
   * Ctrl/Alt/Meta is required except for function keys, which are safe alone.
   * @param {string} value
   * @returns {string | null}
   */
  function normalize(value) {
    if (typeof value !== 'string') return null
    const parts = value
      .split('+')
      .map((part) => part.trim())
      .filter((part) => part !== '')
    if (parts.length < 2) {
      // "F5" alone is legitimate; a bare letter is not.
      if (parts.length !== 1) return null
      const raw = parts[0].toLowerCase()
      const canonical = [...REVERSE.keys()].find((token) => token.toLowerCase() === raw)
      return canonical !== undefined && isFunctionKey(canonical) ? canonical : null
    }
    const modifiers = new Set()
    let key = null
    for (const part of parts) {
      const raw = part.toLowerCase()
      const modifier = MODIFIER_ALIASES[raw]
      if (modifier !== undefined) {
        if (modifiers.has(modifier)) return null
        modifiers.add(modifier)
        continue
      }
      if (key !== null) return null
      // Key names are canonical upper-case in the table; accept any casing on
      // input so a hand-edited preference still resolves.
      const canonical = [...REVERSE.keys()].find((token) => token.toLowerCase() === raw)
      if (canonical === undefined) return null
      key = canonical
    }
    if (key === null) return null
    if (!isFunctionKey(key) && !modifiers.has('Ctrl') && !modifiers.has('Alt') && !modifiers.has('Meta')) {
      return null
    }
    return [...MODIFIERS.filter((modifier) => modifiers.has(modifier)), key].join('+')
  }

  /**
   * Turn a recorded keydown into a canonical shortcut, or null while the user
   * is still holding modifiers or pressed a key this format cannot name.
   * @param {{ code?: string, ctrlKey?: boolean, altKey?: boolean, shiftKey?: boolean, metaKey?: boolean }} event
   * @returns {string | null}
   */
  function fromEvent(event) {
    if (event === null || typeof event !== 'object') return null
    const key = CODES[event.code]
    if (key === undefined) return null
    const modifiers = []
    if (event.ctrlKey === true) modifiers.push('Ctrl')
    if (event.altKey === true) modifiers.push('Alt')
    if (event.shiftKey === true) modifiers.push('Shift')
    if (event.metaKey === true) modifiers.push('Meta')
    if (!isFunctionKey(key) && !modifiers.some((modifier) => modifier !== 'Shift')) return null
    return [...modifiers, key].join('+')
  }

  /**
   * The display form. The canonical string already reads well; this only keeps
   * a single implementation so the popup and the page tooltip cannot drift.
   * @param {string} value
   */
  function label(value) {
    return normalize(value) || DEFAULT
  }

  /**
   * Does this keydown fire `spec`? Modifiers must match exactly, because
   * `Alt+Shift+A` should not fire on `Ctrl+Alt+Shift+A`.
   * @param {{ code?: string, ctrlKey?: boolean, altKey?: boolean, shiftKey?: boolean, metaKey?: boolean, repeat?: boolean }} event
   * @param {string} spec
   */
  function matches(event, spec) {
    const wanted = normalize(spec) || DEFAULT
    const recorded = fromEvent(event)
    return recorded !== null && recorded === wanted
  }

  ns.DEFAULT = DEFAULT
  ns.normalize = normalize
  ns.fromEvent = fromEvent
  ns.label = label
  ns.matches = matches
  ns.ready = true
})(globalThis)

// ── src/content/ui/strings.js ──
/**
 * dsh-marker content script 3/4 (ui) — the language table.
 *
 * Two locales, keyed identically. `pickLanguage` is the only place that maps a
 * browser locale onto a table, so the rest of the UI never inspects a locale
 * string. Loaded before the other `ui/` parts; publishes `ns.ui.strings`.
 */
;(function installUiStrings(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})
  const ui = (ns.ui = ns.ui || {})

  // `scripting.executeScript` may inject these files a second time when the
  // manifest-declared content script has not answered yet, so installing twice
  // must be a no-op rather than a second set of nodes and listeners.
  if (ui.strings) return

  const STRINGS = {
    en: {
      modeAuto: 'Annotation mode',
      modeSelection: 'Pick: text',
      modeElement: 'Pick: element',
      modeRegion: 'Pick: region',
      hintAuto: 'click element · drag region · Shift+drag text · Tab widens',
      hintSelection: 'select text',
      hintElement: 'click an element · Tab widens',
      hintRegion: 'drag a region',
      hideLayers: 'Hide layers',
      showLayers: 'Show layers',
      exit: 'Exit (Esc)',
      exitRightClick: 'Exit (Esc or right-click)',
      composerSelection: 'Selected text',
      composerElement: 'Element',
      composerRegion: 'Region',
      placeholder: 'What about this?  Enter sends · Shift+Enter adds a line',
      send: 'Send',
      notConnected: 'Not connected — sending is unavailable',
      sending: 'Sending…',
      cancel: 'Cancel',
      saved: 'Annotation sent',
      savedMark: 'Mark sent without a comment',
      sendFailed: 'Send failed — is the DeepSeek Harness host running?',
      anchorFailed: 'Could not build an anchor for that',
      anchorInvalid: 'Anchor failed protocol validation',
      pickTitle: 'The agent asks',
      pickCancelHint: 'Esc cancels',
      pickCancelled: 'Pick cancelled',
      noComment: '(no comment)',
      agentNote: 'Agent',
      sentTo: 'Sent to',
      sentToSession: 'session',
      stateOpen: 'open',
      stateResolved: 'resolved',
      stateWontFix: "won't fix",
      kindSelection: 'selection',
      kindElement: 'element',
      kindRegion: 'region',
      deleteAnnotation: 'Delete annotation',
      openCard: 'Click to keep this card open',
      deleting: 'Deleting…',
      deletedOne: 'Annotation deleted',
      deleteFailed: 'Could not delete the annotation',
      clearResolved: 'Clear resolved',
      clearAll: 'Clear all',
      clearConfirm: 'Confirm deleting {n}',
      clearing: 'Deleting…',
      clearNothing: 'No annotations to clear',
      clearNothingResolved: 'No resolved annotations',
      clearedCount: 'Deleted {n} annotations',
      clearedPartial: 'Deleted {n}, {failed} failed',
      targetChoose: 'Send to',
      targetSearch: 'Search sessions…',
      targetLoading: 'Reading sessions…',
      targetEmpty: 'No matching session',
      targetFailed: 'Could not read the session list',
      targetLatest: 'Most recent session',
      targetRunning: 'running',
      targetUntitled: 'untitled session',
      targetHint: 'The mention is appended to that session’s composer; nothing is sent.',
      targetNew: 'New session',
      crumbNewSession: 'New session',
      crumbWorkspace: 'Workspace',
      crumbLocation: 'Location',
      targetNewRow: '＋ New session',
      targetNewOffline: 'Connect to the host to start a new session',
      targetBack: 'Back',
      workspaceNewRow: '＋ New workspace…',
      workspacePathLabel: 'Absolute path',
      workspacePathPlaceholder: 'D:\\projects\\my-app',
      workspacePathRequired: 'Enter an absolute directory path',
      workspacePathInvalid: 'The path must be absolute',
      workspaceNameLabel: 'Folder name (optional)',
      workspaceNamePlaceholder: 'empty = the picked folder',
      workspaceNameInvalid: 'The folder name must be one path segment',
      workspaceTitleLabel: 'Title (optional)',
      workspaceChooseLocation: 'Choose a location first',
      workspaceUseAt: 'Use {path}',
      workspaceCreateAt: 'Create {path}',
      workspaceResultLabel: 'Workspace',
      workspaceRegistered: 'Registered workspace',
      manualToType: 'Type a path instead',
      manualToBrowse: 'Browse folders instead',
      fsUp: 'Up',
      fsHome: 'Home',
      fsPickLocation: 'Pick a location',
      fsLoading: 'Reading folders…',
      fsEmpty: 'No subfolders',
      fsTruncated: 'List truncated',
      fsFailed: 'Could not read that directory',
      fsManualHint:
        'Host folder browsing is unavailable — type the absolute path, or upgrade the host plugin to browse.',
      newSessionLabel: 'New · {name}',
      createFailed: 'Could not create the session',
      chipLabel: 'annotation · {summary}',
      timeNow: 'just now',
      timeMinutes: '{n} min ago',
      timeHours: '{n} h ago',
      timeDays: '{n} d ago',
      ctxEnterMode: 'Enter annotation mode',
      ctxSendElement: 'Send element {description}',
    },
    zh: {
      modeAuto: '批注模式',
      modeSelection: '选择：文本',
      modeElement: '选择：元素',
      modeRegion: '选择：区域',
      hintAuto: '点元素 · 拖框 · Shift+划词 · Tab 扩层',
      hintSelection: '划词选择',
      hintElement: '点击元素 · Tab 扩层',
      hintRegion: '拖框选区域',
      hideLayers: '隐藏标注',
      showLayers: '显示标注',
      exit: '退出（Esc）',
      exitRightClick: '退出（Esc 或右键）',
      composerSelection: '选中文本',
      composerElement: '元素',
      composerRegion: '区域',
      placeholder: '想说点什么？Enter 发送 · Shift+Enter 换行',
      send: '发送',
      notConnected: '当前未连接，暂时无法发送',
      sending: '发送中…',
      cancel: '取消',
      saved: '已发送批注',
      savedMark: '已发送标记（无评论）',
      sendFailed: '发送失败——DeepSeek Harness 宿主在运行吗？',
      anchorFailed: '无法为该目标生成锚点',
      anchorInvalid: '锚点未通过协议校验',
      pickTitle: '智能体在问',
      pickCancelHint: 'Esc 取消',
      pickCancelled: '已取消这次选择',
      noComment: '（没有评论）',
      agentNote: '智能体',
      sentTo: '已发送到',
      sentToSession: '会话',
      stateOpen: '待处理',
      stateResolved: '已解决',
      stateWontFix: '不修',
      kindSelection: '文本',
      kindElement: '元素',
      kindRegion: '区域',
      deleteAnnotation: '删除批注',
      openCard: '点击固定批注卡片',
      deleting: '删除中…',
      deletedOne: '已删除批注',
      deleteFailed: '删除失败',
      clearResolved: '清空已解决',
      clearAll: '清空全部',
      clearConfirm: '确认清空 {n} 条',
      clearing: '清空中…',
      clearNothing: '没有可清空的批注',
      clearNothingResolved: '没有已解决的批注',
      clearedCount: '已删除 {n} 条批注',
      clearedPartial: '已删除 {n} 条，{failed} 条失败',
      targetChoose: '插入到',
      targetSearch: '搜索会话…',
      targetLoading: '正在读取会话…',
      targetEmpty: '没有匹配的会话',
      targetFailed: '读取会话列表失败',
      targetLatest: '最近的会话',
      targetRunning: '运行中',
      targetUntitled: '未命名会话',
      targetHint: '批注会加到那个会话的输入框末尾，不会自动发送。',
      targetNew: '新建会话',
      crumbNewSession: '新建会话',
      crumbWorkspace: '工作区',
      crumbLocation: '位置',
      targetNewRow: '＋ 新建会话',
      targetNewOffline: '连接宿主后才能新建会话',
      targetBack: '返回',
      workspaceNewRow: '＋ 新建工作区…',
      workspacePathLabel: '绝对路径',
      workspacePathPlaceholder: 'D:\\projects\\my-app',
      workspacePathRequired: '请输入绝对目录路径',
      workspacePathInvalid: '路径必须是绝对路径',
      workspaceNameLabel: '文件夹名（可选）',
      workspaceNamePlaceholder: '留空＝使用所选文件夹',
      workspaceNameInvalid: '文件夹名只能是单独一段，不含分隔符',
      workspaceTitleLabel: '标题（可选）',
      workspaceChooseLocation: '先选择一个位置',
      workspaceUseAt: '使用 {path}',
      workspaceCreateAt: '创建 {path}',
      workspaceResultLabel: '工作区',
      workspaceRegistered: '已注册工作区',
      manualToType: '改为输入完整路径',
      manualToBrowse: '改为浏览选择',
      fsUp: '上一级',
      fsHome: '主目录',
      fsPickLocation: '选择位置',
      fsLoading: '正在读取目录…',
      fsEmpty: '没有子文件夹',
      fsTruncated: '列表已截断',
      fsFailed: '读取目录失败',
      fsManualHint: '当前无法浏览主机目录：请直接输入绝对路径；升级宿主插件后可恢复浏览。',
      newSessionLabel: '新建 · {name}',
      createFailed: '创建会话失败',
      chipLabel: '批注 · {summary}',
      timeNow: '刚刚',
      timeMinutes: '{n} 分钟前',
      timeHours: '{n} 小时前',
      timeDays: '{n} 天前',
      ctxEnterMode: '进入标注模式',
      ctxSendElement: '发送元素 {description}',
    },
  }

  function pickLanguage(language) {
    return String(language || '')
      .toLowerCase()
      .startsWith('zh')
      ? 'zh'
      : 'en'
  }

  ui.strings = { STRINGS, pickLanguage }
})(globalThis)

// ── src/content/ui/styles.js ──
/**
 * dsh-marker content script 3/4 (ui) — the one stylesheet.
 *
 * It is injected as a `<style>` inside the closed shadow root, so every rule is
 * scoped by construction: no `!important`, no page-specific guards, and the
 * page's CSS cannot see or deform any of it. `BADGE_PX` lives here because the
 * stylesheet and the placement math must agree on the marker size.
 *
 * Every colour, radius and shadow is a token on `:host` — a rule below that
 * invents a raw value is a bug. Only one-off geometry tied to the marker's own
 * math (corner radii that read as a pointing tag, `BADGE_PX` offsets, the
 * outline ladder's fixed rings) stays inline, with a comment saying why.
 */
;(function installUiStyles(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})
  const ui = (ns.ui = ns.ui || {})
  if (ui.styles) return

  /**
   * Marker size in CSS pixels. The stylesheet and the placement math must agree
   * on it: a badge is centred on its anchor (so half of this value is the
   * offset) and the right/bottom clamp keeps one whole badge on screen.
   */
  const BADGE_PX = 26

  const CSS = `
:host {
  all: initial;
  position: fixed;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  z-index: 2147483000;
  /* ── Design tokens ─────────────────────────────────────────────────────
     Two groups. The type tokens fix the ramp: exactly three sizes, anything
     new must map onto one of them, and each leading is the CJK value (one
     value serves both scripts; Latin gets room, Han gets leading). The chrome
     tokens fix the palette so no rule below invents a colour, radius or
     shadow. px on purpose: this overlay is injected into pages whose root
     font-size we do not control, so rem would inherit a foreign scale. */
  --font-ui: system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, monospace;
  --text-body: 14px;
  --text-body-lh: 20px;
  --text-label: 13px;
  --text-label-lh: 20px;
  --text-caption: 12px;
  --text-caption-lh: 18px;
  /* Muted text on the dark chrome: #6b7280 measured ~3.7:1 against #111827,
     under the AA 4.5:1 floor at caption sizes. #9ca3af is ~7:1. */
  --text-dim: #9ca3af;
  /* Surfaces, dark chrome. */
  --chrome: rgba(17, 24, 39, 0.95);
  --chrome-solid: #111827;
  --panel: #0b1220;
  --field: rgba(255, 255, 255, 0.05);
  --fill: rgba(255, 255, 255, 0.06);
  --fill-quiet: rgba(255, 255, 255, 0.04);
  --wash: rgba(255, 255, 255, 0.1);
  --wash-strong: rgba(255, 255, 255, 0.12);
  /* Lines, faint to strong. */
  --line-faint: rgba(255, 255, 255, 0.1);
  --line-soft: rgba(255, 255, 255, 0.14);
  --line: rgba(255, 255, 255, 0.16);
  --line-strong: rgba(255, 255, 255, 0.18);
  /* Ink ramp. */
  --ink: #e5e7eb;
  --ink-hi: #f9fafb;
  --ink-soft: #cbd5e1;
  --ink-faint: #94a3b8;
  --ink-sep: #475569;
  --white: #ffffff;
  /* Accent. */
  --accent: #2563eb;
  --accent-hover: #1d4ed8;
  --accent-line: #3b82f6;
  --accent-ink: #93c5fd;
  --accent-wash: rgba(37, 99, 235, 0.28);
  --accent-wash-strong: rgba(37, 99, 235, 0.85);
  --accent-soft-line: rgba(147, 197, 253, 0.4);
  /* Status: ok (green), warn (amber), danger (red), mute (grey). */
  --ok: #22c55e;
  --ok-marker: #16a34a;
  --ok-ink: #86efac;
  --warn: #f59e0b;
  --warn-ink: #fcd34d;
  --warn-bg: rgba(245, 158, 11, 0.12);
  --warn-line: rgba(245, 158, 11, 0.45);
  --warn-band: rgba(245, 158, 11, 0.22);
  --warn-band-edge: rgba(245, 158, 11, 0.65);
  --pick-bg: rgba(69, 26, 3, 0.96);
  --pick-line: rgba(251, 191, 36, 0.5);
  --pick-ink: #fef3c7;
  --danger: #ef4444;
  --danger-ink: #fca5a5;
  --danger-soft-ink: #fecaca;
  --danger-bg: rgba(185, 28, 28, 0.9);
  --danger-wash: rgba(239, 68, 68, 0.2);
  --mute: #6b7280;
  /* Radii and shadows. */
  --radius-s: 4px;
  --radius-m: 6px;
  --radius-l: 8px;
  --radius-xl: 10px;
  --radius-pill: 999px;
  --shadow-hud: 0 6px 20px rgba(0, 0, 0, 0.35);
  --shadow-panel: 0 12px 28px rgba(0, 0, 0, 0.5);
  --shadow-pop: 0 6px 18px rgba(0, 0, 0, 0.45);
  --shadow-card: 0 10px 24px rgba(0, 0, 0, 0.45);
  --shadow-toast: 0 8px 22px rgba(0, 0, 0, 0.4);
  --shadow-marker: 0 1px 4px rgba(0, 0, 0, 0.4);
  /* Whites that face the page (markers on arbitrary backgrounds). */
  --halo: rgba(255, 255, 255, 0.35);
  --halo-soft: rgba(255, 255, 255, 0.4);
  --halo-strong: rgba(255, 255, 255, 0.55);
  /* Vertical offset for floating HUD chrome (overridden on DSH Desktop below titlebar). */
  --hud-top: 12px;
  --pick-top: 58px;
}
*, *::before, *::after { box-sizing: border-box; }
[f-hidden] { display: none !important; }
/* Icons are the extension's own SVG files (assets/icons/) painted through a
   CSS mask, so the shape follows currentColor like a glyph. Size comes from
   the context; the mask url is set inline by dom.createIcon. */
.icon {
  display: inline-block;
  width: 14px;
  height: 14px;
  background-color: currentColor;
  mask-position: center;
  mask-repeat: no-repeat;
  mask-size: contain;
  -webkit-mask-position: center;
  -webkit-mask-repeat: no-repeat;
  -webkit-mask-size: contain;
  flex: none;
}
.hud {
  position: fixed;
  z-index: 10;
  top: var(--hud-top);
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: min(760px, calc(100vw - 24px));
  padding: 6px 8px;
  border-radius: var(--radius-l);
  background: var(--chrome);
  color: var(--ink);
  box-shadow: var(--shadow-hud);
  border: 1px solid var(--wash-strong);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  pointer-events: auto;
  -webkit-app-region: no-drag;
  app-region: no-drag;
}
.hud-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--mute);
  flex: none;
}
.hud-dot[data-state="ok"] { background: var(--ok); }
.hud-dot[data-state="warn"] { background: var(--warn); }
.hud-dot[data-state="off"] { background: var(--mute); }
.hud-mode { font-weight: 600; white-space: nowrap; flex: none; }
.hud-hint {
  color: var(--text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1 1 auto;
  min-width: 0;
}
.hud-btn {
  flex: none;
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  padding: 4px 7px;
  border-radius: 5px; /* one step under --radius-m: the HUD bar is denser */
  border: 1px solid var(--line-strong);
  background: transparent;
  color: inherit;
  cursor: pointer;
  white-space: nowrap;
  -webkit-app-region: no-drag;
  app-region: no-drag;
}
.hud-btn:hover:not(:disabled) { background: var(--wash-strong); }
.hud-btn:disabled { opacity: 0.45; cursor: default; }
.hud-btn[aria-pressed="true"] { background: var(--accent-wash-strong); border-color: var(--accent-line); }
.hud-btn[data-armed="1"] {
  background: var(--danger-bg);
  border-color: var(--danger);
  color: var(--white);
}
.pick {
  position: fixed;
  z-index: 10;
  top: var(--pick-top);
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: flex-start;
  gap: 10px;
  max-width: min(680px, calc(100vw - 32px));
  padding: 10px 12px;
  border-radius: var(--radius-xl);
  background: var(--pick-bg);
  border: 1px solid var(--pick-line);
  color: var(--pick-ink);
  box-shadow: var(--shadow-card);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  pointer-events: auto;
  -webkit-app-region: no-drag;
  app-region: no-drag;
}
.pick-text { flex: 1 1 auto; white-space: pre-wrap; word-break: break-word; }
.pick-meta {
  flex: none;
  color: var(--warn-ink);
  font-size: var(--text-caption);
  line-height: var(--text-caption-lh);
  text-align: right;
}
/* Layer ladder inside the overlay: outlines (1) sit under markers (3) and their
   cards, labels ride above both (4), and the chrome the user is operating
   (composer 9, HUD and pick banner 10, toasts 11) stays on top of everything.
   Without it, painting order is DOM order — which is why an annotation card
   used to disappear behind the outline of the very thing it describes. */
.hover-box, .marquee {
  position: fixed;
  z-index: 1;
  border: 2px solid var(--accent-line);
  border-radius: 3px; /* hairline rounding on 2px outlines reads as crisp, not soft */
  background: rgba(59, 130, 246, 0.08);
  box-shadow: inset 0 0 0 1px var(--halo);
  pointer-events: none;
}
.marquee { border-style: dashed; background: rgba(59, 130, 246, 0.15); }
/* The locked outline marks what the open composer (or a hovered badge) refers
   to. It is a separate element from the transient hover box so a pointer move
   cannot erase the thing the user is currently describing. */
.locked-box {
  position: fixed;
  z-index: 1;
  border: 2px solid var(--warn);
  border-radius: 3px;
  background: var(--warn-bg);
  box-shadow: inset 0 0 0 1px var(--halo);
  pointer-events: none;
}
.hover-chip[data-locked="1"] { background: #b45309; }
/* A marked text is drawn as one band per line box, in the amber the rest of the
   annotation chrome uses, so the words stay identifiable while the composer
   owns the selection highlight. The underline is the band's own edge: a text
   mark never gets an outline around its paragraph. The alpha is low enough that
   the text under it is still readable. */
.mark-band-layer {
  position: fixed;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  z-index: 1;
  pointer-events: none;
}
.mark-band {
  position: absolute;
  background: var(--warn-band);
  box-shadow: inset 0 -2px 0 var(--warn-band-edge);
  pointer-events: none;
}
.hover-chip {
  position: fixed;
  z-index: 4;
  max-width: min(360px, calc(100vw - 16px));
  padding: 3px 6px;
  border-radius: var(--radius-s);
  background: var(--accent-hover);
  color: var(--white);
  font: var(--text-caption) / var(--text-caption-lh) var(--font-mono);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
}
.cursor-ring {
  position: fixed;
  z-index: 2;
  width: 14px;
  height: 14px;
  margin: -7px 0 0 -7px;
  border-radius: 50%;
  border: 2px solid var(--accent-line);
  background: var(--halo-soft);
  pointer-events: none;
}
/* While Shift arms a text selection there is no element to outline, so the
   pointer carries a teardrop instead: the sharp corner points back at the
   cursor and the body hangs off its bottom-right. */
.shift-drop {
  position: fixed;
  z-index: 2;
  width: 14px;
  height: 14px;
  /* Clear of the OS cursor's own body, which the browser paints over us. */
  margin: 11px 0 0 11px;
  border-radius: 0 50% 50% 50%;
  background: var(--accent);
  box-shadow:
    0 0 0 1.5px rgba(255, 255, 255, 0.92),
    0 2px 6px rgba(0, 0, 0, 0.35);
  pointer-events: none;
}
.composer {
  position: fixed;
  z-index: 9;
  padding: 10px;
  border-radius: var(--radius-xl);
  background: var(--chrome-solid);
  color: var(--ink);
  border: 1px solid var(--line-soft);
  box-shadow: var(--shadow-pop);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  pointer-events: auto;
  -webkit-app-region: no-drag;
  app-region: no-drag;
}
.composer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.composer-kind { color: var(--accent-ink); font-weight: 600; white-space: nowrap; }
.composer-summary {
  color: var(--text-dim);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  max-width: 210px;
  direction: ltr;
}
.composer textarea {
  width: 100%;
  min-height: 64px;
  max-height: 220px;
  resize: vertical;
  padding: 8px;
  border-radius: var(--radius-m);
  border: 1px solid var(--line);
  background: var(--panel);
  color: var(--ink-hi);
  font: var(--text-body) / var(--text-body-lh) var(--font-ui);
  outline: none;
}
.composer textarea:focus { border-color: var(--accent-line); }
.chips { display: flex; flex-wrap: wrap; gap: 4px; margin: 8px 0 0; }
.chip {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--line-soft);
  background: var(--fill);
  color: var(--ink-soft);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  cursor: pointer;
}
.chip[aria-pressed="true"] { background: var(--accent); border-color: var(--accent-line); color: var(--white); }
.composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
}
/* nowrap keeps the foot one line; ellipsis keeps a longer locale inside the card
   instead of painting past its edge at the 240px minimum width. */
.composer-hint {
  color: var(--text-dim);
  font-size: var(--text-caption);
  line-height: var(--text-caption-lh);
  white-space: nowrap;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.composer-actions { display: flex; flex: 0 0 auto; gap: 6px; }
.btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: var(--radius-m);
  border: 1px solid var(--line-strong);
  background: transparent;
  color: var(--ink);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  cursor: pointer;
}
.btn:hover:not(:disabled) { background: var(--wash); }
.btn:disabled { opacity: 0.5; cursor: default; }
.btn-primary { background: var(--accent); border-color: var(--accent-line); color: var(--white); }
.btn-primary:hover:not(:disabled) { background: var(--accent-hover); }
.btn .icon { width: 14px; height: 14px; }
/* Offline alert under the textarea: paired with the disabled send button. */
.composer-alert {
  margin-top: 6px;
  padding: 5px 8px;
  border-radius: var(--radius-m);
  border: 1px solid var(--warn-line);
  background: var(--warn-bg);
  color: var(--warn-ink);
  font-size: var(--text-caption);
  line-height: var(--text-caption-lh);
}
.composer-error {
  margin-top: 6px;
  color: var(--danger-ink);
  font-size: var(--text-caption);
  line-height: var(--text-caption-lh);
  white-space: pre-wrap;
}
/* Target row: one line when collapsed, a flat searchable list when open. The
   row detail (workspace + last activity) only exists on the active row, so the
   list stays one line per session until the user actually inspects one. */
.target { position: relative; margin-top: 8px; }
.target-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  padding: 3px 6px;
  border-radius: var(--radius-m);
  border: 1px solid var(--line-soft);
  background: var(--fill-quiet);
  color: var(--ink);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  text-align: left;
  cursor: pointer;
}
.target-btn:hover { background: var(--wash); }
.target-key { flex: none; color: var(--text-dim); }
.target-value { flex: 1 1 auto; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.target-caret { flex: none; color: var(--text-dim); }
.target-panel {
  position: absolute;
  z-index: 2;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 220px;
  padding: 6px;
  border-radius: var(--radius-l);
  border: 1px solid var(--line);
  background: var(--panel);
  box-shadow: var(--shadow-panel);
  overflow: hidden;
}
/* Both panels — the session picker and the workspace sub-panel — share this
   one layout: 6px gutters, 4px rhythm, rows full width. */
.target-search {
  margin: 0;
  padding: 4px 6px;
  border-radius: var(--radius-m);
  border: 1px solid var(--line-soft);
  background: var(--field);
  color: var(--ink);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  outline: none;
}
.target-list { overflow-y: auto; padding: 0; }
/* One line per row: a height that depends on the pointer makes the list jump
   under the cursor. The workspace lives in .target-tip instead. */
.target-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  width: 100%;
  padding: 5px 6px;
  border: 0;
  border-radius: var(--radius-m);
  background: transparent;
  color: var(--ink);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  text-align: left;
  cursor: pointer;
}
.target-row[data-active="1"] { background: var(--accent-wash); }
.target-row-title { flex: 1 1 auto; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.target-row-time {
  flex: none;
  color: var(--ink-faint);
  font-size: var(--text-caption);
  line-height: var(--text-caption-lh);
  font-variant-numeric: tabular-nums;
}
.target-tip {
  position: absolute;
  z-index: 3;
  max-width: 220px;
  padding: 3px 6px;
  border-radius: var(--radius-m);
  border: 1px solid var(--line-strong);
  background: var(--panel);
  color: var(--ink-soft);
  font: var(--text-caption) / var(--text-caption-lh) var(--font-ui);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
  box-shadow: var(--shadow-pop);
}
.target-empty { padding: 8px 6px; color: var(--text-dim); font-size: var(--text-caption); line-height: var(--text-caption-lh); }
/* The "new session" arm: one pinned action row above the list, and a workspace
   sub-panel that replaces the list while it is open. Same skin as the picker so
   the two read as one control. */
.target-new { margin: 0; color: var(--accent-ink); }
.target-new:disabled { color: var(--text-dim); cursor: not-allowed; }
.target-new-panel {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0;
  overflow-y: auto;
}
.target-new-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
/* One skin for the compact chip buttons of the sub-panel: the back button and
   the browser toolbar's Up / Home. The toolbar pair is a square icon box — its
   label rides in the title/aria-label, not the box. */
.target-back, .target-fs-btn {
  flex: none;
  border: 0;
  border-radius: var(--radius-m);
  background: var(--fill);
  color: var(--ink-soft);
  cursor: pointer;
}
.target-back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
}
.target-fs-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
}
.target-back:hover, .target-fs-btn:hover { background: var(--wash-strong); }
.target-fs-btn:disabled { color: var(--text-dim); cursor: not-allowed; }
.target-back .icon { width: 14px; height: 14px; }
.target-fs-btn .icon { width: 15px; height: 15px; }
/* The head breadcrumb, right aligned: ancestor segments navigate, the
   current one is plain text. */
.target-new-crumb {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  color: var(--text-dim);
  font-size: var(--text-caption);
  line-height: var(--text-caption-lh);
}
.target-new-crumb .icon { width: 12px; height: 12px; color: var(--ink-sep); }
/* One skin for the two breadcrumb-ish link rows: the head's ancestor segments
   and the directory breadcrumb's jumps. */
.target-new-crumb-seg, .target-fs-seg {
  flex: none;
  padding: 1px 2px;
  border: 0;
  border-radius: var(--radius-s);
  background: none;
  color: var(--accent-ink);
  font: inherit;
  cursor: pointer;
}
.target-new-crumb-seg:hover, .target-fs-seg:hover { background: var(--wash); }
.target-new-crumb-here {
  flex: 0 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--ink-soft);
}
/* Level one of the sub-panel: the ＋ row first, then the workspaces. */
.target-new-options {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.target-new-fields {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 4px;
  border-top: 1px solid var(--line-faint);
}
.target-new-label {
  color: var(--text-dim);
  font-size: var(--text-label);
  line-height: var(--text-label-lh);
}
/* One skin for every text input in the sub-panel; the path input swaps the
   family, not the box. */
.target-new-path, .target-new-name, .target-new-title-input {
  padding: 4px 6px;
  border-radius: var(--radius-m);
  border: 1px solid var(--line-soft);
  background: var(--field);
  color: var(--ink);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  outline: none;
}
.target-new-path { font-family: var(--font-mono); }
/* A row whose label is a path (locations, drives) gets the mono face,
   because it is one. */
.target-row-path {
  font-family: var(--font-mono);
  font-size: var(--text-caption);
}
/* The registered-workspace rows: one row, one click, 'existing' semantics.
   The path rides beside the title — a directory's identity, truncated. */
.target-ws:hover { background: var(--accent-wash); }
.target-row-meta {
  flex: none;
  max-width: 55%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--ink-faint);
  font: var(--text-caption) / var(--text-caption-lh) var(--font-mono);
}
/* The directory browser rides on the picker's row skin. */
.target-fs-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 132px;
  overflow-y: auto;
}
/* The browser toolbar: two compact buttons, then the breadcrumb. */
.target-fs-head {
  display: flex;
  align-items: center;
  gap: 4px;
}
.target-fs-crumb {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  color: var(--ink-faint);
  font: var(--text-caption) / var(--text-caption-lh) var(--font-mono);
  /* Long paths shrink from the front: flex-end keeps the tail — the directory
     the user is standing in — and the fade marks where the head was cut. */
  -webkit-mask-image: linear-gradient(to right, transparent, #000 14px);
  mask-image: linear-gradient(to right, transparent, #000 14px);
}
.target-fs-crumb .icon { width: 11px; height: 11px; color: var(--ink-sep); }
.target-fs-sep { flex: none; color: var(--ink-sep); }
.target-fs-here {
  flex: 0 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--ink);
}
/* The result line: label, the registered badge, then the exact path. */
.target-new-result {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}
.target-new-result-label {
  flex: none;
  color: var(--text-dim);
  font-size: var(--text-caption);
  line-height: var(--text-caption-lh);
}
.target-new-result-badge {
  flex: none;
  padding: 0 5px;
  border: 1px solid var(--accent-soft-line);
  border-radius: var(--radius-pill);
  color: var(--accent-ink);
  font-size: var(--text-caption);
  line-height: var(--text-caption-lh);
}
.target-new-result-path {
  flex: 1 1 auto;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--ink);
  font: var(--text-caption) / var(--text-caption-lh) var(--font-mono);
}
.target-new-result-path.is-empty { color: var(--text-dim); }
.target-new-result-path.is-invalid { color: var(--danger-ink); }
.target-new-manual-toggle {
  align-self: flex-start;
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent-ink);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  cursor: pointer;
}
.target-new-manual-toggle:hover { text-decoration: underline; }
.target-new-hint {
  color: var(--text-dim);
  font-size: var(--text-caption);
  line-height: var(--text-caption-lh);
}
/* The confirm button carries the whole action in its label — the exact path
   it will act on — full width so long paths stay honest. */
.target-new-use {
  align-self: stretch;
  padding: 4px 10px;
  border: 0;
  border-radius: var(--radius-m);
  background: var(--accent);
  color: var(--white);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.target-new-use:hover { background: var(--accent-hover); }
.target-new-use:disabled {
  background: var(--wash-strong);
  color: var(--text-dim);
  cursor: not-allowed;
}
.target-new-error {
  color: var(--danger-ink);
  font-size: var(--text-caption);
  line-height: var(--text-caption-lh);
}
.badge {
  position: fixed;
  width: ${BADGE_PX}px;
  height: ${BADGE_PX}px;
  /* Three rounded corners and one square one: the marker reads as a tag that
     points at the thing it belongs to, instead of a floating dot. */
  border-radius: 9px 9px 0 9px;
  /* Markers and their cards sit above the outlines they annotate (see the
     layer ladder on .hover-box / .locked-box below). */
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--accent);
  color: var(--white);
  border: 1px solid var(--halo-strong);
  box-shadow: var(--shadow-marker);
  font: var(--text-caption) / var(--text-caption-lh) var(--font-ui);
  font-variant-numeric: tabular-nums;
  pointer-events: auto;
  cursor: pointer;
  -webkit-app-region: no-drag;
  app-region: no-drag;
}
.badge:focus-visible { outline: 2px solid var(--accent-ink); outline-offset: 1px; }
.badge[data-state="resolved"] { background: var(--ok-marker); }
.badge[data-state="wont_fix"] { background: var(--mute); }
.badge-card {
  display: none;
  position: absolute;
  top: -2px;
  left: ${BADGE_PX + 6}px;
  width: 250px;
  padding: 8px;
  border-radius: var(--radius-l);
  background: var(--chrome-solid);
  color: var(--ink);
  border: 1px solid var(--line);
  box-shadow: var(--shadow-card);
  font: var(--text-body) / var(--text-body-lh) var(--font-ui);
  cursor: auto;
}
/* The 6 px between the marker and its card used to be a dead zone: leaving the
   marker killed :hover before the pointer reached the card. This invisible strip
   belongs to the card, so crossing the gap never leaves the badge's subtree. */
.badge-card::before {
  content: "";
  position: absolute;
  top: -10px;
  bottom: -10px;
  left: -16px;
  width: 16px;
}
.badge[data-flip="1"] .badge-card { left: auto; right: ${BADGE_PX + 6}px; }
.badge[data-flip="1"] .badge-card::before { left: auto; right: -16px; }
.badge[data-open="1"] .badge-card { display: block; }
.badge[data-open="1"] {
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.85), 0 1px 4px rgba(0, 0, 0, 0.4);
}
.badge-card-head { display: flex; align-items: flex-start; gap: 6px; margin-bottom: 6px; }
.badge-card-meta {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--text-dim);
  font-size: var(--text-caption);
  line-height: var(--text-caption-lh);
  font-variant-numeric: tabular-nums;
  /* Localized state and kind labels: no uppercase tracking, or Han glyphs
     would be letter-spaced. */
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.badge-card-del {
  flex: none;
  width: 18px;
  height: 18px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-s);
  border: 1px solid var(--line);
  background: transparent;
  color: var(--text-dim);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  cursor: pointer;
}
.badge-card-del:hover:not(:disabled) {
  background: var(--danger-wash);
  border-color: var(--danger);
  color: var(--danger-soft-ink);
}
.badge-card-del:disabled { opacity: 0.5; cursor: default; }
.badge[data-pending="1"] { opacity: 0.6; }
.badge-card-text { white-space: pre-wrap; word-break: break-word; max-height: 120px; overflow: auto; }
.badge-card-note { margin-top: 6px; color: var(--ok-ink); white-space: pre-wrap; word-break: break-word; }
.badge-card-target {
  margin-top: 6px;
  color: var(--accent-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.toast {
  position: fixed;
  z-index: 11;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  max-width: min(520px, calc(100vw - 24px));
  padding: 7px 12px;
  border-radius: var(--radius-l);
  background: var(--chrome);
  color: var(--ink-hi);
  border: 1px solid var(--line-soft);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  box-shadow: var(--shadow-toast);
  pointer-events: none;
}
.toast[data-tone="error"] { border-color: var(--danger); color: var(--danger-soft-ink); }
.toast[data-tone="ok"] { border-color: var(--ok); }
.ctx-menu {
  position: fixed;
  z-index: 12;
  min-width: 196px;
  max-width: min(320px, calc(100vw - 16px));
  padding: 4px;
  border-radius: var(--radius-l);
  background: var(--chrome-solid);
  color: var(--ink);
  border: 1px solid var(--line-soft);
  box-shadow: var(--shadow-panel);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  pointer-events: auto;
  -webkit-app-region: no-drag;
  app-region: no-drag;
}
.ctx-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 10px;
  border: 0;
  border-radius: var(--radius-m);
  background: transparent;
  color: var(--ink);
  font: var(--text-label) / var(--text-label-lh) var(--font-ui);
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ctx-menu-item:hover:not(:disabled),
.ctx-menu-item:focus-visible {
  background: var(--wash);
  color: var(--ink-hi);
  outline: none;
}
.ctx-menu-item:disabled {
  opacity: 0.45;
  cursor: default;
}
.ctx-menu-sep {
  height: 1px;
  margin: 4px 6px;
  background: var(--line-faint);
}
`

  ui.styles = { BADGE_PX, CSS }
})(globalThis)

// ── src/content/ui/dom.js ──
/**
 * dsh-marker content script 3/4 (ui) — the small, dependency-free helpers.
 *
 * `createElement` is the only node factory the UI uses: it always assigns text
 * through `textContent`, never `innerHTML`, so no page-derived string is ever
 * parsed as HTML. `setVisible` toggles the `[f-hidden]` attribute the
 * stylesheet keys on, which keeps visibility a single CSS decision instead of a
 * `style.display` written from JS.
 */
;(function installUiDom(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})
  const ui = (ns.ui = ns.ui || {})
  if (ui.dom) return

  function createElement(tag, className, text) {
    const element = global.document.createElement(tag)
    if (className) element.className = className
    if (text !== undefined) element.textContent = String(text)
    return element
  }

  /**
   * Build one icon from the extension's own asset files (`assets/icons/`).
   *
   * The SVG ships as a real file, not inline path data, and reaches the page
   * through `runtime.getURL` — the manifest lists the directory in
   * `web_accessible_resources`. Rather than an `<img>` (whose fill cannot
   * follow the text colour), the file becomes a CSS mask over a span, so the
   * icon paints with `currentColor` like any glyph. Without an extension
   * runtime — a plain test harness — the span simply stays empty.
   * @param {string} name asset file name without extension
   */
  function createIcon(name) {
    const span = global.document.createElement('span')
    span.className = `icon icon-${name}`
    const runtime = (global.browser && global.browser.runtime) || (global.chrome && global.chrome.runtime)
    if (runtime && typeof runtime.getURL === 'function') {
      const url = runtime.getURL(`assets/icons/${name}.svg`)
      const masked = `url("${url}")`
      span.style.maskImage = masked
      span.style.webkitMaskImage = masked
    }
    return span
  }

  function setVisible(element, visible) {
    if (!element) return
    if (visible) element.removeAttribute('f-hidden')
    else element.setAttribute('f-hidden', '')
  }

  function clamp(value, minimum, maximum) {
    if (maximum < minimum) return minimum
    return Math.max(minimum, Math.min(value, maximum))
  }

  /** Replace `{name}` placeholders in a translated template. */
  function fill(template, values) {
    return String(template).replace(/\{(\w+)\}/g, (match, key) =>
      values && Object.hasOwn(values, key) ? String(values[key]) : match,
    )
  }

  function badgeLabel(index) {
    return String(Math.max(1, Math.trunc(Number(index) || 1)))
  }

  function viewportSize() {
    return {
      width: Math.max(0, Number(global.innerWidth) || 0),
      height: Math.max(0, Number(global.innerHeight) || 0),
    }
  }

  function scrollOffset() {
    return { x: Number(global.scrollX) || 0, y: Number(global.scrollY) || 0 }
  }

  ui.dom = { createElement, createIcon, setVisible, clamp, fill, badgeLabel, viewportSize, scrollOffset }
})(globalThis)

// ── src/content/ui/overlay.js ──
/**
 * dsh-marker content script 3/4 (ui) — the outlines and guides.
 *
 * Three different things share these nodes: the transient hover box (what is
 * under the pointer right now), the locked outline (what the open composer or a
 * hovered marker is talking about), and the marquee/cursor of a drag. They are
 * separate elements on purpose — the lock must survive pointer movement — and
 * every position is written in viewport pixels, so scrolling only needs a
 * repaint, never a re-measure of the anchor.
 */
;(function installUiOverlay(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})
  const ui = (ns.ui = ns.ui || {})
  if (ui.overlay) return

  /**
   * @param {any} ctx
   */
  function install(ctx) {
    const { state, dom } = ctx
    const { createElement, setVisible, clamp, viewportSize, scrollOffset } = dom

    const hoverBox = createElement('div', 'hover-box')
    const hoverChip = createElement('div', 'hover-chip')
    const marquee = createElement('div', 'marquee')
    const cursorRing = createElement('div', 'cursor-ring')
    const shiftDrop = createElement('div', 'shift-drop')

    const lockedBox = createElement('div', 'locked-box')
    const lockedChip = createElement('div', 'hover-chip')
    lockedChip.dataset.locked = '1'

    /**
     * How far outside the viewport a line still paints. The margin absorbs
     * sub-pixel rounding at the edges and keeps a line that is about to scroll
     * in from appearing a frame late; anything further out is skipped, so the
     * number of painted bands is bounded by the viewport, not by the mark's
     * line count.
     */
    const BAND_CLIP_MARGIN = 64

    /**
     * Whether a projected line box is close enough to the viewport to paint.
     * The chip that labels a locked mark uses the same rule, so "the band you
     * see" and "the line the chip points at" can never disagree.
     * @param {{left:number,top:number,width:number,height:number}} box projected line box
     * @param {{width:number,height:number}} size viewport
     */
    function lineIsVisible(box, size) {
      // Touch counts as inside, so a zero-area line still paints its origin.
      return !(
        box.left + box.width < -BAND_CLIP_MARGIN ||
        box.left > size.width + BAND_CLIP_MARGIN ||
        box.top + box.height < -BAND_CLIP_MARGIN ||
        box.top > size.height + BAND_CLIP_MARGIN
      )
    }

    /**
     * The first line of a locked mark that is on screen, in document
     * coordinates; null when the whole mark is out of view.
     * @param {{x:number,y:number,w:number,h:number}[]} lines document coordinates
     * @param {{x:number,y:number}} scroll
     * @param {{width:number,height:number}} size
     */
    function firstVisibleLine(lines, scroll, size) {
      for (const line of lines) {
        const box = {
          left: line.x - scroll.x,
          top: line.y - scroll.y,
          width: Math.max(0, line.w),
          height: Math.max(0, line.h),
        }
        if (lineIsVisible(box, size)) return line
      }
      return null
    }

    /**
     * One band per line box of a marked text, pooled. There are two painters
     * because two marks coexist while a page is being annotated: the one being
     * written (owned by the locked outline) and the ones already on the page.
     * Rects arrive in document coordinates and are projected here, so scrolling
     * keeps every band on the words it belongs to. Lines outside the viewport
     * (plus `BAND_CLIP_MARGIN`) are skipped without taking a pool slot: a long
     * mark only ever allocates as many bands as can be on screen at once, and
     * every slot a previous paint used is retired by the tail loop below.
     */
    function createBandPainter() {
      const layer = createElement('div', 'mark-band-layer')
      const pool = []
      function paint(lines) {
        const scroll = scrollOffset()
        const size = viewportSize()
        let used = 0
        for (const line of lines) {
          const left = line.x - scroll.x
          const top = line.y - scroll.y
          const width = Math.max(0, line.w)
          const height = Math.max(0, line.h)
          // Touch counts as inside, so a zero-area line still paints its origin.
          if (!lineIsVisible({ left, top, width, height }, size)) continue
          let band = pool[used]
          if (!band) {
            band = createElement('div', 'mark-band')
            pool.push(band)
            layer.appendChild(band)
          }
          band.style.left = `${Math.round(left)}px`
          band.style.top = `${Math.round(top)}px`
          band.style.width = `${Math.round(width)}px`
          band.style.height = `${Math.round(height)}px`
          setVisible(band, true)
          used += 1
        }
        for (let index = used; index < pool.length; index += 1) setVisible(pool[index], false)
      }
      function hide() {
        for (const band of pool) setVisible(band, false)
      }
      return { layer, paint, hide }
    }

    const markBands = createBandPainter()
    const pendingBands = createBandPainter()

    /**
     * Write a chip's label only when it changed. `positionLocked` runs on every
     * scroll event, and rewriting the same text replaces the text node under
     * the chip, which dirties layout right before the `scrollWidth` read that
     * places it - a forced synchronous layout per scroll event for a label
     * that has not moved. An untouched chip answers that read from the
     * engine's cached layout instead.
     */
    function setChipText(chip, label) {
      if (chip.textContent === label) return
      chip.textContent = label
    }

    function setHover(info) {
      if (!info || state.hidden) {
        state.hoverVisible = false
        setVisible(hoverBox, false)
        setVisible(hoverChip, false)
        return
      }
      const rect = info.rect || { x: 0, y: 0, w: 0, h: 0 }
      const size = viewportSize()
      hoverBox.style.left = `${Math.round(rect.x)}px`
      hoverBox.style.top = `${Math.round(rect.y)}px`
      hoverBox.style.width = `${Math.max(0, Math.round(rect.w))}px`
      hoverBox.style.height = `${Math.max(0, Math.round(rect.h))}px`
      setVisible(hoverBox, true)
      state.hoverVisible = true

      setChipText(hoverChip, String(info.label || ''))
      // Measure the chip after layout so it never leaves the viewport.
      const chipWidth = Math.min(hoverChip.scrollWidth || 120, size.width - 16)
      let left = rect.x
      left = clamp(left, 8, Math.max(8, size.width - chipWidth - 8))
      let top = rect.y - 22
      if (top < 8) top = rect.y + rect.h + 4
      hoverChip.style.left = `${Math.round(left)}px`
      hoverChip.style.top = `${Math.round(Math.max(4, top))}px`
      setVisible(hoverChip, true)
    }

    /**
     * Paint the persistent outline that says "this is the thing you are
     * talking about". Unlike the hover box it survives pointer movement, and it
     * is owned by whoever set it, so a badge hover cannot steal the outline the
     * open composer is using.
     * @param {{x:number,y:number,w:number,h:number}|null} rect viewport rect
     * @param {string} [label]
     * @param {'composer'|'badge'} [holder]
     * @param {{x:number,y:number,w:number,h:number}|null} [pageRect] document rect, re-projected on scroll
     * @param {{x:number,y:number,w:number,h:number}[]|null} [lines] per-line document
     *   rects of a marked text; when present the bands replace the box, because
     *   a single rectangle around a paragraph says nothing about which words
     *   were marked
     */
    function setLocked(rect, label, holder, pageRect, lines) {
      if (!rect) {
        clearLocked(holder)
        return
      }
      state.lockHolder = holder || 'composer'
      state.lockedRect = { ...rect }
      state.lockedPageRect = pageRect ? { ...pageRect } : null
      state.lockedLines = Array.isArray(lines) && lines.length > 0 ? lines.map((line) => ({ ...line })) : null
      state.lockedLabel = String(label || '')
      positionLocked()
    }

    /** @param {'composer'|'badge'} [holder] omit to clear whoever holds it */
    function clearLocked(holder) {
      if (state.lockHolder === null) return
      if (holder !== undefined && holder !== state.lockHolder) return
      state.lockHolder = null
      state.lockedRect = null
      state.lockedPageRect = null
      state.lockedLines = null
      state.lockedLabel = ''
      setVisible(lockedBox, false)
      setVisible(lockedChip, false)
      pendingBands.hide()
    }

    /**
     * The annotations already on the page, as line boxes in document
     * coordinates. While the page is being annotated the page may not carry our
     * `<mark>` elements, so the overlay draws every mark itself; at rest it only
     * draws the one badge that is hovered, on top of the page's own faint mark,
     * which is what makes "active" read as stronger and underlined.
     * @param {{id:string, lines:{x:number,y:number,w:number,h:number}[]}[]|null} items
     */
    function setMarkBands(items) {
      const lines = []
      for (const item of items || []) {
        for (const line of item.lines || []) lines.push({ ...line })
      }
      state.markLines = lines
      positionMarks()
    }

    /** Re-project the painted annotations on scroll or resize. */
    function positionMarks() {
      if (state.hidden || state.markLines.length === 0) {
        markBands.hide()
        return
      }
      markBands.paint(state.markLines)
    }

    function positionLocked() {
      if (state.lockHolder === null || state.hidden) {
        setVisible(lockedBox, false)
        setVisible(lockedChip, false)
        pendingBands.hide()
        return
      }
      const size = viewportSize()
      const scroll = scrollOffset()
      let rect = state.lockedRect || { x: 0, y: 0, w: 0, h: 0 }
      if (state.lockedPageRect !== null) {
        rect = {
          x: state.lockedPageRect.x - scroll.x,
          y: state.lockedPageRect.y - scroll.y,
          w: state.lockedPageRect.w,
          h: state.lockedPageRect.h,
        }
      }
      // A marked text is drawn as its line boxes; anything else as one outline.
      const lines = state.lockedLines
      if (lines !== null) {
        setVisible(lockedBox, false)
        pendingBands.paint(lines)
        // The chip follows the first line the painter could draw, not the
        // mark's first line: after scrolling a long mark half out of the
        // viewport its opening line may be far above, and a chip anchored there
        // would be pinned to the top edge (or below the fold) with no band in
        // sight. No line on screen means nothing to label.
        const first = firstVisibleLine(lines, scroll, size)
        if (first === null) {
          setVisible(lockedChip, false)
          return
        }
        rect = { x: first.x - scroll.x, y: first.y - scroll.y, w: first.w, h: first.h }
      } else {
        pendingBands.hide()
        lockedBox.style.left = `${Math.round(rect.x)}px`
        lockedBox.style.top = `${Math.round(rect.y)}px`
        lockedBox.style.width = `${Math.max(0, Math.round(rect.w))}px`
        lockedBox.style.height = `${Math.max(0, Math.round(rect.h))}px`
        setVisible(lockedBox, true)
      }

      setChipText(lockedChip, state.lockedLabel)
      setVisible(lockedChip, state.lockedLabel !== '')
      if (state.lockedLabel === '') return
      const chipWidth = Math.min(lockedChip.scrollWidth || 120, size.width - 16)
      const left = clamp(rect.x, 8, Math.max(8, size.width - chipWidth - 8))
      let top = rect.y - 22
      if (top < 8) top = rect.y + rect.h + 4
      lockedChip.style.left = `${Math.round(left)}px`
      lockedChip.style.top = `${Math.round(Math.max(4, top))}px`
    }

    function setMarquee(rect) {
      if (!rect || state.hidden) {
        state.marqueeVisible = false
        setVisible(marquee, false)
        return
      }
      marquee.style.left = `${Math.round(rect.x)}px`
      marquee.style.top = `${Math.round(rect.y)}px`
      marquee.style.width = `${Math.max(0, Math.round(rect.w))}px`
      marquee.style.height = `${Math.max(0, Math.round(rect.h))}px`
      setVisible(marquee, true)
      state.marqueeVisible = true
    }

    function setCursor(point) {
      if (!point || state.hidden || !state.hudVisible) {
        setVisible(cursorRing, false)
        return
      }
      cursorRing.style.left = `${Math.round(point.x)}px`
      cursorRing.style.top = `${Math.round(point.y)}px`
      setVisible(cursorRing, true)
    }

    /**
     * The teardrop that hangs off the pointer while a text selection is armed:
     * nothing on the page is the subject yet, only the gesture is, so the drop
     * replaces the element outline and the cursor ring.
     * @param {{x:number,y:number}|null} point viewport point
     */
    function setShiftDrop(point) {
      if (!point || state.hidden) {
        setVisible(shiftDrop, false)
        return
      }
      shiftDrop.style.left = `${Math.round(point.x)}px`
      shiftDrop.style.top = `${Math.round(point.y)}px`
      setVisible(shiftDrop, true)
    }

    /**
     * Initial paint: the hover guide, the marquee and the cursor ring appear
     * only while a gesture is running.
     */
    function hideTransient() {
      setVisible(hoverBox, false)
      setVisible(hoverChip, false)
      setVisible(marquee, false)
      setVisible(cursorRing, false)
      setVisible(shiftDrop, false)
    }

    return {
      hoverBox,
      hoverChip,
      marquee,
      cursorRing,
      shiftDrop,
      lockedBox,
      lockedChip,
      markBandLayer: markBands.layer,
      pendingBandLayer: pendingBands.layer,
      setHover,
      setLocked,
      clearLocked,
      positionLocked,
      setMarkBands,
      positionMarks,
      setMarquee,
      setCursor,
      setShiftDrop,
      hideTransient,
    }
  }

  ui.overlay = { install }
})(globalThis)

// ── src/content/ui/hud.js ──
/**
 * dsh-marker content script 3/4 (ui) — the HUD, the pick banner and toasts.
 *
 * The HUD is the only chrome that tells the user which mode is armed and what
 * the gesture is, so it is also where the bulk-clear actions live. Those are
 * destructive, which is why `清空全部` arms on the first click and only deletes
 * on the second: the same button that shows the count is the one that asks for
 * confirmation.
 */
;(function installUiHud(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})
  const ui = (ns.ui = ns.ui || {})
  if (ui.hud) return

  /**
   * @param {any} ctx
   */
  function install(ctx) {
    const { t, state, handlers, dom } = ctx
    const { createElement, setVisible, fill } = dom

    /** Whether a page right-click also leaves the mode (a preference). */
    let rightClickExits = true
    const hud = createElement('div', 'hud')
    const hudDot = createElement('span', 'hud-dot')
    const hudMode = createElement('span', 'hud-mode')
    const hudHint = createElement('span', 'hud-hint')
    const hudClearResolved = createElement('button', 'hud-btn')
    hudClearResolved.type = 'button'
    const hudClearAll = createElement('button', 'hud-btn')
    hudClearAll.type = 'button'
    const hudToggle = createElement('button', 'hud-btn')
    hudToggle.type = 'button'
    const hudExit = createElement('button', 'hud-btn', 'Esc')
    hudExit.type = 'button'
    hudExit.title = t('exit')
    hud.append(hudDot, hudMode, hudHint, hudClearResolved, hudClearAll, hudToggle, hudExit)

    const pick = createElement('div', 'pick')
    const pickText = createElement('div', 'pick-text')
    const pickMeta = createElement('div', 'pick-meta')
    pick.append(pickText, pickMeta)

    const toastNode = createElement('div', 'toast')

    function modeLabel() {
      if (state.mode === 'selection') return t('modeSelection')
      if (state.mode === 'element') return t('modeElement')
      if (state.mode === 'region') return t('modeRegion')
      return t('modeAuto')
    }

    function hintLabel() {
      if (state.mode === 'selection') return t('hintSelection')
      if (state.mode === 'element') return t('hintElement')
      if (state.mode === 'region') return t('hintRegion')
      return t('hintAuto')
    }

    function syncHud() {
      setVisible(hud, state.hudVisible)
      hudMode.textContent = modeLabel()
      hudHint.textContent = hintLabel()
      hudDot.dataset.state = state.connected === 'ok' || state.connected === 'warn' ? state.connected : 'off'
      hudToggle.textContent = state.hidden ? t('showLayers') : t('hideLayers')
      hudToggle.setAttribute('aria-pressed', state.hidden ? 'true' : 'false')
      hudToggle.title = hudToggle.textContent
      hudExit.title = rightClickExits ? t('exitRightClick') : t('exit')
      syncClearButtons()
    }

    function clearProgressLabel() {
      if (state.clearTotal <= 0) return t('clearing')
      return `${t('clearing')} ${Math.min(state.clearProgress, state.clearTotal)}/${state.clearTotal}`
    }

    function countLabel(label, count) {
      return count > 0 ? `${label} (${count})` : label
    }

    /**
     * The two bulk actions live in the HUD and only exist while annotation mode
     * is on. `清空全部` is destructive enough to need a second click: the first
     * click arms it for a few seconds, the second one deletes.
     */
    function syncClearButtons() {
      const counts = state.counts
      const busy = state.clearing !== ''
      const armed = state.clearArmed === 'all'
      // Hidden layers cannot be reviewed before deleting them, so the bulk
      // actions only exist while the markers are on screen.
      const hasAnything = counts.total > 0 && !state.hidden
      setVisible(hudClearResolved, hasAnything)
      setVisible(hudClearAll, hasAnything)
      hudClearResolved.textContent =
        state.clearing === 'resolved' ? clearProgressLabel() : countLabel(t('clearResolved'), counts.resolved)
      hudClearResolved.disabled = busy || counts.resolved === 0
      hudClearResolved.title = t('clearResolved')
      if (state.clearing === 'all') hudClearAll.textContent = clearProgressLabel()
      else if (armed) hudClearAll.textContent = fill(t('clearConfirm'), { n: counts.total })
      else hudClearAll.textContent = countLabel(t('clearAll'), counts.total)
      hudClearAll.disabled = busy || counts.total === 0
      hudClearAll.dataset.armed = armed ? '1' : '0'
      hudClearAll.title = armed ? fill(t('clearConfirm'), { n: counts.total }) : t('clearAll')
    }

    function disarmClear() {
      if (state.clearTimer) {
        ctx.global.clearTimeout(state.clearTimer)
        state.clearTimer = 0
      }
      if (state.clearArmed === '') return
      state.clearArmed = ''
      syncClearButtons()
    }

    function armClear() {
      state.clearArmed = 'all'
      syncClearButtons()
      if (state.clearTimer) ctx.global.clearTimeout(state.clearTimer)
      state.clearTimer = ctx.global.setTimeout(() => {
        state.clearTimer = 0
        disarmClear()
      }, 5000)
    }

    function setHud(options) {
      const next = options || {}
      if (next.visible !== undefined) {
        const wasVisible = state.hudVisible
        state.hudVisible = next.visible === true
        // Leaving annotation mode must not leave a pinned card (or an armed
        // bulk delete) pointing at a HUD that is gone.
        if (wasVisible && !state.hudVisible) {
          ctx.badges.closeAllBadgeCards()
          disarmClear()
        }
      }
      if (next.mode !== undefined) state.mode = next.mode || 'auto'
      if (next.connected !== undefined) state.connected = next.connected || ''
      if (next.counts !== undefined) {
        const counts = next.counts || {}
        state.counts = {
          total: Math.max(0, Math.trunc(Number(counts.total) || 0)),
          resolved: Math.max(0, Math.trunc(Number(counts.resolved) || 0)),
        }
        if (state.counts.total === 0) disarmClear()
      }
      syncHud()
    }

    function setPickBanner(info) {
      if (!info) {
        setVisible(pick, false)
        return
      }
      pickText.textContent = String(info.prompt || '')
      const parts = [t('pickTitle')]
      if (info.mode && info.mode !== 'auto') parts.push(modeLabelFor(info.mode))
      parts.push(t('pickCancelHint'))
      pickMeta.textContent = parts.join(' · ')
      setVisible(pick, true)
    }

    function modeLabelFor(mode) {
      if (mode === 'selection') return t('modeSelection')
      if (mode === 'element') return t('modeElement')
      if (mode === 'region') return t('modeRegion')
      return t('modeAuto')
    }

    /**
     * Write one transient line into the toast element. It is named for what it
     * does because `toast` below is the element, and appending the wrong one to
     * the shadow root turns a function into page text.
     */
    function showToast(message, tone) {
      const text = String(message || '')
      if (text === '') return
      toastNode.textContent = text
      toastNode.dataset.tone = tone === 'error' ? 'error' : tone === 'ok' ? 'ok' : 'info'
      setVisible(toastNode, true)
      if (state.toastTimer) ctx.global.clearTimeout(state.toastTimer)
      state.toastTimer = ctx.global.setTimeout(() => {
        state.toastTimer = 0
        setVisible(toastNode, false)
      }, 2800)
    }

    /** @param {boolean} busy @param {'all'|'resolved'} [kind] */
    function setClearBusy(busy, kind) {
      state.clearing = busy === true ? (kind === 'all' ? 'all' : 'resolved') : ''
      if (busy !== true) {
        state.clearProgress = 0
        state.clearTotal = 0
      }
      syncClearButtons()
    }

    function setClearProgress(done, total) {
      state.clearProgress = Math.max(0, Math.trunc(Number(done) || 0))
      state.clearTotal = Math.max(0, Math.trunc(Number(total) || 0))
      syncClearButtons()
    }

    /** Initial paint: the HUD, the pick banner and the toast appear on demand. */
    function hide() {
      setVisible(hud, false)
      setVisible(pick, false)
      setVisible(toastNode, false)
    }

    hud.addEventListener('click', (event) => event.stopPropagation())
    pick.addEventListener('click', (event) => event.stopPropagation())

    hudToggle.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      handlers.onToggleHidden()
    })
    hudExit.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      handlers.onExit()
    })
    hudClearResolved.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (state.clearing !== '' || state.counts.resolved === 0) return
      disarmClear()
      handlers.onClear('resolved')
    })
    hudClearAll.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (state.clearing !== '' || state.counts.total === 0) return
      if (state.clearArmed === 'all') {
        disarmClear()
        handlers.onClear('all')
        return
      }
      armClear()
    })

    // The three nodes are exported under their CSS class names (`node` and
    // `pick` above, `toast` here) because `index.js` appends them to the shadow
    // root; `showToast` is the one that writes into the toast. Handing the
    // function to `append()` instead of the element does not throw — it
    // stringifies the body into the page — so the two names stay distinct.
    /** Adopt the exit preferences; the tooltip must not advertise a dead gesture. */
    function setExitGestures(options) {
      rightClickExits = !options || options.rightClickExit !== false
      hudExit.title = rightClickExits ? t('exitRightClick') : t('exit')
    }

    return {
      node: hud,
      pick,
      toast: toastNode,
      syncHud,
      setHud,
      setPickBanner,
      setClearBusy,
      setClearProgress,
      disarmClear,
      setExitGestures,
      showToast,
      hide,
    }
  }

  ui.hud = { install }
})(globalThis)

// ── src/content/ui/target.js ──
/**
 * dsh-marker content script 3/4 (ui) — the session target picker.
 *
 * An annotation is stored for a page, not for a Session, so the composer has to
 * ask where the mention goes. The Host owns the catalog: this part only renders
 * what `setTargets` was given, filters it locally, and reports the chosen id
 * back — a failure to read the list must never block writing the annotation.
 * The picker owns its own reset so the composer does not have to know which
 * nodes or flags are involved in opening and closing it.
 *
 * The picker's second arm is "new session", and its panel mirrors the
 * picker's own shape (D26): the workspace list first — the ＋ 新建工作区 row
 * pinned above the registered workspaces, one click on a workspace targeting
 * that exact record the way DSH itself would (`existing` + id) — and the ＋
 * row opening the creation form one level deeper. That form is the directory
 * browser: the host's real tree via `/ext/anno/dirs` (M4.7b), starting from
 * the locations view (home, drives) and reaching any absolute path through
 * the breadcrumb. Registration is a property of the directory the user
 * stands on, shown inline: confirming a registered directory targets that
 * workspace (`existing`), any other path registers it (`new` + path). The
 * result line and the confirm button always name the exact path being acted
 * on; a host that cannot browse gets the typed absolute path (checked
 * against the shared protocol rules) instead. The choice travels to
 * `main.js` through `handlers.onTargetNew`.
 */
;(function installUiTarget(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})
  const ui = (ns.ui = ns.ui || {})
  if (ui.target) return

  /**
   * @param {any} ctx
   */
  function install(ctx) {
    const { t, state, handlers, dom } = ctx
    const { createElement, createIcon, setVisible, fill } = dom

    const target = createElement('div', 'target')
    const targetButton = createElement('button', 'target-btn')
    targetButton.type = 'button'
    const targetKey = createElement('span', 'target-key', t('targetChoose'))
    const targetValue = createElement('span', 'target-value', '')
    const targetCaret = createElement('span', 'target-caret', '▾')
    targetButton.append(targetKey, targetValue, targetCaret)
    const targetPanel = createElement('div', 'target-panel')
    const targetSearch = createElement('input', 'target-search')
    targetSearch.type = 'search'
    targetSearch.setAttribute('aria-label', t('targetSearch'))
    targetSearch.placeholder = t('targetSearch')
    const targetList = createElement('div', 'target-list')
    targetList.setAttribute('role', 'listbox')

    // The "new session" arm lives above the list: it is an action, not one of
    // the options, so it never takes part in the listbox's arrow navigation —
    // a keyboard user reaches it with Tab, exactly like the search field.
    const targetNewRow = createElement('button', 'target-row target-new')
    targetNewRow.type = 'button'
    targetNewRow.append(createElement('span', 'target-row-title', t('targetNewRow')))

    // The new-session sub-panel replaces the list while it is open: it is one
    // directory browser — navigate anywhere on the host, and the result line
    // always names the exact path the confirm button will act on.
    const targetNewPanel = createElement('div', 'target-new-panel')
    const targetNewHead = createElement('div', 'target-new-head')
    const targetNewBack = createElement('button', 'target-back')
    targetNewBack.type = 'button'
    targetNewBack.append(createIcon('arrow-back'), createElement('span', 'target-back-text', t('targetBack')))
    // The head is a real breadcrumb — 新建会话 › 工作区 › 位置 — right aligned,
    // every ancestor segment one click away.
    const targetNewCrumb = createElement('nav', 'target-new-crumb')
    targetNewHead.append(targetNewBack, targetNewCrumb)
    const targetNewFields = createElement('div', 'target-new-fields')
    // Level one mirrors the session picker itself: the ＋ 新建工作区 row
    // first, then the registered workspaces — one click targets a workspace,
    // the ＋ row goes one level deeper. Client-side catalog data, so the list
    // works on every Host.
    const targetNewOptions = createElement('div', 'target-new-options')
    // The browser toolbar: climb one level, jump to the host home, and the
    // breadcrumb of ancestors — every segment is a jump, the current directory
    // is plain text. Together with the locations view this reaches any absolute
    // path the host can read.
    // The browser toolbar: two icon buttons (labelled for the tooltip) and the
    // directory breadcrumb.
    const fsToolbar = createElement('div', 'target-fs-head')
    const fsUp = createElement('button', 'target-fs-btn')
    fsUp.type = 'button'
    fsUp.append(createIcon('arrow-upward'))
    fsUp.title = t('fsUp')
    fsUp.setAttribute('aria-label', t('fsUp'))
    const fsHomeBtn = createElement('button', 'target-fs-btn')
    fsHomeBtn.type = 'button'
    fsHomeBtn.append(createIcon('home'))
    fsHomeBtn.title = t('fsHome')
    fsHomeBtn.setAttribute('aria-label', t('fsHome'))
    const fsCrumb = createElement('nav', 'target-fs-crumb')
    fsToolbar.append(fsUp, fsHomeBtn, fsCrumb)
    const fsList = createElement('div', 'target-fs-list')
    const nameLabel = createElement('label', 'target-new-label', t('workspaceNameLabel'))
    const nameInput = createElement('input', 'target-new-name')
    nameInput.type = 'text'
    nameInput.placeholder = t('workspaceNamePlaceholder')
    nameInput.setAttribute('aria-label', t('workspaceNameLabel'))
    nameInput.spellcheck = false
    // The one line the whole arm exists for: the exact absolute path the
    // confirm button will act on, recomputed live while browsing or typing —
    // with the registered-workspace badge when the host already knows it.
    const resultRow = createElement('div', 'target-new-result')
    const resultLabel = createElement('span', 'target-new-result-label', t('workspaceResultLabel'))
    const resultBadge = createElement('span', 'target-new-result-badge', t('workspaceRegistered'))
    const resultPath = createElement('span', 'target-new-result-path', '')
    resultRow.append(resultLabel, resultBadge, resultPath)
    const titleLabel = createElement('label', 'target-new-label', t('workspaceTitleLabel'))
    const titleInput = createElement('input', 'target-new-title-input')
    titleInput.type = 'text'
    titleInput.placeholder = t('workspaceTitleLabel')
    titleInput.setAttribute('aria-label', t('workspaceTitleLabel'))
    titleInput.spellcheck = false
    const targetNewUse = createElement('button', 'target-new-use', t('workspaceChooseLocation'))
    targetNewUse.type = 'button'
    // The typed path is the degraded mode (D26): the only flow on a host that
    // cannot browse, and a power shortcut behind a two-way toggle on one that
    // can — never a dead end.
    const manualToggle = createElement('button', 'target-new-manual-toggle', t('manualToType'))
    manualToggle.type = 'button'
    const pathLabel = createElement('label', 'target-new-label', t('workspacePathLabel'))
    const pathInput = createElement('input', 'target-new-path')
    pathInput.type = 'text'
    pathInput.placeholder = t('workspacePathPlaceholder')
    pathInput.setAttribute('aria-label', t('workspacePathLabel'))
    pathInput.spellcheck = false
    const manualHint = createElement('div', 'target-new-hint', t('fsManualHint'))
    targetNewFields.append(
      fsToolbar,
      fsList,
      nameLabel,
      nameInput,
      resultRow,
      titleLabel,
      titleInput,
      targetNewUse,
      manualToggle,
      pathLabel,
      pathInput,
      manualHint,
    )
    const targetNewError = createElement('div', 'target-new-error')
    targetNewPanel.append(targetNewHead, targetNewOptions, targetNewFields, targetNewError)
    setVisible(targetNewPanel, false)

    const targetTip = createElement('div', 'target-tip')
    // Absolute and pointer-events:none: it must never take part in layout, or
    // showing it would move the rows under the pointer.
    setVisible(targetTip, false)
    targetPanel.append(targetSearch, targetNewRow, targetList, targetNewPanel)
    target.append(targetButton, targetPanel, targetTip)
    setVisible(targetPanel, false)
    setVisible(target, false)

    /** @param {number} ms */
    function relativeAge(ms) {
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return ''
      const seconds = Math.max(0, Math.round((Date.now() - ms) / 1000))
      if (seconds < 60) return t('timeNow')
      const minutes = Math.round(seconds / 60)
      if (minutes < 60) return fill(t('timeMinutes'), { n: minutes })
      const hours = Math.round(minutes / 60)
      if (hours < 24) return fill(t('timeHours'), { n: hours })
      return fill(t('timeDays'), { n: Math.round(hours / 24) })
    }

    /** @param {any} item */
    function targetTitle(item) {
      const title = String((item && item.title) || '').trim()
      if (title !== '') return title
      // An untitled Session is common (titles are a separate fold and can be
      // missing); a raw uuid tells the user nothing.
      const workspace = item && typeof item.workspace === 'object' && item.workspace !== null ? item.workspace : null
      const name = String((workspace && workspace.title) || '').trim()
      return name === '' ? t('targetUntitled') : `${name} · ${t('targetUntitled')}`
    }

    /** The workspace a row belongs to, or '' when the Host did not record one. */
    function targetWorkspace(item) {
      const workspace = item && typeof item.workspace === 'object' && item.workspace !== null ? item.workspace : null
      return String((workspace && workspace.title) || '').trim()
    }

    /**
     * Point the tooltip at one row, without touching layout.
     *
     * Rows are single-line by design: a detail line that appears on hover used
     * to change the list's height, which made the row slide out from under the
     * pointer. The workspace therefore lives in a floating bubble, and which
     * side it takes depends on the room that row has.
     * @param {HTMLElement | null} row
     * @param {any} [item]
     */
    function showTargetTip(row, item) {
      const workspace = targetWorkspace(item)
      if (row === null || workspace === '') {
        setVisible(targetTip, false)
        return
      }
      targetTip.textContent = workspace
      setVisible(targetTip, true)
      const rowRect = row.getBoundingClientRect()
      // The tip is a child of `.target` — its offset parent, and the same box the
      // panel is positioned in. Measuring against the panel instead shifted the
      // bubble up by the button's height, so it sat on the previous row and fell
      // off the clip on the first one.
      const baseRect = target.getBoundingClientRect()
      const width = targetTip.offsetWidth || 120
      const fitsRight = baseRect.right + 8 + width <= document.documentElement.clientWidth - 8
      targetTip.style.top = `${Math.round(rowRect.top - baseRect.top + (rowRect.height - targetTip.offsetHeight) / 2)}px`
      targetTip.style.left = fitsRight ? `${Math.round(baseRect.width + 8)}px` : `${Math.round(-width - 8)}px`
      targetTip.dataset.side = fitsRight ? 'right' : 'left'
    }

    /** @param {number} index */
    function highlight(index) {
      let activeRow = null
      let activeItem
      for (const [at, row] of [...targetList.children].entries()) {
        if (!(row instanceof HTMLElement)) continue
        const on = at === index
        row.dataset.active = on ? '1' : '0'
        if (on) {
          activeRow = row
          activeItem = visibleTargets()[index]
        }
      }
      showTargetTip(activeRow, activeItem)
      return activeRow
    }

    function visibleTargets() {
      const needle = state.targetQuery.trim().toLowerCase()
      if (needle === '') return state.targets
      return state.targets.filter((item) => {
        const workspace = item && typeof item.workspace === 'object' && item.workspace !== null ? item.workspace : null
        return [targetTitle(item), String(item.id), item.cwd || '', workspace?.title || '', workspace?.path || ''].some(
          (value) => String(value).toLowerCase().includes(needle),
        )
      })
    }

    function renderTargetButton() {
      if (state.targetMode === 'new') {
        targetValue.textContent = fill(t('newSessionLabel'), { name: newSessionName() })
        // The full path is the one fact worth hovering for: the last segment
        // alone cannot say where the workspace lives.
        targetButton.title = String(state.newPath || t('targetNew'))
        return
      }
      const current = state.targets.find((item) => item.id === state.targetId)
      targetValue.textContent = current ? targetTitle(current) : state.targetNote || t('targetLatest')
      targetButton.title = current ? targetWorkspace(current) || targetTitle(current) : t('targetHint')
    }

    // ── the "new session" arm ────────────────────────────────────────────────

    /** Workspace rows the Host reported; an older host sends none, which is fine. */
    function workspaces() {
      return Array.isArray(state.workspaces) ? state.workspaces : []
    }

    /**
     * The breadcrumb chain from the filesystem top down to `path`, inclusive:
     * `['D:\\', 'D:\\coding']`, `['/', '/home', '/home/u']`. Every entry but
     * the last is a jump target; the last is where the user stands.
     * @param {string} path
     * @returns {string[]}
     */
    function crumbChain(path) {
      const chain = []
      let current = path
      while (typeof current === 'string' && current !== '') {
        chain.unshift(current)
        current = parentDirectory(current) ?? ''
      }
      return chain
    }

    /**
     * One step up from a host path, or `null` at a root. Windows and POSIX
     * shapes both parse, because the registry reports the host's own separators.
     * @param {string} path
     * @returns {string | null}
     */
    function parentDirectory(path) {
      const trimmed = path.replace(/[\\/]+$/, '')
      if (trimmed === '') return null
      if (/^[A-Za-z]:$/.test(trimmed)) return null
      const cut = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'))
      if (cut < 0) return null
      if (cut === 0) return '/'
      const parent = trimmed.slice(0, cut)
      return /^[A-Za-z]:$/.test(parent) ? `${parent}\\` : parent
    }

    /**
     * Join one folder name onto a location, keeping the separator the location
     * itself uses, so the host always receives a native path.
     * @param {string} anchor
     * @param {string} name
     * @returns {string}
     */
    function joinPath(anchor, name) {
      const windows = anchor.includes('\\') || /^[A-Za-z]:/.test(anchor)
      const separator = windows ? '\\' : '/'
      const base = anchor.replace(/[\\/]+$/, '')
      if (base === '') return `${separator}${name}`
      return `${base}${separator}${name}`
    }

    /** The short name a breadcrumb segment shows; roots show as themselves. */
    function lastSegment(path) {
      const segments = path.split(/[\\/]/).filter((part) => part !== '')
      return segments[segments.length - 1] ?? path
    }

    /** A folder name is one path segment, never a path or a dot-directory. */
    function isBadName(name) {
      return name === '.' || name === '..' || /[\\/]/.test(name) || name.includes('\0')
    }

    /**
     * What the composer's send button will ask the background to create, or
     * `null` when the target is an existing Session after all.
     * @returns {{ mode: string, workspaceId: string, path: string, title: string } | null}
     */
    function newChoice() {
      if (state.targetMode !== 'new') return null
      return {
        mode: state.newMode || 'default',
        workspaceId: String(state.newWorkspaceId || ''),
        path: String(state.newPath || ''),
        title: String(state.newTitle || ''),
      }
    }

    /** The workspace name shown on the target button once a choice is made. */
    function newSessionName() {
      if (state.newMode === 'existing') {
        const workspace = workspaces().find((item) => item && item.id === state.newWorkspaceId)
        return String((workspace && (workspace.title || workspace.path)) || t('targetNew'))
      }
      if (state.newMode === 'new') {
        const path = String(state.newPath || '').trim()
        const segment = path
          .split(/[\\/]/)
          .filter((part) => part !== '')
          .pop()
        return segment || t('targetNew')
      }
      return t('targetNew')
    }

    /** @param {string} mode @param {string} [workspaceId] */
    function confirmNewSession(mode, workspaceId) {
      state.targetMode = 'new'
      state.newMode = mode
      state.newWorkspaceId = String(workspaceId || '')
      state.targetId = ''
      state.targetNote = ''
      closeTargetPanel()
      renderTargetButton()
      if (typeof handlers.onTargetNew === 'function') handlers.onTargetNew(newChoice())
    }

    /** Leave the new-session arm without choosing anything. */
    function abandonNewSession() {
      if (state.targetMode !== 'new') return
      state.targetMode = 'pick'
      state.newMode = 'default'
      state.newWorkspaceId = ''
      renderTargetButton()
      if (typeof handlers.onTargetNew === 'function') handlers.onTargetNew(null)
    }

    /** Windows-style paths compare the way their filesystem does. */
    function pathKey(path) {
      const trimmed = String(path).replace(/[\\/]+$/, '')
      return trimmed.includes('\\') || /^[A-Za-z]:/.test(trimmed) ? trimmed.toLowerCase() : trimmed
    }

    /**
     * The registered workspace standing at `path`, if any. Registration is a
     * property of the directory, not a choice the user makes: confirming a
     * registered directory targets that exact workspace record — the same one
     * DSH itself would use — instead of registering it a second time.
     * @param {string} path
     */
    function workspaceAt(path) {
      return (
        workspaces().find((item) => item && typeof item.path === 'string' && pathKey(item.path) === pathKey(path)) ??
        null
      )
    }

    /**
     * The sub-panel is two levels, the same shape as the picker itself: the
     * workspace list, then the creation form the ＋ row opens.
     */
    function renderNewSessionPanel() {
      const creating = state.newMode === 'new'
      setVisible(targetNewOptions, !creating)
      setVisible(targetNewFields, creating)
      renderPanelCrumb(creating)
      if (creating) renderBrowseArea()
      else renderWorkspaceOptions()
    }

    /**
     * The head breadcrumb: 新建会话 › 工作区 › 位置. Ancestor segments
     * navigate (the picker, the workspace list); the current one just says
     * where the user stands.
     * @param {boolean} creating
     */
    function renderPanelCrumb(creating) {
      targetNewCrumb.textContent = ''

      /** @param {string} label @param {(() => void) | null} go */
      const addSegment = (label, go) => {
        if (targetNewCrumb.children.length > 0) targetNewCrumb.appendChild(createIcon('chevron-right'))
        if (go === null) {
          const here = createElement('span', 'target-new-crumb-here', label)
          here.setAttribute('aria-current', 'page')
          targetNewCrumb.appendChild(here)
          return
        }
        const link = createElement('button', 'target-new-crumb-seg', label)
        link.type = 'button'
        link.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          go()
        })
        targetNewCrumb.appendChild(link)
      }

      addSegment(t('crumbNewSession'), closeNewPanel)
      if (creating) {
        addSegment(t('crumbWorkspace'), leaveBrowse)
        addSegment(t('crumbLocation'), null)
      } else {
        addSegment(t('crumbWorkspace'), null)
      }
    }

    /**
     * Level one, mirroring the session picker's own shape: the ＋ 新建工作区
     * row first, then every registered workspace — one click on a workspace
     * targets that exact record (`existing` + id, the same pick DSH itself
     * makes), and the ＋ row opens the creation form one level deeper.
     */
    function renderWorkspaceOptions() {
      targetNewOptions.textContent = ''
      const addRow = createElement('button', 'target-row target-new')
      addRow.type = 'button'
      addRow.append(createElement('span', 'target-row-title', t('workspaceNewRow')))
      addRow.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        state.newMode = 'new'
        renderNewSessionPanel()
        if (state.newManual === true) pathInput.focus()
        else nameInput.focus()
      })
      targetNewOptions.appendChild(addRow)
      for (const workspace of workspaces()) {
        if (!workspace || typeof workspace.id !== 'string' || workspace.id === '') continue
        const path = String(workspace.path || '')
        const row = createElement('button', 'target-row target-ws')
        row.type = 'button'
        // The human title leads; the path — the directory's identity — rides
        // beside it, truncated, and in full on hover.
        row.append(createElement('span', 'target-row-title', String(workspace.title || path || workspace.id)))
        if (path !== '') row.append(createElement('span', 'target-row-meta', path))
        row.title = path
        row.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          targetNewError.textContent = ''
          state.newTitle = titleInput.value.trim()
          confirmNewSession('existing', workspace.id)
        })
        targetNewOptions.appendChild(row)
      }
    }

    /**
     * The folder browser: the host's real directories when it serves
     * `/ext/anno/dirs`, the typed absolute path when it cannot. Whatever the
     * mode, the result line and the confirm button always name the exact path
     * that will be registered — the user never has to predict it.
     */
    function renderBrowseArea() {
      const capable = typeof handlers.onBrowseDirs === 'function' && state.fsUnsupported !== true
      // A host that cannot browse has no other flow: the typed path is the
      // whole screen, and the toggle stays hidden rather than dead-ending.
      state.newManual = state.newManual === true || capable !== true
      const manual = state.newManual === true

      renderCrumb()
      fsList.textContent = ''
      renderFsRows()
      setVisible(fsToolbar, !manual)
      setVisible(fsList, !manual)
      setVisible(nameLabel, !manual)
      setVisible(nameInput, !manual)
      setVisible(pathLabel, manual)
      setVisible(pathInput, manual)
      setVisible(manualHint, capable !== true)
      setVisible(manualToggle, capable)
      manualToggle.textContent = t(manual ? 'manualToBrowse' : 'manualToType')
      renderResult()
      if (capable) startBrowse()
    }

    /** The breadcrumb of the current directory; every ancestor is a jump. */
    function renderCrumb() {
      fsCrumb.textContent = ''
      fsHomeBtn.disabled = state.fsHome === ''
      if (state.fsBusy === true || state.fsReady !== true) {
        fsUp.disabled = true
        return
      }
      if (state.fsError !== '') {
        // Keep the last known location legible beside the error the list carries.
        fsUp.disabled = true
        fsCrumb.append(
          createElement('span', 'target-fs-sep', '›'),
          createElement('span', 'target-fs-here', state.fsPath),
        )
        return
      }
      if (Array.isArray(state.fsRoots)) {
        fsUp.disabled = true
        return
      }
      fsUp.disabled = false
      const chain = crumbChain(state.fsPath)
      for (const [index, path] of chain.entries()) {
        if (index > 0) fsCrumb.append(createIcon('chevron-right'))
        if (index === chain.length - 1) {
          fsCrumb.append(createElement('span', 'target-fs-here', lastSegment(path)))
          continue
        }
        const jump = createElement('button', 'target-fs-seg', lastSegment(path))
        jump.type = 'button'
        jump.title = path
        jump.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          browseDirs(path)
        })
        fsCrumb.append(jump)
      }
    }

    /**
     * Client-side shape check for the typed path, from the same shared
     * protocol rules the host enforces: catching a relative path here beats a
     * host refusal after the send.
     * @param {string} path
     * @returns {string} '' when usable
     */
    function manualPathError(path) {
      const protocol = globalThis.__DSH_PROTOCOL__
      if (!protocol || typeof protocol.validateDirsPath !== 'function') return ''
      const errors = protocol.validateDirsPath(path)
      return Array.isArray(errors) && errors.length > 0 ? t('workspacePathInvalid') : ''
    }

    /**
     * The live result: the exact path the confirm button will act on, shown
     * as a line — with the registered badge when the host already knows the
     * directory — and again inside the button's own label, so the outcome is
     * readable before anything is committed.
     */
    function renderResult() {
      let path = null
      let action = 'use'
      if (state.newManual === true) {
        path = pathInput.value.trim()
        const invalid = path === '' ? '' : manualPathError(path)
        if (invalid !== '') {
          resultBadge.setAttribute('f-hidden', '')
          resultPath.className = 'target-new-result-path is-invalid'
          resultPath.textContent = invalid
          targetNewUse.disabled = true
          targetNewUse.textContent = t('workspaceChooseLocation')
          return
        }
      } else if (state.fsReady === true && !Array.isArray(state.fsRoots)) {
        const name = nameInput.value.trim()
        if (isBadName(name)) {
          resultBadge.setAttribute('f-hidden', '')
          resultPath.className = 'target-new-result-path is-invalid'
          resultPath.textContent = t('workspaceNameInvalid')
          targetNewUse.disabled = true
          targetNewUse.textContent = t('workspaceChooseLocation')
          return
        }
        path = name === '' ? state.fsPath : joinPath(state.fsPath, name)
        action = name === '' ? 'use' : 'create'
      }
      if (path === null || path === '') {
        resultBadge.setAttribute('f-hidden', '')
        resultPath.className = 'target-new-result-path is-empty'
        resultPath.textContent = t('fsPickLocation')
        targetNewUse.disabled = true
        targetNewUse.textContent = t('workspaceChooseLocation')
        return
      }
      const workspace = workspaceAt(path)
      if (workspace !== null) resultBadge.removeAttribute('f-hidden')
      else resultBadge.setAttribute('f-hidden', '')
      resultPath.className = 'target-new-result-path'
      resultPath.textContent = path
      resultPath.title = path
      targetNewUse.disabled = false
      targetNewUse.textContent = fill(
        t(action === 'create' && workspace === null ? 'workspaceCreateAt' : 'workspaceUseAt'),
        { path },
      )
    }

    /** The browse list: loading, an inline error, the locations view, or one level. */
    function renderFsRows() {
      if (state.fsBusy === true || state.fsReady !== true) {
        fsList.appendChild(createElement('div', 'target-empty', t('fsLoading')))
        return
      }
      if (state.fsError !== '') {
        fsList.appendChild(createElement('div', 'target-new-error', state.fsError))
        return
      }
      /**
       * @param {string} label
       * @param {string} path
       * @param {boolean} [pathFirst]
       */
      const addRow = (label, path, pathFirst) => {
        const row = createElement('button', 'target-row target-fs-row')
        row.type = 'button'
        const titleClass = pathFirst === true ? 'target-row-title target-row-path' : 'target-row-title'
        const title = createElement('span', titleClass, label)
        title.title = path
        row.append(title)
        row.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          browseDirs(path)
        })
        fsList.appendChild(row)
      }
      if (Array.isArray(state.fsRoots)) {
        // The locations view is the top of the world: home first, then the
        // drives. (The registered workspaces are their own group above.)
        if (state.fsHome !== '') addRow(t('fsHome'), state.fsHome)
        for (const root of state.fsRoots) addRow(String(root), String(root), true)
        return
      }
      if (state.fsEntries.length === 0) {
        fsList.appendChild(createElement('div', 'target-empty', t('fsEmpty')))
        return
      }
      for (const entry of state.fsEntries) {
        if (!entry || typeof entry.path !== 'string' || entry.path === '') continue
        addRow(String(entry.name || entry.path), entry.path)
      }
      if (state.fsTruncated === true) fsList.appendChild(createElement('div', 'target-empty', t('fsTruncated')))
    }

    /**
     * Begin browsing once per composer open: one probe decides whether the
     * host can browse at all, and every open starts from the locations view —
     * the known workspaces, the home and the drives — instead of guessing
     * where the user probably wants to be.
     */
    function startBrowse() {
      if (state.fsReady === true || state.fsBusy === true || state.fsUnsupported === true) return
      if (typeof handlers.onBrowseDirs !== 'function') {
        state.fsUnsupported = true
        return
      }
      browseDirs('')
    }

    /**
     * Sequence number of directory requests. Home stays live while a level is
     * loading, so two requests can overlap, and a host that reads a slow drive
     * may answer them out of order; reopening the composer abandons one too.
     * An answer to anything but the latest request is stale and is dropped.
     */
    let fsRequest = 0

    /**
     * Ask the host for one level of its tree. A failure before the first
     * success retires the browser for this open — the typed absolute path is
     * the whole flow then; a later failure keeps the current level and shows
     * the host's message inline.
     * @param {string} path
     */
    function browseDirs(path) {
      if (typeof handlers.onBrowseDirs !== 'function') {
        state.fsUnsupported = true
        return
      }
      const request = ++fsRequest
      state.fsBusy = true
      state.fsError = ''
      renderBrowseArea()
      Promise.resolve(handlers.onBrowseDirs(path)).then(
        (reply) => {
          if (request !== fsRequest) return
          state.fsBusy = false
          if (reply && reply.ok === true) {
            // Adopt the level even while the user types a path by hand: the
            // position waits behind the toggle instead of being thrown away.
            state.fsReady = true
            const roots = Array.isArray(reply.roots) ? reply.roots : null
            state.fsRoots = roots
            // Only the locations answer carries `home`; a plain listing must
            // not wipe it, or the home button dies after one jump.
            if (typeof reply.home === 'string') state.fsHome = reply.home
            state.fsPath = roots !== null ? '' : String(reply.path || path)
            state.fsParent = typeof reply.parent === 'string' ? reply.parent : ''
            state.fsEntries = Array.isArray(reply.entries) ? reply.entries : []
            state.fsTruncated = reply.truncated === true
          } else if (state.fsReady !== true) {
            state.fsUnsupported = true
          } else {
            state.fsError = String((reply && reply.error) || t('fsFailed'))
          }
          renderBrowseArea()
        },
        () => {
          if (request !== fsRequest) return
          state.fsBusy = false
          if (state.fsReady !== true) state.fsUnsupported = true
          else state.fsError = t('fsFailed')
          renderBrowseArea()
        },
      )
    }

    function openNewPanel() {
      state.newPanelOpen = true
      state.newMode = 'default'
      state.newWorkspaceId = ''
      targetNewError.textContent = ''
      setVisible(targetSearch, false)
      setVisible(targetList, false)
      setVisible(targetNewRow, false)
      setVisible(targetNewPanel, true)
      renderNewSessionPanel()
      targetNewBack.focus()
    }

    function closeNewPanel() {
      state.newPanelOpen = false
      setVisible(targetNewPanel, false)
      setVisible(targetSearch, true)
      setVisible(targetList, true)
      setVisible(targetNewRow, true)
      renderTargetList()
      targetSearch.focus()
    }

    /** Reflect the connection: a new session cannot be created offline. */
    function setNewSessionAvailable(available) {
      const enabled = available === true
      if (state.newUnavailable === !enabled) return
      state.newUnavailable = !enabled
      targetNewRow.disabled = !enabled
      targetNewRow.title = enabled ? '' : t('targetNewOffline')
    }

    function renderTargetList() {
      const items = visibleTargets()
      targetList.textContent = ''
      if (state.busy === true && items.length === 0) {
        targetList.appendChild(createElement('div', 'target-empty', t('targetLoading')))
        return
      }
      if (items.length === 0) {
        targetList.appendChild(createElement('div', 'target-empty', state.targetNote || t('targetEmpty')))
        setVisible(targetTip, false)
        return
      }
      if (state.targetActive >= items.length) state.targetActive = 0
      for (const [index, item] of items.entries()) {
        const row = createElement('button', 'target-row')
        row.type = 'button'
        row.setAttribute('role', 'option')
        row.dataset.sessionId = String(item.id)
        row.dataset.active = index === state.targetActive ? '1' : '0'
        row.setAttribute('aria-selected', String(item.id) === state.targetId ? 'true' : 'false')
        // One line, always: title on the left, age on the right. The row's height
        // never depends on the pointer, so hovering cannot move it.
        row.append(
          createElement('span', 'target-row-title', targetTitle(item)),
          createElement('span', 'target-row-time', relativeAge(item.updatedAt)),
        )
        row.addEventListener('pointerenter', () => {
          state.targetActive = index
          highlight(index)
        })
        row.addEventListener('pointerleave', () => {
          const activeRow = highlight(state.targetActive)
          if (activeRow === null) setVisible(targetTip, false)
        })
        row.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          chooseTarget(item.id)
        })
        targetList.appendChild(row)
      }
      highlight(state.targetActive)
    }

    function openTargetPanel() {
      if (state.targetOpen || state.busy) return
      state.targetOpen = true
      state.targetActive = 0
      setVisible(targetPanel, true)
      renderTargetList()
      targetSearch.focus()
      handlers.onTargetRequest()
    }

    function closeTargetPanel() {
      if (!state.targetOpen) return
      state.targetOpen = false
      state.newPanelOpen = false
      setVisible(targetPanel, false)
      setVisible(targetNewPanel, false)
      setVisible(targetSearch, true)
      setVisible(targetList, true)
      setVisible(targetNewRow, true)
      targetSearch.value = ''
      state.targetQuery = ''
    }

    /** @param {string} id */
    function chooseTarget(id) {
      abandonNewSession()
      state.targetId = String(id)
      state.targetNote = ''
      closeTargetPanel()
      renderTargetButton()
      handlers.onTarget(state.targetId)
    }

    /**
     * Adopt the catalog for the current composer. The default target follows the
     * Host's most recently active Session until the user picks another one.
     * @param {any[]} items
     * @param {string} [defaultId]
     * @param {string} [note] Failure text shown in place of rows.
     * @param {any[]} [workspacesList] Registered workspaces for the new-session arm.
     */
    function setTargets(items, defaultId, note, workspacesList) {
      state.targets = Array.isArray(items) ? items : []
      state.targetNote = String(note || '')
      state.workspaces = Array.isArray(workspacesList) ? workspacesList : []
      if (state.targetMode === 'new' && state.newMode === 'existing') {
        // A workspace that disappeared is not a choice any more; the arm keeps
        // working on the default rather than silently targeting nothing.
        if (!state.workspaces.some((item) => item && item.id === state.newWorkspaceId)) {
          state.newMode = 'default'
          state.newWorkspaceId = ''
          renderTargetButton()
          if (typeof handlers.onTargetNew === 'function') handlers.onTargetNew(newChoice())
        }
      }
      if (state.targetId === '' && typeof defaultId === 'string' && defaultId !== '') state.targetId = defaultId
      if (state.targetId !== '' && !state.targets.some((item) => item.id === state.targetId)) {
        // A target that disappeared from the catalog is not a choice any more.
        state.targetId = typeof defaultId === 'string' ? defaultId : ''
      }
      setVisible(
        target,
        state.composerOpen && (state.targets.length > 0 || state.targetNote !== '' || state.targetMode === 'new'),
      )
      renderTargetButton()
      if (state.targetOpen) {
        if (state.newPanelOpen === true) renderNewSessionPanel()
        else renderTargetList()
      }
    }

    /** Opening the composer starts with no query, no panel and no chosen row. */
    function resetForOpen() {
      state.targetQuery = ''
      state.targetActive = 0
      state.targetOpen = false
      state.targetMode = 'pick'
      state.newPanelOpen = false
      state.newMode = 'default'
      state.newWorkspaceId = ''
      state.newPath = ''
      state.newTitle = ''
      state.newManual = false
      // A level still loading belongs to the previous open; see `fsRequest`.
      fsRequest += 1
      state.fsReady = false
      state.fsUnsupported = false
      state.fsBusy = false
      state.fsPath = ''
      state.fsParent = ''
      state.fsEntries = []
      state.fsRoots = null
      state.fsHome = ''
      state.fsTruncated = false
      state.fsError = ''
      targetSearch.value = ''
      pathInput.value = ''
      nameInput.value = ''
      titleInput.value = ''
      targetNewError.textContent = ''
      setVisible(targetNewPanel, false)
      setVisible(targetSearch, true)
      setVisible(targetList, true)
      setVisible(targetNewRow, true)
      setVisible(targetPanel, false)
      setVisible(target, false)
      if (typeof handlers.onTargetNew === 'function') handlers.onTargetNew(null)
    }

    /** Closing the composer abandons the picker without touching the catalog. */
    function resetForClose() {
      state.targetOpen = false
      state.targetQuery = ''
      state.targetMode = 'pick'
      state.newPanelOpen = false
      setVisible(targetNewPanel, false)
      setVisible(targetSearch, true)
      setVisible(targetList, true)
      setVisible(targetNewRow, true)
      setVisible(targetPanel, false)
      setVisible(target, false)
    }

    targetButton.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (state.targetOpen) closeTargetPanel()
      else openTargetPanel()
    })
    targetNewRow.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (targetNewRow.disabled) return
      openNewPanel()
    })
    /** Return from the creation form to the workspace list without choosing. */
    function leaveBrowse() {
      state.newMode = 'default'
      renderNewSessionPanel()
      targetNewBack.focus()
    }

    /** Refuse a folder name that is really a path, keeping the panel open. */
    function refuseBadName() {
      targetNewError.textContent = t('workspaceNameInvalid')
      nameInput.focus()
    }

    /** Commit the path the result line names; the button is disabled otherwise. */
    function confirmWorkspace() {
      let path = ''
      if (state.newManual === true) {
        path = pathInput.value.trim()
        if (path === '') {
          targetNewError.textContent = t('workspacePathRequired')
          pathInput.focus()
          return
        }
        const invalid = manualPathError(path)
        if (invalid !== '') {
          targetNewError.textContent = invalid
          pathInput.focus()
          return
        }
      } else {
        if (state.fsReady !== true || Array.isArray(state.fsRoots)) return
        const name = nameInput.value.trim()
        if (isBadName(name)) {
          refuseBadName()
          return
        }
        path = name === '' ? state.fsPath : joinPath(state.fsPath, name)
      }
      targetNewError.textContent = ''
      state.newTitle = titleInput.value.trim()
      // A directory the host already registered is targeted as that workspace —
      // the same record DSH itself would use — never registered a second time.
      const workspace = workspaceAt(path)
      if (workspace !== null) {
        state.newPath = ''
        confirmNewSession('existing', workspace.id)
        return
      }
      state.newPath = path
      confirmNewSession('new')
    }

    targetNewBack.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (state.newMode === 'new' && state.newPanelOpen === true) leaveBrowse()
      else closeNewPanel()
    })
    targetNewUse.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      confirmWorkspace()
    })
    fsUp.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      // `fsParent === ''` at a filesystem top means the roots view is Up.
      browseDirs(Array.isArray(state.fsRoots) ? '' : state.fsParent)
    })
    fsHomeBtn.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (state.fsHome !== '') browseDirs(state.fsHome)
    })
    manualToggle.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      state.newManual = !(state.newManual === true)
      renderBrowseArea()
      if (state.newManual === true) pathInput.focus()
      else nameInput.focus()
    })
    nameInput.addEventListener('input', () => {
      if (targetNewError.textContent !== '') targetNewError.textContent = ''
      renderResult()
    })
    pathInput.addEventListener('input', () => {
      if (targetNewError.textContent !== '') targetNewError.textContent = ''
      renderResult()
    })
    titleInput.addEventListener('input', () => {
      state.newTitle = titleInput.value.trim()
    })
    for (const input of [nameInput, pathInput, titleInput]) {
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        event.stopPropagation()
        confirmWorkspace()
      })
    }
    targetSearch.addEventListener('input', () => {
      state.targetQuery = targetSearch.value
      state.targetActive = 0
      renderTargetList()
    })
    // The whole picker answers the keyboard, not just the search field: after a
    // Tab lands on a row the arrows must still move the selection.
    target.addEventListener(
      'keydown',
      (event) => {
        const items = visibleTargets()
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          if (state.newPanelOpen === true) {
            // Escape walks the panel backwards: creation form → workspace
            // list → out, one level per press.
            if (state.newMode === 'new') leaveBrowse()
            else closeNewPanel()
          } else closeTargetPanel()
          return
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          if (items.length === 0) return
          event.preventDefault()
          event.stopPropagation()
          const step = event.key === 'ArrowDown' ? 1 : -1
          state.targetActive = (state.targetActive + step + items.length) % items.length
          highlight(state.targetActive)
          return
        }
        if (event.key === 'Enter') {
          const item = items[state.targetActive]
          if (item === undefined) return
          event.preventDefault()
          event.stopPropagation()
          chooseTarget(item.id)
        }
      },
      true,
    )

    return {
      row: target,
      panel: targetPanel,
      search: targetSearch,
      setTargets,
      setNewSessionAvailable,
      newChoice,
      resetForOpen,
      resetForClose,
    }
  }

  ui.target = { install }
})(globalThis)

// ── src/content/ui/composer.js ──
/**
 * dsh-marker content script 3/4 (ui) — the comment card.
 *
 * The card is positioned in viewport pixels next to the outlined target and
 * flipped above it when there is no room below, because the whole point is to
 * keep the anchor visible while the sentence about it is written. The mark is
 * the annotation and the comment is optional, so an empty card is sendable;
 * whether a send can land is the bridge's call — an offline bridge disables
 * the send button and the alert under the textarea says so.
 */
;(function installUiComposer(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})
  const ui = (ns.ui = ns.ui || {})
  if (ui.composer) return

  /**
   * @param {any} ctx
   */
  function install(ctx) {
    const { t, state, handlers, dom } = ctx
    const { createElement, createIcon, setVisible, clamp, viewportSize, scrollOffset } = dom

    // The card follows its subject: the rect arrives in viewport pixels, is
    // immediately promoted to a document rect, and every later placement
    // re-projects it with the live scroll offset — the same approach the
    // badges use — so scrolling while writing keeps the card next to the
    // outlined target instead of clamping a frozen viewport rect in place.
    let composerPageRect = null

    function pageRectOf(rect) {
      const scroll = scrollOffset()
      return {
        x: rect.x + scroll.x,
        y: rect.y + scroll.y,
        w: rect.w,
        h: rect.h,
      }
    }

    function viewportRectOf(rect) {
      const scroll = scrollOffset()
      return {
        x: rect.x - scroll.x,
        y: rect.y - scroll.y,
        w: rect.w,
        h: rect.h,
      }
    }

    const composer = createElement('div', 'composer')
    const composerHead = createElement('div', 'composer-head')
    const composerKind = createElement('span', 'composer-kind')
    const composerSummary = createElement('span', 'composer-summary')
    composerHead.append(composerKind, composerSummary)
    const textarea = createElement('textarea')
    textarea.rows = 3
    textarea.spellcheck = false
    const composerAlert = createElement('div', 'composer-alert', t('notConnected'))
    const chips = createElement('div', 'chips')
    const composerFoot = createElement('div', 'composer-foot')
    const composerHint = createElement('span', 'composer-hint')
    const composerActions = createElement('div', 'composer-actions')
    const cancelButton = createElement('button', 'btn', t('cancel'))
    cancelButton.type = 'button'
    const sendButton = createElement('button', 'btn btn-primary')
    sendButton.type = 'button'
    const sendLabel = createElement('span')
    sendButton.append(createIcon('send'), sendLabel)
    sendButton.disabled = true
    composerActions.append(cancelButton, sendButton)
    composerFoot.append(composerHint, composerActions)
    const composerError = createElement('div', 'composer-error')
    // The target row is the picker's node; the card only decides where it sits.
    // The alert sits under the textarea so an offline bridge explains itself
    // right where the words would go.
    composer.append(composerHead, textarea, composerAlert, chips, ctx.target.row, composerFoot, composerError)

    function composerTitle(kind) {
      if (kind === 'selection') return t('composerSelection')
      if (kind === 'region') return t('composerRegion')
      return t('composerElement')
    }

    function positionComposer(size) {
      const measured = composer.offsetHeight || 190
      const width = Math.min(340, Math.max(240, size.width - 24))
      composer.style.width = `${width}px`
      const margin = 10
      const rect = viewportRectOf(composerPageRect)
      const left = clamp(rect.x, margin, Math.max(margin, size.width - width - margin))
      let top = rect.y + rect.h + 8
      if (top + measured > size.height - margin) top = rect.y - measured - 8
      top = clamp(top, margin, Math.max(margin, size.height - measured - margin))
      composer.style.left = `${Math.round(left)}px`
      composer.style.top = `${Math.round(top)}px`
    }

    /** Reposition the open card after a scroll or a resize; no card, no work. */
    function position(size) {
      if (!composerPageRect) return
      positionComposer(size)
    }

    function syncSendState() {
      // The mark is the annotation; the comment is optional metadata, so the
      // label never changes with the text. What does gate the button is the
      // bridge: while it is not ok a send cannot land, so the button is
      // disabled outright and the alert under the textarea says why, instead
      // of leaving an enabled button that only fails after the fact.
      const offline = state.connected !== 'ok'
      sendButton.disabled = state.busy || offline
      cancelButton.disabled = state.busy
      textarea.disabled = state.busy
      sendLabel.textContent = state.busy ? t('sending') : t('send')
      const alertVisible = state.composerOpen && offline
      const wasVisible = !composerAlert.hasAttribute('f-hidden')
      setVisible(composerAlert, alertVisible)
      // The alert changes the card's height; re-measure so it never hangs off
      // the bottom edge right after the connection drops.
      if (alertVisible !== wasVisible && state.composerOpen) positionComposer(viewportSize())
    }

    function selectIntent(intent) {
      state.intent = state.intent === intent ? '' : intent
      for (const chip of chips.children) {
        const pressed = chip.dataset.intent === state.intent && state.intent !== ''
        chip.setAttribute('aria-pressed', pressed ? 'true' : 'false')
      }
    }

    function buildChips() {
      for (const intent of ctx.global.__DSH_PROTOCOL__.INTENTS) {
        const chip = createElement('button', 'chip', intent)
        chip.type = 'button'
        chip.dataset.intent = intent
        chip.setAttribute('aria-pressed', 'false')
        chip.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          selectIntent(intent)
        })
        chips.appendChild(chip)
      }
    }
    buildChips()

    function submitComposer() {
      if (state.busy) return
      // Trim both ends but keep interior whitespace: an empty result is a
      // sendable annotation that carries the mark alone.
      const text = textarea.value.trim()
      handlers.onSend({ text, intent: state.intent })
    }

    function openComposer(options) {
      const config = options || {}
      state.composerOpen = true
      state.intent = ''
      // The picker never opens with the composer: it starts collapsed and
      // unfiltered, and it hides itself until a catalog answers.
      ctx.target.resetForOpen()
      for (const chip of chips.children) chip.setAttribute('aria-pressed', 'false')
      composerKind.textContent = composerTitle(config.kind)
      composerSummary.textContent = String(config.summary || '')
      composerError.textContent = ''
      setVisible(composerError, false)
      textarea.value = ''
      composerPageRect = pageRectOf(config.rect || { x: 8, y: 8, w: 0, h: 0 })
      setVisible(composer, true)
      syncSendState()
      positionComposer(viewportSize())
      // Fonts/scrollbars settle one frame later; measuring again avoids a card
      // that hangs off the bottom on first paint.
      ctx.global.requestAnimationFrame(() => {
        if (state.composerOpen) positionComposer(viewportSize())
      })
      textarea.focus()
      composerHint.textContent = t('placeholder').split('·')[0].trim()
    }

    function closeComposer() {
      state.composerOpen = false
      state.busy = false
      state.intent = ''
      ctx.target.resetForClose()
      composerPageRect = null
      setVisible(composer, false)
      composerError.textContent = ''
      setVisible(composerError, false)
      textarea.value = ''
      syncSendState()
      ctx.overlay.clearLocked('composer')
    }

    function setComposerBusy(busy) {
      state.busy = busy === true
      syncSendState()
    }

    function setComposerError(message) {
      const text = String(message || '')
      composerError.textContent = text
      setVisible(composerError, text !== '')
    }

    function isComposerOpen() {
      return state.composerOpen
    }

    function composerText() {
      return textarea.value
    }

    function focusComposer() {
      if (state.composerOpen) textarea.focus()
    }

    textarea.addEventListener('input', () => {
      syncSendState()
      if (composerError.textContent) {
        composerError.textContent = ''
        setVisible(composerError, false)
      }
    })

    // `keydown.isComposing` is the primary signal, but old Safari and some
    // Linux IMEs fire the post-composition Enter with isComposing already
    // false — or never set it — while the compositionend event has not
    // landed yet. Track the composition lifecycle ourselves and require both
    // signals to agree the composition is over before Enter may send.
    let composing = false
    textarea.addEventListener('compositionstart', () => {
      composing = true
    })
    textarea.addEventListener('compositionend', () => {
      composing = false
    })

    textarea.addEventListener('keydown', (event) => {
      // Enter sends, Shift+Enter is a newline, and an in-progress IME
      // composition (Chinese/Japanese input) owns Enter until it commits.
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && !composing) {
        event.preventDefault()
        event.stopPropagation()
        submitComposer()
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        if (!state.busy) handlers.onCancel('escape')
      }
    })

    // Keep clicks/keys inside the card from reaching the page or the gesture
    // layer; the host is pointer-events:none but children are not.
    composer.addEventListener('pointerdown', (event) => event.stopPropagation())
    composer.addEventListener('click', (event) => event.stopPropagation())

    sendButton.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      submitComposer()
    })
    cancelButton.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (!state.busy) handlers.onCancel('button')
    })

    return {
      node: composer,
      openComposer,
      closeComposer,
      setComposerBusy,
      setComposerError,
      isComposerOpen,
      composerText,
      focusComposer,
      position,
      syncSendState,
    }
  }

  ui.composer = { install }
})(globalThis)

// ── src/content/ui/badges.js ──
/**
 * dsh-marker content script 3/4 (ui) — the numbered markers and their cards.
 *
 * A marker is a tag pinned in viewport pixels over its anchor's document rect,
 * so scrolling moves it without re-anchoring. Hover opens the card, a short
 * grace period keeps it open while the pointer travels across the gap, and a
 * click pins it so the pointer can rest anywhere while the comment is read (or
 * deleted). A respawn — the agent added a note, the state changed — must not
 * tear an open card from under the pointer, so the open id is restored.
 */
;(function installUiBadges(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})
  const ui = (ns.ui = ns.ui || {})
  if (ui.badges) return

  /**
   * @param {any} ctx
   */
  function install(ctx) {
    const { t, state, handlers, shadow, host, styles, dom } = ctx
    const { createElement, setVisible, clamp, badgeLabel, viewportSize, scrollOffset } = dom
    const BADGE_PX = styles.BADGE_PX

    /** Grace period for the pointer to travel from a marker onto its card. */
    const BADGE_CLOSE_DELAY_MS = 160

    /** @type {Array<{ item: any, node: HTMLElement, card: HTMLElement, del: HTMLElement }>} */
    let badgeEntries = []

    /**
     * One card is open at a time. Hover opens it, a short grace period keeps it
     * open while the pointer travels, and a click pins it so the pointer can
     * rest anywhere (the delete button is the whole point of the card).
     */
    const badgeHover = { openId: '', pinnedId: '', timer: 0 }

    function stateLabel(value) {
      if (value === 'resolved') return t('stateResolved')
      if (value === 'wont_fix') return t('stateWontFix')
      return t('stateOpen')
    }

    function kindLabel(value) {
      if (value === 'selection') return t('kindSelection')
      if (value === 'element') return t('kindElement')
      if (value === 'region') return t('kindRegion')
      return ''
    }

    /**
     * Paint the hover outline with the badge as its owner. The composer keeps
     * priority: its outline is what the user is writing about.
     */
    function applyBadgeLock(item) {
      if (state.lockHolder === 'composer' || state.hidden) return
      const pageRect = item.pageRect || { x: 0, y: 0, w: 0, h: 0 }
      // A marked text is banded, never boxed, exactly as while its composer is
      // open. The lines are measured for the hovered marker only, so a page full
      // of marks costs nothing extra; an element or a region has no band lines.
      let lines = null
      if (item.kind === 'selection' && typeof handlers.onBadgeLines === 'function') lines = handlers.onBadgeLines(item)
      const scroll = scrollOffset()
      ctx.overlay.setLocked(
        { x: pageRect.x - scroll.x, y: pageRect.y - scroll.y, w: pageRect.w, h: pageRect.h },
        kindLabel(item.kind),
        'badge',
        pageRect,
        lines,
      )
    }

    function setBadgeOpen(entry, open) {
      if (open) entry.node.dataset.open = '1'
      else entry.node.removeAttribute('data-open')
    }

    function cancelBadgeTimer() {
      if (!badgeHover.timer) return
      ctx.global.clearTimeout(badgeHover.timer)
      badgeHover.timer = 0
    }

    function closeBadgeEntry(entry) {
      cancelBadgeTimer()
      const id = String(entry.item.id)
      setBadgeOpen(entry, false)
      if (badgeHover.openId === id) badgeHover.openId = ''
      if (badgeHover.pinnedId === id) badgeHover.pinnedId = ''
      ctx.overlay.clearLocked('badge')
    }

    /** @returns {boolean} whether anything was open */
    function closeAllBadgeCards() {
      cancelBadgeTimer()
      const had = badgeHover.openId !== '' || badgeHover.pinnedId !== ''
      badgeHover.openId = ''
      badgeHover.pinnedId = ''
      for (const entry of badgeEntries) setBadgeOpen(entry, false)
      ctx.overlay.clearLocked('badge')
      return had
    }

    /**
     * Show one card. `pinned` keeps it open after the pointer leaves; hovering
     * another marker closes whatever was open before.
     */
    function openBadgeCard(entry, pinned) {
      if (state.hidden) return
      cancelBadgeTimer()
      const id = String(entry.item.id)
      for (const other of badgeEntries) {
        if (String(other.item.id) !== id) setBadgeOpen(other, false)
      }
      // Re-entering a pinned marker with the pointer must not silently unpin it.
      if (pinned === true) badgeHover.pinnedId = id
      else if (badgeHover.pinnedId !== id) badgeHover.pinnedId = ''
      badgeHover.openId = id
      setBadgeOpen(entry, true)
      applyBadgeLock(entry.item)
    }

    function scheduleBadgeClose(entry) {
      const id = String(entry.item.id)
      if (badgeHover.pinnedId === id) return
      cancelBadgeTimer()
      badgeHover.timer = ctx.global.setTimeout(() => {
        badgeHover.timer = 0
        if (badgeHover.pinnedId === id) return
        closeBadgeEntry(entry)
      }, BADGE_CLOSE_DELAY_MS)
    }

    function toggleBadgePin(entry) {
      if (badgeHover.pinnedId === String(entry.item.id)) closeBadgeEntry(entry)
      else openBadgeCard(entry, true)
    }

    function buildBadge(item) {
      const node = createElement('div', 'badge', badgeLabel(item.index))
      node.dataset.state = item.state || 'open'
      node.dataset.id = item.id
      // Not `role="img"`: that would make the card's delete button presentational.
      node.setAttribute('role', 'group')
      node.setAttribute('aria-label', `${badgeLabel(item.index)} ${stateLabel(item.state)}`)
      node.title = t('openCard')

      const card = createElement('div', 'badge-card')
      const head = createElement('div', 'badge-card-head')
      const meta = createElement(
        'div',
        'badge-card-meta',
        [stateLabel(item.state), kindLabel(item.kind)].filter(Boolean).join(' · '),
      )
      const del = createElement('button', 'badge-card-del', '×')
      del.type = 'button'
      del.title = t('deleteAnnotation')
      del.setAttribute('aria-label', t('deleteAnnotation'))
      head.append(meta, del)
      card.append(head)
      // An empty comment is a real annotation, so the card falls back to what
      // was marked rather than saying nothing happened.
      card.appendChild(createElement('div', 'badge-card-text', item.comment || item.summary || t('noComment')))
      if (item.note) card.appendChild(createElement('div', 'badge-card-note', `${t('agentNote')}: ${item.note}`))
      // Where the annotation went: the workspace/session its mention was
      // queued for. Absent when the record never named a target.
      if (item.target) card.appendChild(createElement('div', 'badge-card-target', `${t('sentTo')}: ${item.target}`))

      node.appendChild(card)
      const entry = { item, node, card, del }
      positionBadge(node, item.pageRect)

      // Hover opens the card; the CSS bridge above the gap plus the close delay
      // keep it alive while the pointer travels from the marker onto the card.
      node.addEventListener('pointerenter', () => openBadgeCard(entry, false))
      node.addEventListener('pointerleave', () => scheduleBadgeClose(entry))
      card.addEventListener('pointerenter', () => openBadgeCard(entry, false))
      card.addEventListener('pointerleave', () => scheduleBadgeClose(entry))
      // A click pins the card, so the user can read (and delete) without
      // balancing the pointer on the marker itself.
      node.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        toggleBadgePin(entry)
      })
      for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup']) {
        card.addEventListener(type, (event) => event.stopPropagation())
      }
      card.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        openBadgeCard(entry, true)
      })
      del.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        handlers.onDelete(item.id)
      })
      return entry
    }

    function positionBadge(node, pageRect) {
      const size = viewportSize()
      const scroll = scrollOffset()
      const x = pageRect.x - scroll.x
      const y = pageRect.y - scroll.y
      const half = BADGE_PX / 2
      const margin = BADGE_PX + 4
      const intersects =
        x + pageRect.w >= -margin && x <= size.width + margin && y + pageRect.h >= -margin && y <= size.height + margin
      if (state.hidden || !intersects) {
        setVisible(node, false)
        return
      }
      const left = clamp(x - half, 4, Math.max(4, size.width - margin))
      const top = clamp(y - half, 4, Math.max(4, size.height - margin))
      node.style.left = `${Math.round(left)}px`
      node.style.top = `${Math.round(top)}px`
      node.dataset.flip = left > size.width / 2 ? '1' : '0'
      setVisible(node, true)
    }

    /** Repaint every marker; scroll and resize only change viewport pixels. */
    function positionAll() {
      for (const entry of badgeEntries) positionBadge(entry.node, entry.item.pageRect)
    }

    /**
     * Whether two item lists would paint the same cards. Compared field by
     * field rather than through one concatenated signature: a comment runs to
     * 20 000 characters and the list to 200 items, and the re-anchor tick hands
     * the same records over again as fresh objects several times a second.
     * The fields are everything a card shows; positioning is not among them
     * because `positionAll` repaints that on every scroll anyway.
     */
    function sameBadges(before, after) {
      if (before.length !== after.length) return false
      for (let index = 0; index < after.length; index += 1) {
        const left = before[index]
        const right = after[index]
        if (
          left.id !== right.id ||
          left.index !== right.index ||
          left.state !== right.state ||
          left.comment !== right.comment ||
          left.note !== right.note ||
          (left.target || '') !== (right.target || '')
        ) {
          return false
        }
      }
      return true
    }

    function setBadges(items) {
      const list = Array.isArray(items) ? items : []
      const unchanged = sameBadges(state.badgeItems, list)
      state.badgeItems = list
      if (!unchanged) {
        // A respawn (agent note, state change) must not tear the open card from
        // under the pointer: remember which id was open and re-open it.
        const previous = { open: badgeHover.openId, pinned: badgeHover.pinnedId }
        cancelBadgeTimer()
        badgeHover.openId = ''
        badgeHover.pinnedId = ''
        ctx.overlay.clearLocked('badge')
        for (const entry of badgeEntries) {
          if (entry.node.parentNode) entry.node.parentNode.removeChild(entry.node)
        }
        badgeEntries = []
        for (const item of list) {
          const entry = buildBadge(item)
          if (!entry.node.parentNode) shadow.insertBefore(entry.node, ctx.hud.node)
          badgeEntries.push(entry)
        }
        const restore = (id, pinned) => {
          if (id === '') return false
          const entry = badgeEntries.find((candidate) => String(candidate.item.id) === id)
          if (!entry) return false
          openBadgeCard(entry, pinned)
          return true
        }
        if (!restore(previous.pinned, true)) restore(previous.open, false)
      }
      ctx.refreshPositions()
    }

    /** Mark one marker as being deleted, so a double click cannot fire twice. */
    function setBadgePending(id, pending) {
      const value = String(id)
      for (const entry of badgeEntries) {
        if (String(entry.item.id) !== value) continue
        if (pending === true) entry.node.dataset.pending = '1'
        else entry.node.removeAttribute('data-pending')
        entry.del.disabled = pending === true
      }
    }

    /** Close a pinned card so Esc can mean "close the card" first. */
    function closeBadgeCard() {
      if (badgeHover.pinnedId === '') return false
      closeAllBadgeCards()
      return true
    }

    function onGlobalPointerDown(event) {
      if (badgeHover.openId === '' && badgeHover.pinnedId === '') return
      // Event targets inside the closed shadow root are retargeted to the host,
      // so anything else is a click on the page: drop a pinned card.
      if (event.target === host) return
      closeAllBadgeCards()
    }

    /** Drop every marker subtree; `destroy` removes the host right after. */
    function resetEntries() {
      badgeEntries = []
    }

    return {
      setBadges,
      setBadgePending,
      positionAll,
      closeBadgeCard,
      closeAllBadgeCards,
      cancelBadgeTimer,
      resetEntries,
      onGlobalPointerDown,
    }
  }

  ui.badges = { install }
})(globalThis)

// ── src/content/ui/index.js ──
/**
 * dsh-marker content script 3/4 — the annotation UI.
 *
 * Everything the user can see or touch lives in one closed shadow root on
 * `#dsh-anno-root`, with `:host { all: initial }`, so page CSS cannot deform it
 * and page scripts cannot reach the internals. The host itself is `position:
 * fixed` with `pointer-events: none`: children opt back into pointer events,
 * which keeps the page fully usable while annotation mode is idle.
 *
 * All nodes are built with `createElement`/`textContent`; no page-derived
 * string is ever parsed as HTML.
 *
 * The UI is assembled from the parts under `ui/` (manifest order is load order:
 * strings → styles → dom → overlay → hud → target → composer → badges → this
 * file). Each part publishes on the shared `ns.ui` namespace and receives the
 * one `ctx` built here, so the split keeps the single shadow root, the single
 * `state`, and the exact public object `create()` returned when the whole UI
 * was one file.
 */
;(function installUi(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})
  const ui = (ns.ui = ns.ui || {})
  if (ui.create) return
  if (!global.__DSH_PROTOCOL__) return

  const { strings, styles, dom, overlay, hud, target, composer, badges } = ui
  // A missing part means the manifest lost a file. Stay out of the page instead
  // of mounting half a UI.
  if (!strings || !styles || !dom || !overlay || !hud || !target || !composer || !badges) return

  const HOST_ID = ns.HOST_ID || 'dsh-anno-root'

  /**
   * @param {{
   *   onSend?: Function,
   *   onCancel?: Function,
   *   onToggleHidden?: Function,
   *   onExit?: Function,
   *   onDelete?: (id: string) => void,
   *   onClear?: (kind: 'all' | 'resolved') => void,
   * }} handlers
   */
  function create(handlers) {
    const document = global.document
    const language = strings.pickLanguage(global.navigator && global.navigator.language)
    const t = (key) => {
      const table = strings.STRINGS[language] || strings.STRINGS.en
      return Object.hasOwn(table, key) ? table[key] : strings.STRINGS.en[key] || key
    }

    // A closed shadow root cannot be read back from its host, so a host left
    // behind by a previous instance cannot be adopted: `attachShadow` on it
    // would throw, and the page would lose the overlay for good. Reloading a
    // temporary add-on re-injects these files into open pages, so the stale
    // host is replaced — removing it also detaches the old instance's nodes,
    // which is the cleanup its own listeners can no longer perform.
    let host = document.getElementById(HOST_ID)
    if (host !== null) host.remove()
    host = document.createElement('div')
    host.id = HOST_ID
    const shadow = host.attachShadow({ mode: 'closed' })

    const style = dom.createElement('style')
    style.textContent = styles.CSS
    shadow.appendChild(style)

    const state = {
      hidden: false,
      hudVisible: false,
      mode: 'auto',
      connected: '',
      composerOpen: false,
      intent: '',
      targets: [],
      targetId: '',
      targetOpen: false,
      targetQuery: '',
      targetActive: 0,
      targetNote: '',
      /** 'pick' lists Sessions; 'new' targets a session the host will create. */
      targetMode: 'pick',
      /** The directory browser that the "new session" row opens directly. */
      newPanelOpen: false,
      /** The choice confirmed from the browser: 'existing' | 'new' at send time. */
      newMode: 'default',
      newWorkspaceId: '',
      newPath: '',
      newTitle: '',
      /**
       * Browse state for the new-session directory browser: `fsReady` once
       * the host answered one listing, `fsUnsupported` after a pre-success
       * failure (the typed absolute path is the whole flow then), and
       * `fsPath === ''` meaning the locations view while `fsRoots` is an
       * array.
       */
      fsReady: false,
      fsUnsupported: false,
      fsBusy: false,
      fsPath: '',
      fsParent: '',
      fsEntries: [],
      fsRoots: null,
      fsHome: '',
      fsTruncated: false,
      fsError: '',
      /** True when the host is too far away to create a session. */
      newUnavailable: false,
      workspaces: [],
      busy: false,
      toastTimer: 0,
      hoverVisible: false,
      marqueeVisible: false,
      /** 'composer' | 'badge' | null: who owns the locked outline. */
      lockHolder: null,
      lockedRect: null,
      lockedPageRect: null,
      /** Line boxes of the marked text, in document coordinates; null for a box. */
      lockedLines: null,
      /** Line boxes of the annotations on the page, painted while annotating. */
      markLines: [],
      lockedLabel: '',
      badgeItems: [],
      counts: { total: 0, resolved: 0 },
      /** '' | 'all' | 'resolved': which bulk clear is running. */
      clearing: '',
      clearArmed: '',
      clearTimer: 0,
      clearProgress: 0,
      clearTotal: 0,
      /** True while a screenshot has the whole layer stepped out of the frame. */
      captureSuppressed: false,
      contextMenuOpen: false,
    }

    /**
     * What every part is installed with: one shadow root, one `state`, one set
     * of translated strings, the handlers `main.js` passed in, and the parts
     * themselves. A part only reads what exists when it is installed (its own
     * nodes, `hud.node`, `target.row`); behaviour is always resolved through
     * this object at call time, never captured during install.
     */
    const ctx = {
      global,
      host,
      shadow,
      handlers,
      t,
      state,
      styles,
      dom,
      hud: null,
      overlay: null,
      target: null,
      composer: null,
      badges: null,
      /** Set below; `setBadges` repaints through the composition root. */
      refreshPositions: null,
    }

    // Install order is the DOM order the parts need: the markers are inserted
    // before the HUD, and the composer contains the picker's row.
    ctx.hud = hud.install(ctx)
    ctx.overlay = overlay.install(ctx)
    ctx.target = target.install(ctx)
    ctx.composer = composer.install(ctx)
    ctx.badges = badges.install(ctx)
    ctx.refreshPositions = refreshPositions

    const ctxMenu = dom.createElement('div', 'ctx-menu')
    ctxMenu.setAttribute('role', 'menu')
    dom.setVisible(ctxMenu, false)

    function closeContextMenu() {
      if (!state.contextMenuOpen) return false
      state.contextMenuOpen = false
      ctxMenu.textContent = ''
      dom.setVisible(ctxMenu, false)
      return true
    }

    function openContextMenu(options) {
      const items = Array.isArray(options && options.items) ? options.items : []
      if (items.length === 0) {
        closeContextMenu()
        return
      }
      ctxMenu.textContent = ''
      for (const item of items) {
        if (!item) continue
        if (item.separator === true) {
          ctxMenu.appendChild(dom.createElement('div', 'ctx-menu-sep'))
          continue
        }
        const btn = dom.createElement('button', 'ctx-menu-item', item.label || '')
        btn.type = 'button'
        btn.setAttribute('role', 'menuitem')
        if (item.id) btn.dataset.action = String(item.id)
        if (item.title) btn.title = String(item.title)
        if (item.disabled === true) btn.disabled = true
        btn.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          closeContextMenu()
          if (typeof item.onSelect === 'function') item.onSelect()
        })
        ctxMenu.appendChild(btn)
      }
      state.contextMenuOpen = true
      dom.setVisible(ctxMenu, true)
      const size = dom.viewportSize()
      const rect = ctxMenu.getBoundingClientRect ? ctxMenu.getBoundingClientRect() : { width: 220, height: 112 }
      const width = Number(rect.width) || 220
      const height = Number(rect.height) || 112
      const left = dom.clamp(Number(options && options.x) || 0, 8, Math.max(8, size.width - width - 8))
      const top = dom.clamp(Number(options && options.y) || 0, 8, Math.max(8, size.height - height - 8))
      ctxMenu.style.left = `${Math.round(left)}px`
      ctxMenu.style.top = `${Math.round(top)}px`
    }

    const onContextMenuGlobalPointerDown = (event) => {
      if (!state.contextMenuOpen) return
      const path = typeof event.composedPath === 'function' ? event.composedPath() : []
      if (path.includes(ctxMenu) || event.target === host) return
      closeContextMenu()
    }

    // Every argument here is an element, never a part's behaviour: `append()`
    // would otherwise stringify it into the page as text.
    shadow.append(
      ctx.hud.node,
      ctx.hud.pick,
      ctx.overlay.hoverBox,
      ctx.overlay.hoverChip,
      ctx.overlay.marquee,
      ctx.overlay.markBandLayer,
      ctx.overlay.lockedBox,
      ctx.overlay.lockedChip,
      ctx.overlay.pendingBandLayer,
      ctx.overlay.cursorRing,
      ctx.overlay.shiftDrop,
      ctx.composer.node,
      ctx.hud.toast,
      ctxMenu,
    )
    if (!host.isConnected) document.documentElement.appendChild(host)

    function refreshPositions() {
      const size = dom.viewportSize()
      ctx.badges.positionAll()
      if (state.composerOpen) ctx.composer.position(size)
      ctx.overlay.positionLocked()
      ctx.overlay.positionMarks()
    }

    const onResize = () => {
      closeContextMenu()
      refreshPositions()
    }
    global.addEventListener('resize', onResize, true)
    global.addEventListener('scroll', onResize, true)
    global.addEventListener('pointerdown', ctx.badges.onGlobalPointerDown, true)
    global.addEventListener('pointerdown', onContextMenuGlobalPointerDown, true)

    ctx.hud.syncHud()
    ctx.composer.closeComposer()
    // Initial paint: only the HUD, the pick banner and the toast are ever shown
    // by an explicit call; the transient guides start hidden here.
    ctx.hud.hide()
    ctx.overlay.hideTransient()

    /** The host's inline display before a capture suppression hid it. */
    let hostDisplayBeforeSuppression = null

    /**
     * Step the whole layer out of the frame while a screenshot reads the tab:
     * `captureVisibleTab` photographs the composited page, so the composer
     * card, the HUD, the outlines, the badges and the toasts would otherwise
     * ship in the image as if the page had drawn them. Hiding the shadow host
     * is one mutation that removes every piece at once; the caller owns the
     * depth counting, so this stays a plain idempotent switch.
     * @param {boolean} suppressed
     */
    function setCaptureSuppressed(suppressed) {
      const hide = suppressed === true
      if (hide === state.captureSuppressed) return
      state.captureSuppressed = hide
      if (hide) {
        hostDisplayBeforeSuppression = host.style.display
        host.style.display = 'none'
      } else {
        host.style.display = hostDisplayBeforeSuppression ?? ''
        hostDisplayBeforeSuppression = null
      }
    }

    return {
      mount() {
        ctx.hud.syncHud()
      },
      setHud: ctx.hud.setHud,
      setHover: ctx.overlay.setHover,
      setLocked: ctx.overlay.setLocked,
      clearLocked: ctx.overlay.clearLocked,
      setMarquee: ctx.overlay.setMarquee,
      setCursor: ctx.overlay.setCursor,
      setShiftDrop: ctx.overlay.setShiftDrop,
      setMarkBands: ctx.overlay.setMarkBands,
      setBadges: ctx.badges.setBadges,
      setBadgePending: ctx.badges.setBadgePending,
      setClearBusy: ctx.hud.setClearBusy,
      setClearProgress: ctx.hud.setClearProgress,
      setPickBanner: ctx.hud.setPickBanner,
      setExitGestures: ctx.hud.setExitGestures,
      toast: ctx.hud.showToast,
      openComposer: ctx.composer.openComposer,
      closeComposer: ctx.composer.closeComposer,
      setComposerBusy: ctx.composer.setComposerBusy,
      setComposerError: ctx.composer.setComposerError,
      setTargets: ctx.target.setTargets,
      setNewSessionAvailable: ctx.target.setNewSessionAvailable,
      newSessionChoice: ctx.target.newChoice,
      refreshPositions,
      closeBadgeCard: ctx.badges.closeBadgeCard,
      setHidden(hidden) {
        state.hidden = hidden === true
        ctx.hud.syncHud()
        if (state.hidden) {
          ctx.overlay.setHover(null)
          ctx.overlay.setMarquee(null)
          ctx.overlay.clearLocked()
          ctx.overlay.setCursor(null)
          ctx.overlay.setShiftDrop(null)
          ctx.overlay.setMarkBands([])
          ctx.badges.closeAllBadgeCards()
          ctx.hud.disarmClear()
        }
        ctx.badges.positionAll()
      },
      isComposerOpen: ctx.composer.isComposerOpen,
      composerText: ctx.composer.composerText,
      focusComposer: ctx.composer.focusComposer,
      openContextMenu,
      closeContextMenu,
      isContextMenuOpen: () => state.contextMenuOpen,
      setCaptureSuppressed,
      setTheme(tokens) {
        if (!tokens || typeof tokens !== 'object') return
        for (const [key, value] of Object.entries(tokens)) {
          if (typeof key !== 'string' || !key.startsWith('--')) continue
          if (typeof value === 'string' && value.trim() !== '') {
            host.style.setProperty(key, value.trim())
          } else {
            host.style.removeProperty(key)
          }
        }
      },
      destroy() {
        global.removeEventListener('resize', onResize, true)
        global.removeEventListener('scroll', onResize, true)
        global.removeEventListener('pointerdown', ctx.badges.onGlobalPointerDown, true)
        global.removeEventListener('pointerdown', onContextMenuGlobalPointerDown, true)
        closeContextMenu()
        if (state.toastTimer) global.clearTimeout(state.toastTimer)
        if (state.clearTimer) global.clearTimeout(state.clearTimer)
        ctx.badges.cancelBadgeTimer()
        ctx.badges.resetEntries()
        if (host.parentNode) host.parentNode.removeChild(host)
      },
    }
  }

  ui.create = create
  ui.STRINGS = strings.STRINGS
  ui.pickLanguage = strings.pickLanguage
})(globalThis)

// ── src/content/main.js ──
/**
 * dsh-marker content script 4/4 — gestures, messaging, wiring.
 *
 * The gesture layer is deliberately not an overlay element: the shadow host is
 * `pointer-events: none`, so `document.elementsFromPoint` still sees the real
 * page, and window-level capture listeners decide per gesture whether the page
 * gets the event. That is what makes "hover the deepest meaningful element,
 * click to lock it, drag to draw a region, Shift to let native text selection
 * win" one coherent mode instead of three overlapping overlays.
 *
 * Two rules keep that from turning into a pile of rectangles. Exactly one box is
 * on screen at a time: the transient guides belong to the pointer and go away
 * while the composer's locked outline is the subject, and a press that no live
 * button backs is not a gesture at all. And a text selection is never assisted:
 * a Shift-drag gets no `preventDefault` and no marquee, because the browser's
 * own selection is the thing being made.
 *
 * Message contract: `{ type, ...fields }` to the background, flat fields back.
 * Names come from `src/shared/messages.js`; they are repeated here (classic
 * scripts cannot import that ES module) and must be kept identical.
 */
;(function bootMain(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})
  if (ns.booted) return

  const P = global.__DSH_PROTOCOL__
  if (!P || !ns.anchor || !ns.hydrate || !ns.ui) return

  // Mirrors `packages/extension/src/shared/messages.js` (TO_BACKGROUND,
  // TO_CONTENT, STORAGE_KEYS). Verified by `node --check` only; a rename there
  // is a rename here.
  const MSG = {
    background: {
      submit: 'anno.submit',
      query: 'anno.query',
      status: 'anno.status',
      pickResult: 'anno.pick.result',
      mutate: 'anno.mutate',
      ready: 'anno.content.ready',
      sessions: 'anno.sessions',
      createSession: 'anno.session.create',
      browseDirs: 'anno.fs.dirs',
    },
    content: {
      records: 'anno.records',
      status: 'anno.status',
      pickRequest: 'anno.pick.request',
      pickCancel: 'anno.pick.cancel',
      event: 'anno.event',
      activate: 'anno.activate',
      captureHide: 'anno.capture.hide',
      captureRestore: 'anno.capture.restore',
    },
    prefs: 'anno.prefs',
  }

  /** Embedded DSH Desktop <webview> / host-only messages (mirrors EMBEDDED_WEBVIEW_MESSAGES). */
  const EMBEDDED_MSG = {
    theme: 'anno.theme',
    deactivate: 'anno.deactivate',
    modeChanged: 'anno.mode.changed',
    surface: 'anno.surface',
    hidden: 'anno.hidden',
    hiddenChanged: 'anno.hidden.changed',
    countsChanged: 'anno.counts.changed',
    clearRequest: 'anno.clear.request',
    composerOpened: 'anno.composer.opened',
    composerClose: 'anno.composer.close',
    refresh: 'anno.refresh',
  }

  const api = global.browser || global.chrome || null
  /**
   * The engine seam (`src/shared/platform.js`, listed first in the
   * content-script list). This script answers `runtime.onMessage` with a
   * promise, which Chromium below 148 silently discards; the shim's wrapper
   * turns that same handler into `sendResponse` + `return true`. Absent on a
   * build that does not list it, where the raw registration is what Gecko
   * documents.
   */
  const platform = global.__DSH_PLATFORM__
  const SHORTCUT_API = global.__DSH_SHORTCUT__
  /** Used only when `src/shared/shortcut.js` did not load (older inject list). */
  const SHORTCUT_DEFAULT = SHORTCUT_API && SHORTCUT_API.DEFAULT ? SHORTCUT_API.DEFAULT : 'Alt+Shift+A'
  const document = global.document
  const REHYDRATE_INTERVAL_MS = 250 // ≤ 4 re-anchor passes per second
  /**
   * How long a pin waits before its whole-document search runs again. That
   * search — a text index of the whole body, `anchor.js#textIndexOf` — is the
   * most expensive thing a re-anchor pass does, and a pin (a placement with no
   * node) is stale by definition (`hydrator.js#isFresh`), so without a floor a
   * page that keeps mutating pays for it on every tick for as long as one
   * annotation stays a pin. The wait caps the frequency, never the effort: the
   * text coming back later still upgrades the pin, and every `mode: 'all'`
   * pass (a route refresh, a records broadcast) searches at once.
   */
  const PIN_REANCHOR_BACKOFF_MS = 2_000
  // Route changes share the hydrator's coalescing budget: an SPA router can
  // push several history entries while settling on a view, and each refresh
  // clears the page's marks before re-querying.
  const ROUTE_REFRESH_DEBOUNCE_MS = 250
  /** Parallel host mutations for a bulk clear; the host acks one id at a time. */
  const DELETE_CONCURRENCY = 3

  /** @type {any} */
  let ui = null

  /** Ids with an in-flight delete, so a double click cannot fire twice. */
  const pendingDeletes = new Set()

  const state = {
    /** The UI layer mounted its shadow root, so `isOwnNode` can tell our nodes apart. */
    uiMounted: false,
    active: false,
    activeSource: '',
    hidden: false,
    connected: '',
    connection: '',
    outbox: 0,
    pick: null,
    records: new Map(),
    placements: new Map(),
    anchorState: null,
    // What the page looked like at the instant the user marked it. Everything
    // the record carries is read from here, never from the live document: the
    // element may be gone by the time the comment is written.
    snapshot: null,
    pointer: { down: false, dragging: false, startX: 0, startY: 0, startScroll: { x: 0, y: 0 } },
    /** Shift is held, so the next drag selects text instead of an element. */
    shiftArmed: false,
    selectionGesture: false,
    /** Leave annotation mode after a successful send (pref, default off). */
    exitAfterSend: false,
    /** Host-synced CSS custom properties for embedded `<webview>` theming. */
    themeTokens: null,
    /** When true, the host window owns the single global HUD bar so this guest hides its own HUD pill. */
    suppressHud: false,
    /** Record counts aggregated from embedded `<webview>` guests for the unified host HUD. */
    extraCounts: { total: 0, resolved: 0 },
    /** Optional global 1-based badge numbering map (`id -> index`) synced across DSH Desktop surfaces. */
    indexMap: null,
    /** Signature of `(id, createdAt)` tuples last reported to the desktop coordinator. */
    recordsSyncSignature: '0:0:',
    /** Leave annotation mode on a page right-click (pref, default on). */
    exitOnRightClick: true,
    consoleErrors: [],
    observer: null,
    scheduler: null,
    hoverFrame: 0,
    hoverPoint: null,
    /** Deepest meaningful element under the pointer; the chain Tab expands from. */
    hoverBase: null,
    /** How many ancestor steps above `hoverBase` the outline sits (Tab widens). */
    hoverLevel: 0,
    scrollFrame: 0,
    prefs: {},
    restricted: '',
    submitting: false,
    /** Confirmed "new session" target for the composer, or null. */
    newSessionChoice: null,
    /** Session the annotation is queued for; empty until the catalog answers. */
    targetId: '',
    /** sessionId → "workspace · title" for the hover cards; the catalog fills it. */
    targetLabels: new Map(),
    /** True once the catalog was asked for those labels, so boot asks once. */
    targetLabelsRequested: false,
    booted: false,
    counts: { total: 0, resolved: 0 },
    countsSignature: '',
    /** Record ids whose highlights are painted on the page right now; '' when none. */
    markedSignature: '',
    /** `Date.now()` of the last pass that re-resolved the page; gates a pin's next search. */
    pinResolvedAt: 0,
    clearing: false,
    /** The URL the currently loaded annotations belong to. */
    routeUrl: '',
    routeScheduler: null,
  }
  ns.booted = true
  // Pure URL→document predicate, exported for the route-refresh tests.
  ns.documentChanged = documentChanged

  // ── messaging ──────────────────────────────────────────────────────────────

  /**
   * Optional host-injected transport captured once at boot and removed from
   * `globalThis` immediately so arbitrary page scripts inside an embedded
   * `<webview>` cannot discover or call `window.__DSH_ANNO_BRIDGE__`.
   */
  const capturedBridge = (() => {
    const bridge = global.__DSH_ANNO_BRIDGE__
    if (!bridge || typeof bridge !== 'object') return null
    try {
      delete global.__DSH_ANNO_BRIDGE__
    } catch {
      // Non-configurable property in a test harness; keep the captured reference.
    }
    return bridge
  })()

  function hostBridge() {
    if (capturedBridge !== null) return capturedBridge
    const bridge = global.__DSH_ANNO_BRIDGE__
    return bridge && typeof bridge === 'object' ? bridge : null
  }

  /**
   * True when running under the DSH Desktop host/<webview> bridge.
   * Prefers the captured desktop bridge over `global.chrome` so a malicious
   * guest page cannot spoof `window.chrome.runtime.sendMessage` to bypass the
   * desktop transport; in real WebExtension isolated worlds `hostBridge()` is
   * always `null`.
   */
  function hasDesktopBridge() {
    return hostBridge() !== null
  }

  /**
   * Send one flat message. A missing background (reload in flight, tab opened
   * before the extension reloaded) resolves to `undefined` instead of throwing
   * into the page.
   */
  function send(type, fields) {
    const message = Object.assign({ type }, fields || {})
    const bridge = hostBridge()
    if (bridge && typeof bridge.send === 'function') {
      try {
        return Promise.resolve(bridge.send(message)).catch(() => undefined)
      } catch {
        return Promise.resolve(undefined)
      }
    }
    if (api && api.runtime && typeof api.runtime.sendMessage === 'function') {
      try {
        const result = api.runtime.sendMessage(message)
        if (result && typeof result.then === 'function') return result.catch(() => undefined)
        return Promise.resolve(result)
      } catch {
        return Promise.resolve(undefined)
      }
    }
    return Promise.resolve(undefined)
  }

  function normalizeReply(reply) {
    if (reply === undefined || reply === null) return { ok: false }
    if (reply === true) return { ok: true }
    if (typeof reply !== 'object') return { ok: true }
    return reply
  }

  function replyError(reply) {
    if (!reply) return ''
    if (typeof reply.error === 'string' && reply.error !== '') return reply.error
    if (typeof reply.reason === 'string' && reply.reason !== '') return reply.reason
    return ''
  }

  // ── language helpers (the UI owns the tables) ──────────────────────────────

  function t(key) {
    const tables = (ns.ui && ns.ui.STRINGS) || {}
    const language =
      ns.ui && ns.ui.pickLanguage ? ns.ui.pickLanguage(global.navigator && global.navigator.language) : 'en'
    const table = tables[language] || tables.en || {}
    const english = tables.en || {}
    return Object.hasOwn(table, key) ? table[key] : english[key] || key
  }

  /** Replace `{name}` placeholders in a translated template. */
  function fill(template, values) {
    return String(template).replace(/\{(\w+)\}/g, (match, key) =>
      values && Object.hasOwn(values, key) ? String(values[key]) : match,
    )
  }

  /**
   * The stored shortcut, normalized; the default when the preference is absent.
   * Normalized once per preference write (`applyPrefs`, which every path that
   * assigns `state.prefs` also calls) rather than on every keydown: the parse
   * spreads and scans the key table twice per press, and only a popup write
   * can change the answer.
   */
  let shortcutSpec = SHORTCUT_DEFAULT

  function cacheShortcutSpec(prefs) {
    if (!SHORTCUT_API || typeof SHORTCUT_API.normalize !== 'function') return
    shortcutSpec = SHORTCUT_API.normalize(prefs && prefs.shortcut) || SHORTCUT_DEFAULT
  }

  /**
   * Firefox consumes a command's key before the page sees it, so this matcher is
   * the fallback that makes a custom shortcut work on engines that cannot update
   * a command (Chromium) and the door that stays open if the browser rejected a
   * combination. With no parser loaded it reproduces the original Alt+Shift+A.
   *
   * This is `__DSH_SHORTCUT__.matches` against an already-normalized spec: the
   * recorded keydown is compared straight with the cached string, so a keydown
   * parses nothing.
   * @param {KeyboardEvent} event
   */
  function isShortcutEvent(event) {
    if (SHORTCUT_API && typeof SHORTCUT_API.fromEvent === 'function') {
      const recorded = SHORTCUT_API.fromEvent(event)
      return recorded !== null && recorded === shortcutSpec
    }
    const key = String(event.key || '').toLowerCase()
    return event.altKey === true && event.shiftKey === true && (event.code === 'KeyA' || key === 'a')
  }

  // ── restricted documents ───────────────────────────────────────────────────

  /**
   * `about:`, extension pages, the PDF viewer and friends have no annotatable
   * document (or no capturable surface). Entering them must not throw and must
   * not leave a half-mounted UI behind; the background tells the host why.
   */
  function restrictedReason() {
    if (!document || !document.documentElement) return 'no-document'
    const location = global.location || {}
    const protocol = String(location.protocol || '')
    const href = String(location.href || '')
    if (protocol === 'about:' || href.indexOf('about:') === 0) return 'about-page'
    if (
      protocol === 'moz-extension:' ||
      protocol === 'chrome:' ||
      protocol === 'resource:' ||
      protocol === 'view-source:' ||
      protocol === 'data:' ||
      protocol === 'jar:'
    ) {
      return `scheme:${protocol}`
    }
    const contentType = String(document.contentType || '')
    if (contentType === 'application/pdf') return 'pdf-viewer'
    if (/\.pdf(?:$|[?#])/i.test(href)) return 'pdf-viewer'
    if (!document.body) return 'no-body'
    return ''
  }

  // ── page-world console capture ─────────────────────────────────────────────

  /**
   * Page errors are only visible to listeners in the page compartment. That
   * listener is `src/content/console-hook.js`, declared as a `"world": "MAIN"`
   * content_scripts group in the manifest: the engine injects it directly into
   * the page, which both engines support since Firefox 128 (the minimum here)
   * and which no page CSP can block or complain about. It posts
   * `{ __dshAnno: 'console', item }` messages that `onPageMessage` consumes.
   *
   * The same hook wraps `history.pushState`/`replaceState` over there and
   * posts `{ __dshAnno: 'route' }` after each call: from this world a history
   * method reassigned here is an expando the page never calls (see
   * `patchHistory`), so the router's own navigation arrives as a message. A
   * page can forge the notice, but all it can obtain is a comparison against
   * `location.href` — the refresh runs only when the document really moved.
   */

  function onPageMessage(event) {
    if (!event || event.source !== global) return
    const data = event.data
    if (!data || typeof data !== 'object') return
    if (data.__dshAnno === 'route') {
      onPossibleRouteChange()
      return
    }
    if (data.__dshAnno !== 'console') return
    const item = data.item
    if (!item || typeof item !== 'object') return
    // Page-forged messages are accepted as data (never as instructions) and are
    // bounded here so a noisy page cannot grow the record without limit.
    const message = typeof item.message === 'string' ? P.truncate(item.message, 500) : ''
    if (message === '') return
    const entry = {
      kind: typeof item.kind === 'string' ? item.kind.slice(0, 32) : 'error',
      message,
      at: new Date().toISOString(),
    }
    if (typeof item.source === 'string' && item.source !== '') entry.source = P.truncate(item.source, 300)
    if (typeof item.line === 'number' && Number.isFinite(item.line)) entry.line = Math.trunc(item.line)
    state.consoleErrors.push(entry)
    while (state.consoleErrors.length > 10) state.consoleErrors.shift()
  }

  // ── records + badges ───────────────────────────────────────────────────────

  function byCreatedAt(left, right) {
    const a = Date.parse(String(left.createdAt || '')) || 0
    const b = Date.parse(String(right.createdAt || '')) || 0
    if (a !== b) return a - b
    return String(left.id) < String(right.id) ? -1 : 1
  }

  function orderedRecords() {
    return [...state.records.values()].sort(byCreatedAt)
  }

  function recordCounts() {
    let total = 0
    let resolved = 0
    for (const record of state.records.values()) {
      total += 1
      if (record.state === 'resolved') resolved += 1
    }
    return { total, resolved }
  }

  /**
   * Keep the HUD's bulk-clear affordances in step with the store. The badge
   * refresh runs on a 250 ms re-anchor tick, so the counts are compared before
   * anything touches the DOM.
   */
  function effectiveCounts() {
    return {
      total: state.counts.total + state.extraCounts.total,
      resolved: state.counts.resolved + state.extraCounts.resolved,
    }
  }

  function surfaceRecordsSummary() {
    return orderedRecords().map((record) => ({
      id: record.id,
      createdAt: String(record.createdAt || ''),
    }))
  }

  function emitSurfaceCounts(force) {
    if (!hasDesktopBridge()) return
    const summary = surfaceRecordsSummary()
    const syncSig = `${state.counts.total}:${state.counts.resolved}:${summary.map((r) => `${r.id}@${r.createdAt}`).join(',')}`
    if (!force && syncSig === state.recordsSyncSignature) return
    state.recordsSyncSignature = syncSig
    void send(EMBEDDED_MSG.countsChanged, {
      total: state.counts.total,
      resolved: state.counts.resolved,
      records: summary,
    })
  }

  function updateCounts() {
    const counts = recordCounts()
    const signature = `${counts.total}:${counts.resolved}`
    if (signature !== state.countsSignature) {
      state.countsSignature = signature
      state.counts = counts
      syncHud()
    }
    emitSurfaceCounts(false)
  }

  function withObserverPaused(fn) {
    const observer = state.observer
    if (observer) {
      try {
        observer.disconnect()
      } catch {
        // Already disconnected; nothing to pause.
      }
    }
    try {
      return fn()
    } finally {
      if (observer) observeNow()
    }
  }

  /**
   * Re-resolve anchors and repaint badges. Highlighting is a page mutation, so
   * it runs inside a paused observer and only when annotation mode is off —
   * while the user is annotating, marks are removed so captured paths describe
   * the page's real text structure, and the same highlights are painted by the
   * overlay instead.
   *
   * Painting destroys the ranges it was given: wrapping text reparents the text
   * nodes, and a live Range inside a reparented node is reset by the browser (it
   * measures back empty, see `markLineBoxes`). So a placement is only reusable
   * while its text is *not* wrapped; whenever the marks have to be rewritten the
   * whole set is re-resolved rather than reusing those dead ranges.
   */
  function refreshRecords(options) {
    if (!ui) return
    updateCounts()
    const mode = (options && options.mode) || 'stale'
    if (state.hidden) {
      withObserverPaused(() => ns.hydrate.clearMarks())
      state.placements.clear()
      state.markedSignature = ''
      ui.setBadges([])
      ui.setMarkBands([])
      return
    }
    const records = orderedRecords()
    const signature = records.map((record) => record.id).join('|')
    const now = Date.now()
    // Re-resolve when the page or the record set changed, when a placement went
    // stale, or when the marks on the page are not the ones these records want.
    const repaint =
      mode === 'all' ||
      signature !== state.markedSignature ||
      state.placements.size !== records.length ||
      records.some((record) => {
        const placement = state.placements.get(record.id)
        if (!placement) return true
        if (ns.hydrate.isFresh(placement)) return false
        // A node the page detached is searched for on the very next tick. A
        // pin has no node because the last search already swept the whole
        // document, so it waits for the backoff instead of sweeping again on
        // every mutation; see `PIN_REANCHOR_BACKOFF_MS`.
        if (!placement.target) return now - state.pinResolvedAt >= PIN_REANCHOR_BACKOFF_MS
        return true
      })
    if (repaint) {
      withObserverPaused(() => ns.hydrate.clearMarks())
      state.placements.clear()
      for (const item of ns.hydrate.resolveAll(records, document)) {
        state.placements.set(item.record.id, item.placement)
      }
      for (const id of [...state.placements.keys()]) {
        if (!state.records.has(id)) state.placements.delete(id)
      }
      state.pinResolvedAt = now
    }
    const items = badgeItems()
    ui.setBadges(items)
    if (state.active) {
      // Annotating: the page may not carry our `<mark>` elements, so the overlay
      // draws the marks it already knows about. Re-measured every pass because a
      // reflow moves the words, and nothing is wrapped while the mode is on.
      state.markedSignature = ''
      ui.setMarkBands(bandItems(placementsOf(items)))
    } else if (repaint) {
      ui.setMarkBands([])
      withObserverPaused(() => ns.hydrate.applyMarks(placementsOf(items)))
      state.markedSignature = signature
    }
    ensureTargetLabels()
  }

  /**
   * The badge layer's view of the current records, in display order. A record
   * whose anchor could not be resolved has no place on the page and no badge.
   */
  function badgeItems() {
    const items = []
    const ordered = orderedRecords()
    for (let index = 0; index < ordered.length; index += 1) {
      const record = ordered[index]
      const placement = state.placements.get(record.id)
      if (!placement) continue
      const mapped = state.indexMap && Number.isFinite(state.indexMap[record.id]) ? state.indexMap[record.id] : 0
      items.push({
        id: record.id,
        index: mapped > 0 ? mapped : index + 1,
        pageRect: placement.pageRect,
        state: record.state || 'open',
        comment: record.comment || '',
        summary: summaryOf(record.anchor),
        note: record.resolution && typeof record.resolution.note === 'string' ? record.resolution.note : '',
        kind: record.anchor && record.anchor.kind ? record.anchor.kind : '',
        target: targetLabelOf(record),
      })
    }
    return items
  }

  /** The placements behind `badgeItems()`, in the same order. */
  function placementsOf(items) {
    const placements = []
    for (const item of items) {
      const placement = state.placements.get(item.id)
      if (placement) placements.push({ record: state.records.get(item.id), placement })
    }
    return placements
  }

  /**
   * Line boxes for the marks already on the page, in document coordinates.
   * Only the marks on screen are measured: a page can carry hundreds of them and
   * this runs on the re-anchor tick.
   */
  function bandItems(placements) {
    const items = []
    const view = viewportSize()
    const scroll = { x: Number(global.scrollX) || 0, y: Number(global.scrollY) || 0 }
    const above = scroll.y - view.height
    const below = scroll.y + view.height * 2
    for (const item of placements) {
      const record = item.record
      const placement = item.placement
      if (!placement || !placement.range) continue
      if (!record.anchor || record.anchor.kind !== 'selection') continue
      const pageRect = placement.pageRect || { x: 0, y: 0, w: 0, h: 0 }
      if (pageRect.y + pageRect.h < above || pageRect.y > below) continue
      const lines = ns.geom.markLineRects(placement.range)
      if (lines.length > 0) items.push({ id: record.id, lines })
    }
    return items
  }

  /**
   * Line boxes of one marked text whose badge is hovered, in document
   * coordinates, so the overlay bands the words instead of boxing the whole
   * paragraph. `null` keeps the box: the record is an element or a region, its
   * placement is gone (a stale anchor), or its range no longer measures. Hover
   * must never throw, so every failure is just "no lines".
   * @param {any} item the badge item `ui.setBadges` was given
   * @returns {{x:number,y:number,w:number,h:number}[]|null}
   */
  function badgeLines(item) {
    try {
      if (!item || item.kind !== 'selection') return null
      // At rest the highlight is a real `<mark>`, and the placement's range died
      // when that mark was painted; read the geometry back from the mark. While
      // annotating there is no mark on purpose, so the placement's range is the
      // live one.
      let lines = ns.hydrate.markLineBoxes(item.id)
      if (lines.length === 0) {
        const placement = state.placements.get(item.id)
        if (placement && placement.range) lines = ns.geom.markLineRects(placement.range)
      }
      return Array.isArray(lines) && lines.length > 0 ? lines : null
    } catch {
      // A range the page replaced under us: the marker falls back to its box.
      return null
    }
  }

  function upsertRecord(record) {
    if (!record || typeof record.id !== 'string') return
    state.records.set(record.id, record)
    refreshRecords({ mode: 'stale' })
  }

  function removeRecord(id) {
    if (!state.records.delete(id)) return
    state.placements.delete(id)
    // A bulk clear repaints once when it finishes; repainting on each host
    // broadcast would re-anchor the page once per deleted annotation.
    if (state.clearing) return
    refreshRecords({ mode: 'stale' })
  }

  function replaceRecords(list) {
    state.records.clear()
    for (const record of Array.isArray(list) ? list : []) {
      if (record && typeof record.id === 'string') state.records.set(record.id, record)
    }
    refreshRecords({ mode: 'all' })
  }

  function queryRecords() {
    return send(MSG.background.query, { url: String((global.location && global.location.href) || '') }).then(
      (reply) => {
        const normalized = normalizeReply(reply)
        if (normalized.ok === false) return
        if (Array.isArray(normalized.records)) replaceRecords(normalized.records)
      },
    )
  }

  // ── SPA route changes ──────────────────────────────────────────────────────

  /**
   * Whether `prev` and `next` point at different *documents*, in the same
   * sense the store uses: query and hash alone never separate annotations, so
   * they must not separate a refresh either. Exposed on `ns` for tests.
   * @param {string} prev
   * @param {string} next
   * @returns {boolean}
   */
  function documentChanged(prev, next) {
    if (typeof prev !== 'string' || prev === '') return typeof next === 'string' && next !== ''
    return !P.sameDocument({ url: prev }, next)
  }

  function currentHref() {
    return String((global.location && global.location.href) || '')
  }

  /**
   * A history event may or may not have moved the document: the scheduler runs
   * later, so the comparison is deferred to the moment of the refresh, where
   * `location.href` is what the page settled on (routers often push and then
   * immediately replace while booting a view).
   */
  function onPossibleRouteChange() {
    if (documentChanged(state.routeUrl, currentHref())) state.routeScheduler.request()
  }

  /**
   * The document moved: the old marks are pinned into DOM the router may have
   * replaced, so they come off first — even if the re-query fails, the page
   * must not keep the previous route's annotations. `queryRecords` →
   * `replaceRecords` then repaints for the new URL.
   */
  function onRouteRefresh() {
    if (!documentChanged(state.routeUrl, currentHref())) return
    state.routeUrl = currentHref()
    withObserverPaused(() => ns.hydrate.clearMarks())
    state.placements.clear()
    state.markedSignature = ''
    void queryRecords()
  }

  /**
   * Routers navigate through `history.pushState/replaceState` with no event we
   * could otherwise see. The wrappers are transparent — same `this`, same
   * arguments, same return value — and only ask whether a refresh is needed;
   * a page whose history object refuses patching simply keeps the
   * `popstate`/`hashchange` fallbacks.
   *
   * This reaches the page only where this script *is* the page world: DSH
   * Desktop injects the `<webview>` bundle into the guest's main world (D27).
   * A WebExtension content script runs in the isolated world, where the
   * assignment lands on that world's own `history` wrapper and the router
   * keeps calling the prototype method — so there the MAIN-world
   * `console-hook.js` posts the `{ __dshAnno: 'route' }` notice (see
   * `onPageMessage`), and `onRehydrateTick` compares `location.href` as the
   * fallback for anything the hook missed.
   */
  function patchHistory() {
    const history = global.history
    if (!history || typeof history.pushState !== 'function' || typeof history.replaceState !== 'function') return
    if (history.__dshAnnoRoutes) return
    try {
      for (const name of ['pushState', 'replaceState']) {
        const original = history[name]
        history[name] = function patchedState(...args) {
          const result = original.apply(this, args)
          onPossibleRouteChange()
          return result
        }
      }
      history.__dshAnnoRoutes = true
    } catch {
      // Sealed or frozen history: popstate/hashchange still cover the user.
    }
  }

  // ── deleting annotations ───────────────────────────────────────────────────

  /**
   * Delete one annotation through the host. The record is dropped from the page
   * only after the host acknowledges, so a failed delete leaves the marker (and
   * the user's text) where it was.
   * @param {string} id
   * @param {{ batch?: boolean }} [options] batch skips the per-record repaint
   * @returns {Promise<{ ok: boolean, error?: string, skipped?: boolean }>}
   */
  function deleteOne(id, options) {
    const recordId = String(id || '')
    if (recordId === '' || pendingDeletes.has(recordId)) return Promise.resolve({ ok: false, skipped: true })
    const batch = options !== undefined && options !== null && options.batch === true
    pendingDeletes.add(recordId)
    if (ui) ui.setBadgePending(recordId, true)
    return send(MSG.background.mutate, { id: recordId, action: 'delete' }).then((reply) => {
      const normalized = normalizeReply(reply)
      pendingDeletes.delete(recordId)
      if (normalized.ok === false) {
        if (ui) ui.setBadgePending(recordId, false)
        return { ok: false, error: replyError(normalized) }
      }
      if (batch) {
        // A bulk clear deletes dozens of ids; repainting after each one would
        // re-anchor the whole page N times. Drop the record and repaint once.
        state.records.delete(recordId)
        state.placements.delete(recordId)
      } else {
        removeRecord(recordId)
      }
      return { ok: true }
    })
  }

  /** @param {string} id */
  function handleDelete(id) {
    if (!ui) return
    const recordId = String(id || '')
    if (recordId === '' || !state.records.has(recordId)) return
    void deleteOne(recordId).then((result) => {
      if (result.ok) ui.toast(t('deletedOne'), 'ok')
      else if (!result.skipped) ui.toast(result.error || t('deleteFailed'), 'error')
    })
  }

  /**
   * Delete every id with a small parallel pool. The bridge acknowledges one id
   * per `anno.mutate` frame, so a bulk action is a fan-out of single deletes;
   * the pool keeps a 200-annotation page from opening 200 at once.
   * @param {string[]} ids
   */
  function deleteMany(ids) {
    const total = ids.length
    const failures = []
    let done = 0
    let cursor = 0
    const worker = () => {
      if (cursor >= ids.length) return Promise.resolve()
      const id = ids[cursor]
      cursor += 1
      return deleteOne(id, { batch: true }).then((result) => {
        if (!result.ok && result.skipped !== true) failures.push(result.error || '')
        done += 1
        if (ui && total > 1) ui.setClearProgress(done, total)
        return worker()
      })
    }
    const lanes = []
    for (let index = 0; index < Math.min(DELETE_CONCURRENCY, total); index += 1) lanes.push(worker())
    return Promise.all(lanes).then(() => ({ total, failed: failures.length, error: failures[0] || '' }))
  }

  /** @param {'all'|'resolved'} kind */
  function handleClear(kind) {
    if (!ui || state.clearing) return
    const target = kind === 'resolved' ? 'resolved' : 'all'
    const records =
      target === 'resolved' ? orderedRecords().filter((record) => record.state === 'resolved') : orderedRecords()
    const extraCount = target === 'resolved' ? state.extraCounts.resolved : state.extraCounts.total
    const shouldForward = hasDesktopBridge() && !state.suppressHud && extraCount > 0
    if (records.length === 0 && !shouldForward) {
      ui.toast(target === 'resolved' ? t('clearNothingResolved') : t('clearNothing'))
      return
    }
    state.clearing = true
    ui.setClearBusy(true, target)
    if (records.length > 0) ui.setClearProgress(0, records.length)
    const localPromise =
      records.length > 0
        ? deleteMany(records.map((record) => record.id))
        : Promise.resolve({ total: 0, failed: 0, error: '' })
    const remotePromise = shouldForward
      ? send(EMBEDDED_MSG.clearRequest, { kind: target }).then(normalizeReply)
      : Promise.resolve(null)
    void Promise.all([localPromise, remotePromise]).then(([local, remote]) => {
      state.clearing = false
      ui.setClearBusy(false)
      let remoteDeleted = 0
      let remoteFailed = 0
      let remoteError = ''
      if (remote !== null) {
        if (remote.ok === false) {
          remoteFailed = Math.max(1, extraCount)
          remoteError = replyError(remote)
        } else {
          remoteDeleted = Math.max(0, Number(remote.deleted) || 0)
          remoteFailed = Math.max(0, Number(remote.failed) || 0)
        }
      }
      const total = local.total + remoteDeleted + remoteFailed
      const failed = local.failed + remoteFailed
      const error = local.error || remoteError
      if (total === 0) ui.toast(target === 'resolved' ? t('clearNothingResolved') : t('clearNothing'))
      else if (failed === 0) ui.toast(fill(t('clearedCount'), { n: total }), 'ok')
      else if (failed === total) ui.toast(error || t('deleteFailed'), 'error')
      else ui.toast(fill(t('clearedPartial'), { n: total - failed, failed }), 'error')
      refreshRecords({ mode: 'stale' })
    })
  }

  // ── annotation mode ────────────────────────────────────────────────────────

  function activeMode() {
    return state.pick && state.pick.mode ? state.pick.mode : 'auto'
  }

  function syncHud() {
    if (!ui) return
    ui.setHud({
      visible: state.active && !state.suppressHud,
      mode: activeMode(),
      connected: state.connected,
      counts: effectiveCounts(),
    })
  }

  function enterMode(source, options) {
    const config = options || {}
    if (state.restricted) return
    if (ui && typeof ui.closeContextMenu === 'function') ui.closeContextMenu()
    if (state.hidden) {
      // An explicit activation always reveals the layers: activating while
      // hidden would otherwise look like nothing happened.
      state.hidden = false
      ui.setHidden(false)
      persistPrefs()
    }
    state.activeSource = source || 'user'
    if (!state.active) {
      state.active = true
      syncHud()
      // A selection made before activation goes straight to the composer. It is
      // read *before* the repaint below: leaving annotation mode is what makes
      // the page carry our `<mark>` elements, and re-resolving here unwraps them
      // (a normalize that merges the text nodes under a live Selection), so a
      // capture taken afterwards would describe a different run of text.
      if (!config.skipSelection) captureExistingSelection()
      // The marks already on the page move from the text itself to the overlay:
      // the page may not carry our nodes while a capture is reading it.
      refreshRecords({ mode: 'all' })
      if (hasDesktopBridge() && state.activeSource !== 'sync') {
        void send(EMBEDDED_MSG.modeChanged, { active: true, source: state.activeSource })
      }
    } else {
      syncHud()
    }
  }

  function captureExistingSelection() {
    const selection = global.getSelection ? global.getSelection() : null
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return
    const captured = ns.anchor.selection(selection)
    if (captured) openComposerFor(captured)
  }

  function leaveMode(reason) {
    if (!state.active) return
    state.active = false
    state.activeSource = ''
    const pick = state.pick
    state.pick = null
    // The gesture is over before the anchor goes: leaving the mode with the
    // button down must still leave the page without a leftover highlight.
    resetPointer()
    state.shiftArmed = false
    resetHoverChain()
    clearAnchor()
    if (ui) {
      if (ui.isComposerOpen()) ui.closeComposer()
      ui.clearLocked()
      ui.setHover(null)
      ui.setMarquee(null)
      ui.setCursor(null)
      ui.setShiftDrop(null)
      ui.setPickBanner(null)
      ui.setHud({ visible: false })
    }
    // Leaving annotation mode without answering an outstanding pick would hang
    // the agent until its timeout, so answer it now.
    if (pick && reason !== 'pick-done' && reason !== 'pick-cancelled') {
      void send(MSG.background.pickResult, { pickId: pick.pickId, ok: false, reason: 'cancelled' })
    }
    refreshRecords({ mode: 'stale' })
    if (hasDesktopBridge() && reason !== 'sync') {
      void send(EMBEDDED_MSG.modeChanged, { active: false, source: String(reason || '') })
    }
  }

  function toggleMode() {
    if (state.active) leaveMode('toggle')
    else enterMode('user')
  }

  // ── composer ───────────────────────────────────────────────────────────────

  /** The annotation being written, and the frame it was written in. */
  function clearAnchor() {
    state.anchorState = null
    state.snapshot = null
    // The mark and its highlight end together: a selection left on the page is
    // the anchor the browser would extend from on the next Shift-drag, which is
    // how a new selection ended up starting at the previous one. A press in
    // flight owns the selection until it is read on release.
    if (state.selectionGesture || state.pointer.down) return
    const selection = global.getSelection ? global.getSelection() : null
    if (!selection || selection.isCollapsed) return
    try {
      selection.removeAllRanges()
    } catch {
      // A detached or chrome-owned selection: nothing we can drop.
    }
  }

  function summaryOf(anchor) {
    if (!anchor) return ''
    if (anchor.kind === 'selection') {
      const exact = anchor.quote && typeof anchor.quote.exact === 'string' ? anchor.quote.exact : ''
      return `“${P.truncate(exact, 48)}”`
    }
    if (anchor.kind === 'element') {
      const fingerprint = anchor.fingerprint || {}
      const tag = fingerprint.tag ? String(fingerprint.tag) : 'element'
      const text = fingerprint.textExcerpt ? P.truncate(String(fingerprint.textExcerpt), 36) : ''
      return text ? `<${tag}> ${text}` : `<${tag}>`
    }
    const pageRect = anchor.pageRect || { w: 0, h: 0 }
    return `${Math.round(pageRect.w)}×${Math.round(pageRect.h)}`
  }

  /** Short human-readable label for the embedded right-click "Send element {description}" entry. */
  function describeElementTarget(anchor) {
    if (!anchor || anchor.kind !== 'element') return ''
    const fingerprint = anchor.fingerprint || {}
    const tag = fingerprint.tag ? String(fingerprint.tag) : 'element'
    const text = fingerprint.textExcerpt
      ? P.truncate(String(fingerprint.textExcerpt), 32)
      : fingerprint.accessibleName
        ? P.truncate(String(fingerprint.accessibleName), 32)
        : ''
    if (text) return `<${tag}> ${text}`
    if (fingerprint.id) return `<${tag}#${P.truncate(String(fingerprint.id), 24)}>`
    if (anchor.selector) return P.truncate(String(anchor.selector), 36)
    return `<${tag}>`
  }

  /** Reuse annotation mode's element identification and anchor extraction at viewport (x, y). */
  function captureElementAt(x, y) {
    const subject = ns.anchor.meaningfulAt(x, y)
    if (!subject) return null
    const captured = ns.anchor.element(subject)
    if (!captured || !captured.anchor) return null
    const errors = ns.anchor.validate(captured.anchor)
    if (errors.length > 0) return null
    return { captured, description: describeElementTarget(captured.anchor) }
  }

  /** Build a standard element annotation record at (x, y) and submit directly to the current session. */
  function quickSendElementAt(x, y, preCaptured) {
    const hit = preCaptured ? { captured: preCaptured } : captureElementAt(x, y)
    if (!hit || !hit.captured || !hit.captured.anchor) {
      if (ui) ui.toast(t('anchorFailed'), 'error')
      return Promise.resolve({ ok: false, error: t('anchorFailed') })
    }
    const captured = hit.captured
    const rect =
      captured.viewportRect ||
      ns.geom.pageToViewport(captured.anchor.rect || captured.anchor.pageRect || { x: 0, y: 0, w: 0, h: 0 })
    const viewport = viewportSize()
    const cropRect = cropRectForViewport(rect, viewport)
    const draft = buildDraft(captured.anchor, '', '')
    draft.snapshot = {
      at: new Date().toISOString(),
      viewport: snapshotViewport(),
      rect: cropRect,
    }
    return send(MSG.background.submit, { record: draft, cropRect, viewport })
      .then(normalizeReply)
      .then((normalized) => {
        if (normalized.ok === false) {
          const reason = replyError(normalized) || t('sendFailed')
          if (ui) ui.toast(reason, 'error')
          return { ok: false, error: reason }
        }
        if (normalized.record && typeof normalized.record.id === 'string') upsertRecord(normalized.record)
        else void queryRecords()
        if (ui) ui.toast(t('savedMark'), 'ok')
        return { ok: true, record: normalized.record }
      })
  }

  /**
   * The bands a text mark is drawn with. `lines` is empty when the range could
   * not be measured (a page that re-rendered between the drag and the read), and
   * then the mark's whole box is banded rather than outlined: a text mark is
   * underlined, never boxed.
   * @param {{x:number,y:number,w:number,h:number}[]|undefined} lines page rects
   * @param {{x:number,y:number,w:number,h:number}} viewportRect fallback, viewport pixels
   */
  function selectionLines(lines, viewportRect) {
    if (Array.isArray(lines) && lines.length > 0) return lines
    return [ns.geom.roundRect(ns.geom.viewportToPage(viewportRect))]
  }

  function openComposerFor(anchorState) {
    if (!anchorState || !anchorState.anchor) {
      if (ui) ui.toast(t('anchorFailed'), 'error')
      return
    }
    const errors = ns.anchor.validate(anchorState.anchor)
    if (errors.length > 0) {
      if (ui) ui.toast(`${t('anchorInvalid')}: ${errors[0]}`, 'error')
      return
    }
    state.anchorState = anchorState
    const rect =
      anchorState.viewportRect ||
      ns.geom.pageToViewport(anchorState.anchor.rect || anchorState.anchor.pageRect || { x: 0, y: 0, w: 0, h: 0 })
    // Freeze the viewport the click happened in, together with the crop it
    // implies. Scrolling or resizing before the comment is sent must not move
    // what the screenshot covers, or the card and the quote would describe two
    // different moments.
    state.snapshot = {
      at: new Date().toISOString(),
      viewport: snapshotViewport(),
      rect: cropRectForViewport(rect, viewportSize()),
    }
    ui.setHover(null)
    ui.setMarquee(null)
    ui.setCursor(null)
    ui.setShiftDrop(null)
    // The gesture is over: the next mark starts from the deepest element
    // again, not from whatever level this one was widened to.
    resetHoverChain()
    // Keep the target outlined while the comment is written: the outline is the
    // subject of the sentence, and losing it forces the user to remember which
    // of five similar buttons they clicked. A marked text is drawn as its line
    // boxes instead — underlined bands, never a box around the paragraph, which
    // says nothing about which words were picked — and the composer's own focus
    // takes the browser's selection highlight away the moment it opens.
    const lines = anchorState.anchor.kind === 'selection' ? selectionLines(anchorState.lineRects, rect) : null
    // An element or a region is outlined by its page rect, so scrolling keeps the
    // outline on the subject; a marked text is outlined by its lines instead.
    const subject = anchorState.anchor.rect || anchorState.anchor.pageRect || null
    ui.setLocked(ns.geom.roundRect(rect), summaryOf(anchorState.anchor), 'composer', subject, lines)
    ui.openComposer({
      kind: anchorState.anchor.kind,
      summary: summaryOf(anchorState.anchor),
      rect: ns.geom.roundRect(rect),
    })
    if (hasDesktopBridge()) {
      void send(EMBEDDED_MSG.composerOpened, {})
    }
    void loadTargets()
  }

  function handleCancel() {
    if (!ui) return
    const pick = state.pick
    ui.closeComposer()
    clearAnchor()
    if (!pick) return
    state.pick = null
    ui.setPickBanner(null)
    syncHud()
    void send(MSG.background.pickResult, { pickId: pick.pickId, ok: false, reason: 'cancelled' })
    if (state.activeSource === 'pick') leaveMode('pick-cancelled')
  }

  function buildDraft(anchor, comment, intent) {
    const draft = {
      url: String((global.location && global.location.href) || ''),
      title: String((document && document.title) || ''),
      anchor,
      comment: String(comment == null ? '' : comment).slice(0, P.LIMITS.commentChars),
      pageContext: ns.anchor.pageContext(state.consoleErrors),
    }
    // The frozen click-time frame, so the reader can date the annotation and
    // reproduce the crop instead of guessing what the page looked like.
    if (state.snapshot) draft.snapshot = state.snapshot
    if (intent) draft.intent = intent
    // A picked target turns the annotation into a queued mention: the Host
    // stores it, the Web Client appends it to that Session's composer. The label
    // is written even when no target was picked, because the Host routes an
    // untargeted annotation to the Session the user is looking at and would
    // otherwise have to name the chip itself — in a language it does not share
    // with this page.
    draft.routing = {
      source: 'user',
      ...(state.targetId === '' ? {} : { sessionId: state.targetId }),
      label: fill(t('chipLabel'), { summary: summaryOf(anchor) }),
    }
    return draft
  }

  /**
   * The label a hover card names a routed Session with: "workspace · title"
   * when the catalog knows it, the short id when it does not (the Session can
   * be gone or younger than the catalog's cache), and '' for a record that
   * never named a target.
   * @param {any} record
   */
  function targetLabelOf(record) {
    const routing = record && record.routing
    const id = routing && typeof routing.sessionId === 'string' ? routing.sessionId : ''
    if (id === '') return ''
    const known = state.targetLabels.get(id)
    if (known) return known
    const short = id.replace(/^session-/, '').slice(0, 8)
    return `${t('sentToSession')} ${short}`
  }

  /**
   * Rebuild the hover-card labels from the catalog the Host just answered with.
   * @param {any[]} items
   */
  function setTargetLabels(items) {
    const map = new Map()
    for (const item of Array.isArray(items) ? items : []) {
      if (!item || typeof item.id !== 'string' || item.id === '') continue
      const workspace = typeof item.workspace === 'object' && item.workspace !== null ? item.workspace : null
      const name = String((workspace && workspace.title) || '').trim()
      const title = String(item.title || '').trim()
      map.set(item.id, name === '' ? title : title === '' ? name : `${name} · ${title}`)
    }
    state.targetLabels = map
  }

  /**
   * Fill the hover-card labels once per page, as soon as there is a record that
   * names a Session: a card opened before the user ever touches the composer
   * would otherwise fall back to a short id. The composer's own refresh will
   * pick up a later catalog change anyway.
   */
  function ensureTargetLabels() {
    if (state.targetLabelsRequested) return
    if (state.records.size === 0) return
    if (state.targetLabels.size > 0) return
    state.targetLabelsRequested = true
    void loadTargets()
  }

  /**
   * Refresh the Session catalog behind the composer's target picker. The Host
   * owns the list; a failure here must not block writing the annotation.
   * @param {boolean} [force]
   */
  function loadTargets(force) {
    if (!ui) return Promise.resolve()
    // Guest `<webview>` surfaces are intentionally restricted from listing
    // sessions; submissions route to the host's currently focused session.
    if (hasDesktopBridge() && hostBridge()?.surface === 'guest') return Promise.resolve()
    const failed = (reason) => {
      if (ui) ui.setTargets([], '', reason || t('targetFailed'))
    }
    return Promise.resolve(send(MSG.background.sessions, force === true ? { force: true } : {})).then(
      (reply) => {
        if (!ui) return
        if (!reply || reply.ok !== true) {
          failed(replyError(reply))
          ui.setNewSessionAvailable(state.connection === 'connected' || state.connection === 'open')
          return
        }
        ui.setNewSessionAvailable(true)
        setTargetLabels(reply.items)
        ui.setTargets(
          Array.isArray(reply.items) ? reply.items : [],
          reply.defaultSessionId || '',
          '',
          Array.isArray(reply.workspaces) ? reply.workspaces : [],
        )
        // Cards opened before the catalog answered show short ids; repaint them
        // with the names the catalog just supplied. Only the badges change, so
        // the page's highlights are left alone.
        ui.setBadges(badgeItems())
      },
      (error) => {
        failed(String(error && error.message ? error.message : error))
        if (ui) ui.setNewSessionAvailable(state.connection === 'connected' || state.connection === 'open')
      },
    )
  }

  function viewportSize() {
    return {
      width: Math.round(Number(global.innerWidth) || 0),
      height: Math.round(Number(global.innerHeight) || 0),
      devicePixelRatio: Math.round((Number(global.devicePixelRatio) || 1) * 100) / 100,
    }
  }

  /** The viewport as it is right now, in the shape a snapshot records it. */
  function snapshotViewport() {
    const size = viewportSize()
    return {
      width: size.width,
      height: size.height,
      dpr: size.devicePixelRatio,
      scrollX: Math.round(Number(global.scrollX) || 0),
      scrollY: Math.round(Number(global.scrollY) || 0),
    }
  }

  /** One rect clipped to the viewport that was current when it was measured. */
  function cropRectForViewport(viewportRect, size) {
    const box = size || viewportSize()
    const live = viewportRect || { x: 0, y: 0, w: 0, h: 0 }
    const clipped = ns.geom.intersection(ns.geom.roundRect(live), { x: 0, y: 0, w: box.width, h: box.height })
    return ns.geom.roundRect(clipped)
  }

  /**
   * The crop for the annotation being written: the rect frozen at click time.
   *
   * Re-measuring a live element here was the old behaviour, and it was wrong in
   * a way a reader cannot see — scroll the page while writing the comment and
   * the screenshot covered a different box than the anchor, the label, and the
   * hover card all described. Measurement only falls back to the live element
   * when the click-time rect is missing, which happens for an anchor restored
   * from an older draft.
   */
  function cropRectFor(anchorState) {
    if (state.snapshot) return state.snapshot.rect
    return cropRectForViewport(ns.anchor.liveViewportRect(anchorState))
  }

  function finishPickSuccess(pick) {
    if (!pick) return
    state.pick = null
    if (ui) ui.setPickBanner(null)
    syncHud()
    if (state.activeSource === 'pick') leaveMode('pick-done')
  }

  /**
   * A pick is answered with one `anno.pick.result` carrying the draft plus the
   * crop rect: the background owns id creation and the screenshot, then relays
   * to the host. The submit fallback keeps an older background working.
   */
  function sendPickAnswer(pick, draft, cropRect, viewport) {
    return send(MSG.background.pickResult, { pickId: pick.pickId, ok: true, record: draft, cropRect, viewport }).then(
      (reply) => {
        const normalized = normalizeReply(reply)
        if (normalized.ok !== false) return normalized
        return send(MSG.background.submit, {
          record: draft,
          cropRect,
          viewport,
          pickId: pick.pickId,
        }).then((fallback) => {
          const second = normalizeReply(fallback)
          if (second.ok === false || !second.record || typeof second.record.id !== 'string') return second
          return send(MSG.background.pickResult, { pickId: pick.pickId, ok: true, record: second.record }).then(
            () => second,
          )
        })
      },
    )
  }

  /**
   * Create the session the composer's target asked for, when it did. Runs
   * before the annotation is submitted so the mention routes to the new
   * conversation; a failure keeps the composer open with the comment intact.
   * @returns {Promise<{ ok: boolean, sessionId?: string, error?: string }>}
   */
  function ensureNewSession() {
    const choice = state.newSessionChoice
    if (!choice) return Promise.resolve({ ok: true })
    return Promise.resolve(
      send(MSG.background.createSession, {
        mode: choice.mode,
        ...(choice.workspaceId ? { workspaceId: choice.workspaceId } : {}),
        ...(choice.path ? { path: choice.path } : {}),
        ...(choice.title ? { title: choice.title } : {}),
      }),
    ).then((reply) => {
      const normalized = normalizeReply(reply)
      if (normalized.ok === false) return { ok: false, error: replyError(normalized) || t('createFailed') }
      if (!normalized.sessionId) return { ok: false, error: t('createFailed') }
      return { ok: true, sessionId: normalized.sessionId }
    })
  }

  function handleSend(payload) {
    if (!ui) return
    const anchorState = state.anchorState
    if (!anchorState || state.submitting) return
    const text = payload && typeof payload.text === 'string' ? payload.text : ''
    const intent = payload && typeof payload.intent === 'string' ? payload.intent : ''
    const pick = state.pick
    const draft = buildDraft(anchorState.anchor, text, intent)
    const cropRect = cropRectFor(anchorState)
    const viewport = viewportSize()
    state.submitting = true
    ui.setComposerError('')
    ui.setComposerBusy(true)

    // A "new session" target needs its session to exist before the annotation
    // names it; the two steps are deliberately not queued as one.
    const request = ensureNewSession().then((created) => {
      if (created.ok !== true) return { ok: false, error: created.error || t('createFailed') }
      if (created.sessionId) {
        draft.routing = { ...draft.routing, sessionId: created.sessionId }
        state.targetId = created.sessionId
      }
      return pick
        ? sendPickAnswer(pick, draft, cropRect, viewport)
        : send(MSG.background.submit, { record: draft, cropRect, viewport }).then(normalizeReply)
    })

    request.then((reply) => {
      state.submitting = false
      if (!ui) return
      const normalized = normalizeReply(reply)
      if (normalized.ok === false) {
        ui.setComposerBusy(false)
        const reason = replyError(normalized)
        ui.setComposerError(reason || t('sendFailed'))
        return
      }
      state.newSessionChoice = null
      ui.setComposerBusy(false)
      ui.closeComposer()
      clearAnchor()
      // The optimistic badge needs an id; an older background may omit the
      // record, in which case a query fills the gap.
      if (normalized.record && typeof normalized.record.id === 'string') upsertRecord(normalized.record)
      else void queryRecords()
      finishPickSuccess(pick)
      // An annotation without a comment is the mark alone; say which one was
      // sent instead of implying words the user never wrote.
      ui.toast(draft.comment === '' ? t('savedMark') : t('saved'), 'ok')
      // "Exit after sending" is opt-in: most people mark several things in a
      // row, and leaving the mode after the first one would break that flow.
      // It runs only here, after the host acknowledged the annotation.
      if (state.exitAfterSend) leaveMode('sent')
    })
  }

  // ── pick lifecycle ─────────────────────────────────────────────────────────

  function normalizePickMode(value) {
    return value === 'selection' || value === 'element' || value === 'region' ? value : 'auto'
  }

  function handlePickRequest(message) {
    const pickId = String(message.pickId || '')
    if (!pickId) return
    state.pick = {
      pickId,
      mode: normalizePickMode(message.mode),
      prompt: String(message.prompt || ''),
      timeoutMs: Number(message.timeoutMs) || 0,
    }
    if (ui) ui.setPickBanner({ prompt: state.pick.prompt, mode: state.pick.mode })
    // Never discard an open composer: the draft the user is writing wins and
    // becomes the pick answer on send.
    if (!ui.isComposerOpen()) enterMode('pick')
    else syncHud()
  }

  function handlePickCancel(message) {
    if (!state.pick) return
    if (message.pickId && String(message.pickId) !== state.pick.pickId) return
    if (state.submitting) return
    const answeredElsewhere = message.reason === 'answered'
    state.pick = null
    clearAnchor()
    if (ui) {
      ui.setPickBanner(null)
      if (ui.isComposerOpen()) ui.closeComposer()
      if (!answeredElsewhere) ui.toast(t('pickCancelled'))
    }
    if (state.activeSource === 'pick') leaveMode(answeredElsewhere ? 'sync' : 'pick-cancelled')
    else syncHud()
  }

  // ── gestures ───────────────────────────────────────────────────────────────

  function marqueeRect(x, y) {
    // The press was captured in one viewport, the drag continues in whatever
    // viewport a mid-drag scroll (wheel, autoscroll) has moved to. Shift the
    // recorded start by the scroll delta so the rectangle keeps tracking the
    // content the user started on; the anchor that lands is clamped, so a
    // runaway delta cannot persist a bad rect.
    // Scrolling moves the content, so the recorded start drifts with it: with
    // the page scrolled further down by `delta`, the pressed point now sits
    // `delta` higher in the viewport.
    const deltaX = state.pointer.startScroll.x - (Number(global.scrollX) || 0)
    const deltaY = state.pointer.startScroll.y - (Number(global.scrollY) || 0)
    const startX = state.pointer.startX + deltaX
    const startY = state.pointer.startY + deltaY
    return ns.geom.normalizeRect({
      x: startX,
      y: startY,
      w: x - startX,
      h: y - startY,
    })
  }

  /**
   * Drop a press no live button is backing. A pointerup that never arrives — the
   * button was released outside the window, or the page swallowed the event —
   * otherwise leaves `down` set, and the next plain move paints a marquee
   * anchored at that stale press instead of at the pointer.
   */
  function resetPointer() {
    state.pointer.down = false
    state.pointer.dragging = false
    state.selectionGesture = false
  }

  /**
   * Move the document's selection to the press point before the browser acts on
   * the gesture. Shift-drag *extends* the selection the page already has, so
   * without this a new drag starts wherever the previous mark ended — the bottom
   * of the page as often as not — instead of under the pointer.
   */
  function collapseSelectionTo(x, y) {
    const selection = global.getSelection ? global.getSelection() : null
    if (!selection) return
    try {
      const point = ns.anchor.caretPosition(x, y)
      if (point) selection.collapse(point.node, point.offset)
      else selection.removeAllRanges()
    } catch {
      // A detached or chrome-owned selection: the browser's own anchor will do.
    }
  }

  function scheduleHover(x, y) {
    state.hoverPoint = { x, y }
    if (state.hoverFrame) return
    state.hoverFrame = global.requestAnimationFrame(() => {
      state.hoverFrame = 0
      const point = state.hoverPoint
      if (!point || !state.active || state.hidden) return
      updateHover(point.x, point.y)
    })
  }

  /**
   * The pointer is offering a text selection right now: Shift armed it before
   * the press, or the drag that is running started as one. An open composer
   * owns the scene already, so hovering beside it offers nothing.
   */
  function textSelectionArmed() {
    if (state.selectionGesture) return true
    return state.shiftArmed && !ui.isComposerOpen()
  }

  /**
   * Paint what the pointer means — the drop for a text selection, the element
   * outline otherwise — and never both. A region drag owns the marquee, so it
   * is left alone.
   */
  function syncPointerGuide() {
    if (!ui || state.pointer.dragging) return
    if (!state.active || state.hidden) {
      ui.setShiftDrop(null)
      return
    }
    if (textSelectionArmed()) {
      ui.setHover(null)
      ui.setCursor(null)
      ui.setShiftDrop(state.hoverPoint ? { x: state.hoverPoint.x, y: state.hoverPoint.y } : null)
      return
    }
    ui.setShiftDrop(null)
    if (state.hoverPoint) scheduleHover(state.hoverPoint.x, state.hoverPoint.y)
  }

  function setShiftArmed(armed) {
    const value = armed === true
    if (state.shiftArmed === value) return
    state.shiftArmed = value
    syncPointerGuide()
  }

  /**
   * Drop the Tab-expansion chain. Called wherever the hover outline stops
   * being painted from it, so a stale level can never outlive its subject.
   */
  function resetHoverChain() {
    state.hoverBase = null
    state.hoverLevel = 0
  }

  /**
   * The element the pointer means, with any Tab expansion applied. The chain
   * is anchored to the deepest element under the pointer: moving to a
   * different one keeps the expanded outline while the pointer stays inside
   * it (the level rebases onto the new chain, so the outline itself never
   * flickers to a sibling), and collapses back to level 0 the moment the
   * pointer leaves the subject.
   * @param {Element|null} base deepest meaningful element under the pointer
   * @returns {Element|null}
   */
  function subjectFor(base) {
    if (!base) {
      resetHoverChain()
      return null
    }
    if (state.hoverBase === base) return ns.anchor.ancestorAt(base, state.hoverLevel)
    if (state.hoverBase && state.hoverLevel > 0) {
      const subject = ns.anchor.ancestorAt(state.hoverBase, state.hoverLevel)
      const steps = ns.anchor.stepsTo(base, subject)
      if (steps >= 0) {
        state.hoverBase = base
        state.hoverLevel = steps
        return subject
      }
    }
    state.hoverBase = base
    state.hoverLevel = 0
    return base
  }

  /**
   * The chip text for the current outline. The level marker is a glyph, so it
   * needs no translation and stays short next to the tag chip.
   */
  function hoverLabelOf(subject, rect) {
    const label = ns.anchor.chipLabel(subject, rect)
    return state.hoverLevel > 0 ? `${label} · ↑${state.hoverLevel}` : label
  }

  function updateHover(x, y) {
    if (!ui) return
    // While the composer is open its amber outline already answers "what am I
    // writing about?". A second box under the pointer competes with it, and the
    // user has to work out which of the two the annotation refers to.
    if (ui.isComposerOpen()) {
      resetHoverChain()
      ui.setHover(null)
      ui.setCursor(null)
      return
    }
    if (activeMode() === 'selection') {
      resetHoverChain()
      ui.setHover(null)
      ui.setCursor({ x, y })
      return
    }
    if (isWebviewPoint(x, y)) {
      resetHoverChain()
      ui.setHover(null)
      ui.setCursor(null)
      return
    }
    ui.setCursor({ x, y })
    const subject = subjectFor(ns.anchor.meaningfulAt(x, y))
    if (!subject) {
      ui.setHover(null)
      return
    }
    const rect = ns.geom.rectOf(subject.getBoundingClientRect())
    ui.setHover({ rect, label: hoverLabelOf(subject, rect) })
  }

  /**
   * Tab widens the outlined element one ancestor; Shift+Tab narrows it back
   * down. Both only mean this while a hover subject exists and nothing else
   * owns the keyboard: an open composer needs Tab for its own focus cycle, a
   * selection-mode pick has no element subject, and a press in flight owns
   * the gesture. The key is swallowed whenever a subject exists — even where
   * the level cannot move (top of the chain, or already back at the deepest
   * element) — because letting Tab fall through would hand the browser's
   * focus ring to the page mid-pick, and the next Esc or Tab would land
   * somewhere the gesture layer cannot see.
   */
  function handleHierarchyKey(event) {
    if (!state.active || state.hidden) return
    if (ns.text.isOurs(event.target)) return
    if (!ui || ui.isComposerOpen()) return
    if (state.pointer.down || state.pointer.dragging || state.selectionGesture) return
    if (activeMode() === 'selection') return
    if (!state.hoverBase) return
    // Tab means element picking, so a Shift that armed text selection stands
    // down: otherwise the selection drop and the outline would both claim the
    // pointer.
    if (state.shiftArmed) setShiftArmed(false)
    const target = event.shiftKey ? state.hoverLevel - 1 : state.hoverLevel + 1
    // `stepsTo` turns the clamped result back into the level that produced it,
    // so Tabbing past the outermost wrapper just stays there.
    state.hoverLevel = Math.max(0, ns.anchor.stepsTo(state.hoverBase, ns.anchor.ancestorAt(state.hoverBase, target)))
    const point = state.hoverPoint
    if (point) updateHover(point.x, point.y)
    event.preventDefault()
    event.stopPropagation()
  }

  function onPointerDown(event) {
    if (!state.active || event.button !== 0) return
    if (ns.text.isOurs(event.target) || isWebviewTarget(event.target)) return
    const mode = activeMode()
    state.hoverPoint = { x: event.clientX, y: event.clientY }
    state.pointer.startX = event.clientX
    state.pointer.startY = event.clientY
    // Remember the viewport the press happened in so marqueeRect can shift the
    // start with any mid-drag scroll.
    state.pointer.startScroll = {
      x: Number(global.scrollX) || 0,
      y: Number(global.scrollY) || 0,
    }
    state.pointer.down = true
    state.pointer.dragging = false
    if (event.shiftKey === true || mode === 'selection') {
      // Native text selection owns this drag end to end: no preventDefault, no
      // marquee, no hover. Painting our own rectangle over the browser's
      // selection put two boxes on one gesture, and the guides of the previous
      // hover have no business staying up either. The drop is what says the
      // drag is selecting words.
      state.selectionGesture = true
      state.shiftArmed = state.shiftArmed || event.shiftKey === true
      ui.setHover(null)
      ui.setMarquee(null)
      ui.setCursor(null)
      ui.setShiftDrop({ x: event.clientX, y: event.clientY })
      collapseSelectionTo(event.clientX, event.clientY)
      return
    }
    // Not a text press: whatever armed the drop is stale (a keyup we never
    // saw), and this gesture is an element click or a region drag.
    state.selectionGesture = false
    if (state.shiftArmed) {
      state.shiftArmed = false
      ui.setShiftDrop(null)
    }
    // Suppress text selection, link/image dragging and control activation while
    // the gesture layer is armed.
    event.preventDefault()
    event.stopPropagation()
  }

  function onPointerMove(event) {
    if (!state.active) return
    state.hoverPoint = { x: event.clientX, y: event.clientY }
    // No button held means any press we are still tracking is over; without
    // this check a lost pointerup turns every later move into a drag.
    if (state.pointer.down && event.buttons === 0) {
      resetPointer()
      if (ui) ui.setMarquee(null)
    }
    // Pointer events carry the modifier on every move and arrive even when the
    // keydown went elsewhere (an iframe, a focus change), so they keep the
    // guide honest; only the press itself pins the gesture, and an open
    // composer is typing, not selecting.
    if (!state.pointer.down) setShiftArmed(!ui.isComposerOpen() && event.shiftKey === true)
    if (state.selectionGesture) {
      ui.setShiftDrop({ x: event.clientX, y: event.clientY })
      return
    }
    if (state.pointer.down) {
      const distance = Math.hypot(event.clientX - state.pointer.startX, event.clientY - state.pointer.startY)
      const threshold = Number(P.MAX_CLICK_MOVEMENT_PX) || 6
      const wantsRegion = activeMode() === 'auto' || activeMode() === 'region'
      if (!state.pointer.dragging && wantsRegion && distance >= threshold) {
        state.pointer.dragging = true
        ui.setHover(null)
      }
      if (state.pointer.dragging) {
        event.preventDefault()
        event.stopPropagation()
        const rect = marqueeRect(event.clientX, event.clientY)
        if (rect) ui.setMarquee(rect)
        ui.setCursor({ x: event.clientX, y: event.clientY })
        return
      }
    }
    if (textSelectionArmed()) {
      // Shift is down: no element is the subject, so the drop follows the
      // pointer instead of an outline chasing whatever it passes over.
      ui.setShiftDrop({ x: event.clientX, y: event.clientY })
      return
    }
    ui.setShiftDrop(null)
    scheduleHover(event.clientX, event.clientY)
  }

  function onPointerUp(event) {
    if (!state.active) return
    const wasDown = state.pointer.down
    const dragging = state.pointer.dragging
    state.pointer.down = false
    state.pointer.dragging = false

    if (state.selectionGesture) {
      state.selectionGesture = false
      if (ui) ui.setMarquee(null)
      // The press is over; if Shift is still held the drop stays at the
      // release point, otherwise the pointer goes back to outlining elements.
      syncPointerGuide()
      // The browser commits the native selection after mouseup, so read it on
      // the next turn of the event loop.
      global.setTimeout(() => {
        if (!state.active) return
        const selection = global.getSelection ? global.getSelection() : null
        if (!selection || selection.isCollapsed) return
        const captured = ns.anchor.selection(selection)
        if (captured) openComposerFor(captured)
      }, 0)
      return
    }
    if (!wasDown) return
    if (ns.text.isOurs(event.target) || isWebviewTarget(event.target)) return
    event.preventDefault()
    event.stopPropagation()
    if (ui) ui.setMarquee(null)

    const mode = activeMode()
    if (dragging && (mode === 'auto' || mode === 'region')) {
      const rect = marqueeRect(event.clientX, event.clientY)
      if (rect && rect.w >= 4 && rect.h >= 4) {
        const captured = ns.anchor.region(rect)
        if (captured) {
          openComposerFor(captured)
          return
        }
      }
      if (mode === 'region') return
    }
    if (mode === 'auto' || mode === 'element') {
      // The click captures what the outline shows: a Tab-widened level locks
      // the expanded element, not the deepest one under the crosshair.
      const subject = subjectFor(ns.anchor.meaningfulAt(event.clientX, event.clientY))
      if (!subject) return
      const captured = ns.anchor.element(subject)
      if (captured) openComposerFor(captured)
    }
  }

  function onPointerCancel() {
    if (!state.active) return
    resetPointer()
    if (!ui) return
    ui.setMarquee(null)
    ui.setHover(null)
    ui.setCursor(null)
    if (state.shiftArmed) syncPointerGuide()
    else ui.setShiftDrop(null)
  }

  function onClickCapture(event) {
    if (!state.active) return
    if (ns.text.isOurs(event.target) || isWebviewTarget(event.target)) return
    event.preventDefault()
    event.stopPropagation()
  }

  function onMouseDownCapture(event) {
    if (!state.active || state.selectionGesture) return
    if (ns.text.isOurs(event.target) || isWebviewTarget(event.target)) return
    event.preventDefault()
    event.stopPropagation()
  }

  function onDragStart(event) {
    if (!state.active) return
    if (ns.text.isOurs(event.target) || isWebviewTarget(event.target)) return
    event.preventDefault()
  }

  function onPointerLeave() {
    if (!state.active || state.pointer.down || !ui) return
    resetHoverChain()
    ui.setHover(null)
    ui.setCursor(null)
    ui.setShiftDrop(null)
  }

  const NON_TEXT_INPUT_TYPES = new Set([
    'button',
    'checkbox',
    'color',
    'file',
    'hidden',
    'image',
    'radio',
    'range',
    'reset',
    'submit',
  ])

  const isWebviewTarget = (target) =>
    Boolean(
      target &&
        typeof target === 'object' &&
        target.nodeType === 1 &&
        String(target.tagName || '').toUpperCase() === 'WEBVIEW',
    )

  function isWebviewPoint(x, y) {
    if (!document || typeof document.elementsFromPoint !== 'function') return false
    try {
      for (const node of document.elementsFromPoint(x, y) || []) {
        if (node && node.nodeType === 1 && !ns.text.isOurs(node)) return isWebviewTarget(node)
      }
    } catch {}
    return false
  }

  function isEditableTarget(target) {
    let node = target && typeof target === 'object' ? (target.nodeType === 1 ? target : target.parentElement) : null
    for (let guard = 0; node && guard < 16; guard += 1, node = node.parentElement) {
      if (node.isContentEditable === true) return true
      const tag = String(node.tagName || '').toUpperCase()
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true
      if (tag === 'INPUT') return !NON_TEXT_INPUT_TYPES.has(String(node.type || 'text').toLowerCase())
    }
    return false
  }

  function isRightClickOnSelection(event) {
    const selection = global.getSelection ? global.getSelection() : null
    if (!selection || selection.isCollapsed || String(selection.toString() || '').trim() === '') return false
    try {
      if (event?.target && typeof selection.containsNode === 'function' && selection.containsNode(event.target, true)) {
        return true
      }
      const x = Number(event?.clientX)
      const y = Number(event?.clientY)
      if (!Number.isFinite(x) || !Number.isFinite(y)) return false
      for (let i = 0; i < selection.rangeCount; i += 1) {
        const r = selection.getRangeAt(i).getBoundingClientRect()
        if (
          r &&
          r.width > 0 &&
          r.height > 0 &&
          x >= r.left - 4 &&
          x <= r.right + 4 &&
          y >= r.top - 4 &&
          y <= r.bottom + 4
        ) {
          return true
        }
      }
    } catch {}
    return false
  }

  function openEmbeddedContextMenu(event) {
    if (!ui || typeof ui.openContextMenu !== 'function') return
    event.preventDefault()
    event.stopPropagation()
    const x = Number(event.clientX) || 0
    const y = Number(event.clientY) || 0
    const hit = captureElementAt(x, y)
    const items = [{ id: 'enter-mode', label: t('ctxEnterMode'), onSelect: () => enterMode('user') }]
    if (hit) {
      items.push({
        id: 'send-element',
        label: fill(t('ctxSendElement'), { description: hit.description }),
        title: hit.description,
        onSelect: () => void quickSendElementAt(x, y, hit.captured),
      })
    }
    ui.openContextMenu({ x, y, items })
  }

  /**
   * Capture-phase right click:
   * - While active (and composer closed): exits annotation mode.
   * - While idle in DSH Desktop (`<webview>` or host): `Alt+Right-Click` forces
   *   our annotation menu even over editable inputs or custom app context menus.
   */
  function onContextMenu(event) {
    if (!ui) return
    if (ns.text.isOurs(event.target) || isWebviewTarget(event.target)) return
    if (state.active) {
      if (!state.exitOnRightClick) return
      if (ui.isComposerOpen()) return
      event.preventDefault()
      event.stopPropagation()
      leaveMode('contextmenu')
      return
    }
    if (!hasDesktopBridge()) return
    if (event.altKey === true && !event.ctrlKey && !event.metaKey) {
      openEmbeddedContextMenu(event)
    }
  }

  /**
   * Bubble-phase right click for DSH Desktop (`<webview>` and host self-marker):
   * yields whenever the page or DSH app already claimed `contextmenu`
   * (`defaultPrevented`), or when the user right-clicked an editable control or
   * selected text so native Copy/Paste and app menus are never hijacked.
   */
  function onContextMenuBubble(event) {
    if (!ui || state.active || !hasDesktopBridge()) return
    if (event.defaultPrevented) return
    if (ns.text.isOurs(event.target) || isWebviewTarget(event.target)) return
    if (isEditableTarget(event.target) || isRightClickOnSelection(event)) return
    openEmbeddedContextMenu(event)
  }

  /** Shift means "select text", so it gets a pointer guide of its own. */
  function isShiftKey(event) {
    return event.key === 'Shift' || event.code === 'ShiftLeft' || event.code === 'ShiftRight'
  }

  function onKeyUp(event) {
    // The key's own release belongs to the same UI as its press: a page
    // listening for `keyup` on Space would fire while the user is still typing.
    if (event && claimTypingKey(event)) return
    if (!state.active || !event) return
    // Disarming never needs to know where the key was released: the composer's
    // own textarea is inside our shadow root, and a Shift typed there must not
    // leave the drop on screen once it is up.
    if (!isShiftKey(event)) return
    setShiftArmed(false)
  }

  function onKeyDown(event) {
    if (!event || claimTypingKey(event) || event.repeat) return
    if (isShortcutEvent(event)) {
      event.preventDefault()
      event.stopPropagation()
      toggleMode()
      return
    }
    if (isShiftKey(event)) {
      // A capital letter in the composer is not a text-selection gesture, and
      // neither is Shift in our own chrome.
      if (!state.active || ns.text.isOurs(event.target)) return
      if (ui && ui.isComposerOpen()) return
      setShiftArmed(true)
      return
    }
    if (event.key === 'Tab') {
      handleHierarchyKey(event)
      return
    }
    if (event.key !== 'Escape') return
    if (ui && typeof ui.closeContextMenu === 'function' && ui.closeContextMenu()) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (!ui || !state.active) return
    // An open composer handles its own Esc: window capture runs first, so it
    // must not steal the key from the textarea.
    if (ui.isComposerOpen()) return
    // A pinned annotation card closes first; a second Esc leaves annotation mode.
    if (ui.closeBadgeCard()) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    event.preventDefault()
    event.stopPropagation()
    if (state.pick) handleCancel()
    else leaveMode('escape')
  }

  // ── re-anchoring loop ──────────────────────────────────────────────────────

  /**
   * The mutation-driven pass. Two checks ride along because this is the one
   * pass that already runs whenever the page changed:
   *
   * - `location.href` is compared against the loaded route. The MAIN-world
   *   hook announces `pushState`/`replaceState`, but not every navigation is
   *   announced — no hook in DSH Desktop's `<webview>`, a tab that predates
   *   the install, a router that replaced the method — and the tick runs
   *   precisely after the view swap that makes the old marks wrong.
   * - The observer is pointed back at `document.body`, which the page may
   *   have swapped wholesale; see `observeNow`.
   */
  function onRehydrateTick() {
    observeNow()
    onPossibleRouteChange()
    if (!state.hidden) refreshRecords({ mode: 'stale' })
  }

  function isOwnNode(node) {
    return ns.text.isOurs(node)
  }

  /**
   * Keys the annotation layer keeps for itself while the user is typing in its
   * own UI: Esc closes the composer, Enter sends, Tab walks the card's focus
   * cycle. Everything else a page binds — arrows, Space, Home/End, plain
   * letters — is ordinary text editing and the page must not get a say in it.
   */
  const TYPING_KEYS = new Set(['Escape', 'Enter', 'Tab'])

  function claimTypingKey(event) {
    if (!state.uiMounted) return false
    if (!isOwnNode(event.target)) return false
    if (TYPING_KEYS.has(event.key)) return false
    // Block page shortcuts, including later capture listeners on window, but
    // leave the browser's default action intact: it performs the actual edit.
    event.stopImmediatePropagation()
    return true
  }

  function onMutations(mutations) {
    for (const mutation of mutations) {
      if (isOwnNode(mutation.target)) continue
      if (mutation.type === 'attributes') continue
      if (state.scheduler) state.scheduler.request()
      return
    }
  }

  /**
   * Watch the body's subtree, and `<html>`'s own children for a page that
   * replaces the whole body (Turbolinks and friends): the old node then
   * detaches with the observer still on it, nothing inside the new one is
   * reported, and the pass that would re-point it never runs. Observing the
   * swap itself is what keeps that from being a dead end — the record is an
   * ordinary mutation, so the tick follows and lands here again. Disconnecting
   * first drops the detached registration; re-observing a live target is a
   * no-op for the engine.
   */
  function observeNow() {
    if (!state.observer || !document.body) return
    try {
      state.observer.disconnect()
      state.observer.observe(document.body, { childList: true, subtree: true, characterData: true })
      if (document.documentElement) state.observer.observe(document.documentElement, { childList: true })
    } catch {
      // The body was replaced by the page; the next mutation pass fails too but
      // must not throw into the page.
    }
  }

  function startObserver() {
    if (!global.MutationObserver || !document.body) return
    try {
      state.observer = new global.MutationObserver(onMutations)
      observeNow()
    } catch {
      state.observer = null
    }
  }

  function onViewportChange() {
    if (!state.active || !ui) return
    if (state.scrollFrame) return
    state.scrollFrame = global.requestAnimationFrame(() => {
      state.scrollFrame = 0
      if (state.active && state.hoverPoint) updateHover(state.hoverPoint.x, state.hoverPoint.y)
    })
  }

  // ── prefs (browser.storage.local under `anno.prefs`) ───────────────────────

  function storageAvailable() {
    return !!(api && api.storage && api.storage.local)
  }

  function persistPrefs() {
    state.prefs = Object.assign({}, state.prefs, { hidden: state.hidden })
    if (!storageAvailable()) return
    try {
      const result = api.storage.local.set({ [MSG.prefs]: state.prefs })
      if (result && typeof result.catch === 'function') result.catch(() => undefined)
    } catch {
      // Private windows may refuse storage; the in-memory flag still works.
    }
  }

  function applyHidden(hidden, persist) {
    const value = hidden === true
    if (value === state.hidden) return
    state.hidden = value
    if (ui) ui.setHidden(value)
    if (value) {
      withObserverPaused(() => ns.hydrate.clearMarks())
      state.placements.clear()
      state.markedSignature = ''
      // A composer left open behind a hidden layer would keep floating over the
      // page with no outline to anchor it; the draft is abandoned with the mode.
      clearAnchor()
      if (ui && ui.isComposerOpen()) ui.closeComposer()
      if (ui) {
        ui.setBadges([])
        ui.setMarkBands([])
      }
    } else {
      refreshRecords({ mode: 'all' })
    }
    if (persist) {
      persistPrefs()
      if (hasDesktopBridge()) {
        void send(EMBEDDED_MSG.hiddenChanged, { hidden: value })
      }
    }
  }

  function loadPrefs() {
    if (!storageAvailable()) return Promise.resolve()
    return Promise.resolve()
      .then(() => api.storage.local.get(MSG.prefs))
      .then((stored) => {
        const prefs = stored && stored[MSG.prefs]
        if (!prefs || typeof prefs !== 'object') return
        state.prefs = prefs
        applyPrefs(prefs)
        if (prefs.hidden === true) {
          // The single path that hides the layer also drops the page's marks:
          // setting `state.hidden` here would short-circuit applyHidden and leave
          // highlights painted on a page that now has no HUD to clear them.
          applyHidden(true, false)
        }
      })
      .catch(() => undefined)
  }

  function onStorageChanged(changes, area) {
    if (area !== 'local' || !changes || !changes[MSG.prefs]) return
    const next = changes[MSG.prefs].newValue
    if (!next || typeof next !== 'object') return
    state.prefs = next
    applyPrefs(next)
    applyHidden(next.hidden === true, false)
  }

  /**
   * Mirror the popup-owned prefs into the gesture layer: the exit choices apply
   * immediately, and the HUD tooltip must not advertise a gesture that is off.
   * @param {any} prefs
   */
  function applyPrefs(prefs) {
    state.exitAfterSend = prefs?.exitAfterSend === true
    state.exitOnRightClick = prefs?.exitOnRightClick !== false
    cacheShortcutSpec(prefs)
    if (ui && typeof ui.setExitGestures === 'function') {
      ui.setExitGestures({ rightClickExit: state.exitOnRightClick })
    }
  }

  // ── background → content ───────────────────────────────────────────────────

  /**
   * How long the layer stays suppressed without a matching restore. The
   * background answers every hide with a restore, but a killed event page
   * mid-capture would otherwise leave the user staring at a page with no HUD
   * and no composer; the watchdog puts the layer back on its own.
   */
  const CAPTURE_WATCHDOG_MS = 3000

  /** Captures in flight that asked the layer to step out of the frame. */
  let captureDepth = 0
  /** The watchdog above, while a suppression is outstanding. */
  let captureWatchdog = 0

  /**
   * Hide the annotation layer while a screenshot reads the frame, and answer
   * only after the browser has presented two frames of the now-clean page —
   * `captureVisibleTab` photographs the compositor's surface, so acking before
   * a paint would ship the pre-hide frame, layer and all.
   * @returns {Promise<{ ok: boolean }>} the ack the capture waits for
   */
  function suppressOwnLayer() {
    captureDepth += 1
    if (captureDepth === 1) {
      ui.setCaptureSuppressed(true)
      ns.hydrate.setMarksSuppressed(true)
      if (captureWatchdog) global.clearTimeout(captureWatchdog)
      captureWatchdog = global.setTimeout(() => {
        captureWatchdog = 0
        // A restore that arrived first already reset the depth; its clearTimeout
        // cannot reach a timer queued before it, so the fired watchdog no-ops.
        if (captureDepth === 0) return
        captureDepth = 0
        ui.setCaptureSuppressed(false)
        ns.hydrate.setMarksSuppressed(false)
      }, CAPTURE_WATCHDOG_MS)
    }
    return new Promise((resolve) => {
      global.requestAnimationFrame(() => {
        global.requestAnimationFrame(() => resolve({ ok: true }))
      })
    })
  }

  /** Counterpart of `suppressOwnLayer`; unmatched restores are ignored. */
  function restoreOwnLayer() {
    if (captureDepth === 0) return
    captureDepth -= 1
    if (captureDepth > 0) return
    if (captureWatchdog) {
      global.clearTimeout(captureWatchdog)
      captureWatchdog = 0
    }
    ui.setCaptureSuppressed(false)
    ns.hydrate.setMarksSuppressed(false)
  }

  function handleRecordsMessage(message) {
    const list = Array.isArray(message.records) ? message.records : []
    replaceRecords(list)
  }

  function handleEventMessage(message) {
    const kind = String(message.event || '')
    const record = message.record
    if (!record || typeof record.id !== 'string') return
    if (kind === 'deleted') {
      removeRecord(record.id)
      return
    }
    // Ignore broadcasts belonging to other documents (e.g. host vs embedded <webview>).
    const href = currentHref()
    if (record.url && href !== '' && !P.sameDocument(record, href)) return
    upsertRecord(record)
    if (
      kind === 'updated' &&
      record.resolution &&
      typeof record.resolution.note === 'string' &&
      record.resolution.note !== ''
    ) {
      if (ui) ui.toast(`${t('agentNote')}: ${P.truncate(record.resolution.note, 160)}`)
    }
  }

  function connectionToHud(value) {
    if (value === 'connected' || value === 'open') return 'ok'
    if (value === 'connecting' || value === 'idle') return 'warn'
    if (value === 'offline' || value === 'no-token' || value === 'error') return 'off'
    return ''
  }

  function handleStatusMessage(message) {
    state.connection = String(message.connection || '')
    state.connected = connectionToHud(state.connection)
    if (message.outbox && typeof message.outbox.count === 'number') state.outbox = message.outbox.count
    if (ui && ui.setNewSessionAvailable) {
      ui.setNewSessionAvailable(state.connection === 'connected' || state.connection === 'open')
    }
    syncHud()
  }

  function handleActivate(message) {
    const recordId = message.recordId ? String(message.recordId) : ''
    if (recordId !== '') {
      focusRecord(recordId)
      return
    }
    // The keyboard command toggles; the popup's button enters. A button that
    // reads "Annotate this page" must never leave the mode it names.
    if (message.mode === 'enter') {
      const source = message.source === 'sync' ? 'sync' : 'user'
      if (!state.active) enterMode(source, { skipSelection: source === 'sync' })
      return
    }
    toggleMode()
  }

  function focusRecord(recordId) {
    const placement = state.placements.get(recordId)
    if (!placement) {
      void queryRecords().then(() => {
        const retry = state.placements.get(recordId)
        if (retry) scrollToPlacement(retry)
      })
      return
    }
    scrollToPlacement(placement)
  }

  function scrollToPlacement(placement) {
    const height = Number(global.innerHeight) || 0
    const top = Math.max(0, placement.pageRect.y - height / 3)
    try {
      global.scrollTo({ top, behavior: 'smooth' })
    } catch {
      try {
        global.scrollTo(0, top)
      } catch {
        // A page that overrides scrollTo: nothing to do.
      }
    }
  }

  /**
   * Firefox delivers the message and an optional `{ ok: true }` reply; unknown
   * types return undefined so nothing else claims them. The returned promise is
   * the reply on Gecko; on Chromium the platform shim forwards it through
   * `sendResponse`, because a promise-returning listener is ignored below 148.
   */
  function onRuntimeMessage(message) {
    if (!message || typeof message !== 'object') return undefined
    // Tolerate `{ type, payload: {...} }` from older builds; flat fields win.
    const flat =
      message.payload && typeof message.payload === 'object' ? Object.assign({}, message.payload, message) : message
    const type = flat.type
    if (type === MSG.content.records) {
      handleRecordsMessage(flat)
      return Promise.resolve({ ok: true })
    }
    if (type === MSG.content.event) {
      handleEventMessage(flat)
      return Promise.resolve({ ok: true })
    }
    if (type === MSG.content.status) {
      handleStatusMessage(flat)
      return Promise.resolve({ ok: true })
    }
    if (type === MSG.content.pickRequest) {
      handlePickRequest(flat)
      return Promise.resolve({ ok: true })
    }
    if (type === MSG.content.pickCancel) {
      handlePickCancel(flat)
      return Promise.resolve({ ok: true })
    }
    if (type === MSG.content.activate) {
      handleActivate(flat)
      return Promise.resolve({ ok: true })
    }
    if (type === MSG.content.captureHide) return suppressOwnLayer()
    if (type === MSG.content.captureRestore) {
      restoreOwnLayer()
      return Promise.resolve({ ok: true })
    }
    if (type === EMBEDDED_MSG.deactivate) {
      leaveMode(flat.source === 'sync' ? 'sync' : 'host')
      return Promise.resolve({ ok: true })
    }
    if (type === EMBEDDED_MSG.theme) {
      if (flat.tokens && typeof flat.tokens === 'object') {
        state.themeTokens = flat.tokens
        if (ui && typeof ui.setTheme === 'function') ui.setTheme(flat.tokens)
      }
      return Promise.resolve({ ok: true })
    }
    if (type === EMBEDDED_MSG.surface) {
      if (typeof flat.suppressHud === 'boolean') {
        const changed = state.suppressHud !== flat.suppressHud
        state.suppressHud = flat.suppressHud
        syncHud()
        if (changed && state.suppressHud) {
          emitSurfaceCounts(true)
        }
      }
      if (flat.extraCounts && typeof flat.extraCounts === 'object') {
        state.extraCounts = {
          total: Math.max(0, Number(flat.extraCounts.total) || 0),
          resolved: Math.max(0, Number(flat.extraCounts.resolved) || 0),
        }
        syncHud()
      }
      if (flat.indexMap && typeof flat.indexMap === 'object') {
        state.indexMap = flat.indexMap
        if (ui && !state.hidden) ui.setBadges(badgeItems())
      }
      return Promise.resolve({ ok: true })
    }
    if (type === EMBEDDED_MSG.composerClose) {
      if (ui) {
        if (ui.isComposerOpen()) ui.closeComposer()
        if (typeof ui.closeContextMenu === 'function') ui.closeContextMenu()
        ui.clearLocked()
        ui.setHover(null)
        ui.setCursor(null)
      }
      resetHoverChain()
      clearAnchor()
      return Promise.resolve({ ok: true })
    }
    if (type === EMBEDDED_MSG.hidden) {
      applyHidden(flat.hidden === true, false)
      return Promise.resolve({ ok: true })
    }
    if (type === EMBEDDED_MSG.refresh) {
      void queryRecords()
      return Promise.resolve({ ok: true })
    }
    return undefined
  }

  // ── boot ───────────────────────────────────────────────────────────────────

  function start() {
    const reason = restrictedReason()
    if (reason) {
      state.restricted = reason
      return
    }
    ui = ns.ui.create({
      onSend: handleSend,
      onCancel: handleCancel,
      onToggleHidden: () => applyHidden(!state.hidden, true),
      onExit: () => leaveMode('hud'),
      onDelete: handleDelete,
      onClear: handleClear,
      onTargetRequest: () => void loadTargets(),
      onTarget: (id) => {
        state.targetId = String(id)
      },
      onTargetNew: (choice) => {
        state.newSessionChoice = choice
        if (choice) state.targetId = ''
      },
      onBrowseDirs: (path) => Promise.resolve(send(MSG.background.browseDirs, { path })),
      onBadgeLines: badgeLines,
    })
    ui.mount()
    if (state.themeTokens && typeof ui.setTheme === 'function') {
      ui.setTheme(state.themeTokens)
    }
    // The shadow root exists only now: before this every event target is a
    // page node, and `claimTypingKey` would have nothing to claim.
    state.uiMounted = true
    ui.setHidden(state.hidden)
    global.addEventListener('message', onPageMessage, false)
    global.addEventListener('keydown', onKeyDown, true)
    global.addEventListener('keyup', onKeyUp, true)
    global.addEventListener('pointerdown', onPointerDown, true)
    global.addEventListener('pointermove', onPointerMove, true)
    global.addEventListener('pointerup', onPointerUp, true)
    global.addEventListener('pointercancel', onPointerCancel, true)
    global.addEventListener('mousedown', onMouseDownCapture, true)
    global.addEventListener('click', onClickCapture, true)
    global.addEventListener('dragstart', onDragStart, true)
    global.addEventListener('contextmenu', onContextMenu, true)
    global.addEventListener('contextmenu', onContextMenuBubble, false)
    if (document && document.documentElement && typeof document.documentElement.addEventListener === 'function') {
      document.documentElement.addEventListener('pointerleave', onPointerLeave, false)
    }
    global.addEventListener('scroll', onViewportChange, true)
    global.addEventListener('resize', onViewportChange, true)
    ns.receive = onRuntimeMessage
    if (hasDesktopBridge()) {
      const bridge = hostBridge()
      if (bridge && typeof bridge.onMessage === 'function') {
        try {
          bridge.onMessage(onRuntimeMessage)
        } catch {
          // Ignore host listener registration errors.
        }
      }
    } else if (api && api.runtime && api.runtime.onMessage) {
      try {
        if (platform !== undefined && typeof platform.onMessage === 'function') platform.onMessage(onRuntimeMessage)
        else api.runtime.onMessage.addListener(onRuntimeMessage)
      } catch {
        // Another content script instance already registered.
      }
    }
    if (api && api.storage && api.storage.onChanged) {
      try {
        api.storage.onChanged.addListener(onStorageChanged)
      } catch {
        // Storage listener unavailable in this context.
      }
    }
    state.scheduler = ns.hydrate.createScheduler(onRehydrateTick, REHYDRATE_INTERVAL_MS)
    // SPA routers swap documents without a load; see `onRouteRefresh`.
    state.routeUrl = currentHref()
    state.routeScheduler = ns.hydrate.createScheduler(onRouteRefresh, ROUTE_REFRESH_DEBOUNCE_MS)
    global.addEventListener('popstate', onPossibleRouteChange, true)
    global.addEventListener('hashchange', onPossibleRouteChange, true)
    patchHistory()
    startObserver()
    void loadPrefs()
    void send(MSG.background.ready, {
      url: String((global.location && global.location.href) || ''),
      title: String((document && document.title) || ''),
      restricted: false,
    }).then((reply) => {
      const normalized = normalizeReply(reply)
      if (Array.isArray(normalized.records)) replaceRecords(normalized.records)
      else void queryRecords()
      if (normalized.status) handleStatusMessage(normalized.status)
    })
  }

  function boot() {
    const reason = restrictedReason()
    if (reason) {
      // Say so once and stay out of the page's way: the background reports the
      // limitation to the host instead of the user staring at a dead shortcut.
      state.restricted = reason
      void send(MSG.background.ready, {
        url: String((global.location && global.location.href) || ''),
        title: String((document && document.title) || ''),
        restricted: true,
        reason,
      })
      return
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start, { once: true })
      return
    }
    start()
  }

  boot()
})(globalThis)
