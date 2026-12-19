/**
 * Verify that a running host admits the browser extension's Origin on the
 * routes the extension calls — and keeps the page routes fenced.
 *
 * Exists because of PR #64: DSH 0.3 runs `webserver/authorize` in front of
 * every route, anonymous ones and WebSocket upgrades included, and the
 * Connection plugin's source policy there refuses any request whose `Origin`
 * is not the Host's own authority or that is marked `sec-fetch-site:
 * cross-site`. A browser extension sends `Origin: moz-extension://<uuid>` (or
 * `chrome-extension://<id>`) on every fetch that carries the token header and
 * on every `WebSocket` handshake, so on 0.3 every extension route answered
 * 403 before this plugin saw a byte — and `smoke-ws.mjs` could not notice,
 * because Node's WebSocket client sends no Origin at all. This script is that
 * missing half: raw `node:http` requests, each sent bare and with the
 * extension Origin, so the host fence is the only thing that differs between
 * the two answers:
 *
 *   node scripts/smoke-origin.mjs [http://127.0.0.1:3080]
 *
 * Expected after #64 (and on DSH 0.2, which has no fence): health 200, the
 * upgrade 101, the sessions preflight 204 and a wrong token 401 from the
 * plugin itself, for every Origin — while the page route `/ext/anno/queue`
 * stays behind the fence: 403 with an extension Origin on 0.3, and 401
 * without a browser session. Every check prints a line; the exit code is
 * non-zero when any check fails.
 */

import { randomBytes, randomUUID } from 'node:crypto'
import http from 'node:http'

import { HEALTH_PATH, QUEUE_PATH, SESSIONS_PATH, WS_PATH } from '../packages/protocol/src/index.js'

const base = process.argv[2] ?? 'http://127.0.0.1:3080'
const target = new URL(base)
if (target.protocol !== 'http:') {
  console.log(`the smoke target must be a plain http:// URL; this script speaks node:http only: ${base}`)
  process.exit(2)
}

/** A Firefox extension's Origin: the opaque UUID the browser assigns per install. */
const MOZILLA = `moz-extension://${randomUUID()}`
/** A Chromium extension id: 32 letters from a to p, as derived from the key hash. */
const CHROMIUM = `chrome-extension://${[...randomBytes(32)].map((byte) => 'abcdefghijklmnop'[byte & 15]).join('')}`

/**
 * The three callers every request is sent as. The headers are what make the
 * caller: the extension callers carry their Origin, and the Chromium one adds
 * the `sec-fetch-site: cross-site` marker a browser puts on a request that
 * leaves the extension's own origin — the two facts the host fence reads.
 */
const CALLERS = [
  { name: 'no Origin', headers: {} },
  { name: 'Firefox extension', headers: { origin: MOZILLA } },
  { name: 'Chromium extension', headers: { origin: CHROMIUM, 'sec-fetch-site': 'cross-site' } },
]

/** A wrong token of the right shape (64 hex characters), so the plugin's token
 * check is what refuses it, not a parse error. */
const WRONG_TOKEN = randomBytes(32).toString('hex')

const checks = []
/** @param {string} name @param {boolean} ok @param {string} [detail] */
function check(name, ok, detail = '') {
  checks.push({ name, ok })
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : ` — ${detail}`}`)
}

/**
 * One raw HTTP exchange. An upgrade answer arrives as the request's `upgrade`
 * event, not as a response, and the socket is destroyed at once: the 101 is
 * the check, nothing is ever sent over that socket. A transport failure
 * becomes a result with status 0, so one unreachable route is one FAIL line
 * rather than a crashed script.
 * @param {{ method: string, path: string, headers: Record<string, string>, body?: string }} request
 * @returns {Promise<{ status: number, body: string }>}
 */
function exchange({ method, path, headers, body = '' }) {
  return new Promise((resolve) => {
    const req = http.request(new URL(path, target), { method, headers }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('error', (error) => resolve({ status: 0, body: error.message }))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }))
    })
    req.on('upgrade', (res, socket) => {
      socket.destroy()
      resolve({ status: res.statusCode ?? 0, body: '' })
    })
    req.setTimeout(10_000, () => req.destroy(new Error('timed out after 10 s')))
    req.on('error', (error) => resolve({ status: 0, body: error.message }))
    req.end(body)
  })
}

/** @param {{ status: number, body: string }} result */
function describe(result) {
  const status = result.status === 0 ? 'no answer' : String(result.status)
  return result.body === '' ? status : `${status} ${result.body.slice(0, 120)}`
}

/** The plugin's own refusal shape, `{ ok: false, error: 'token' }`. */
function errorOf(result) {
  try {
    return JSON.parse(result.body)?.error
  } catch {
    return undefined
  }
}

// Say where the run is aimed, and with which identities, before anything is
// sent, so a pasted terminal shows which host the lines below are about.
console.log(`smoke target: ${base}`)
console.log(`origins: ${MOZILLA} | ${CHROMIUM}`)

for (const caller of CALLERS) {
  const { name, headers } = caller

  // Discovery: the extension fetches health before it opens anything.
  const health = await exchange({ method: 'GET', path: HEALTH_PATH, headers })
  check(`health answers 200 — ${name}`, health.status === 200, describe(health))

  // The bridge upgrade: the same handshake `new WebSocket()` performs.
  const upgrade = await exchange({
    method: 'GET',
    path: WS_PATH,
    headers: {
      ...headers,
      connection: 'Upgrade',
      upgrade: 'websocket',
      'sec-websocket-version': '13',
      'sec-websocket-key': randomBytes(16).toString('base64'),
    },
  })
  check(`upgrade answers 101 — ${name}`, upgrade.status === 101, describe(upgrade))

  // The CORS preflight a token-carrying fetch triggers: the request headers
  // it asks about, never the token itself.
  const preflight = await exchange({
    method: 'OPTIONS',
    path: SESSIONS_PATH,
    headers: {
      ...headers,
      'access-control-request-method': 'GET',
      'access-control-request-headers': 'x-anno-token',
    },
  })
  check(
    `sessions preflight is admitted — ${name}`,
    preflight.status === 204 || preflight.status === 200,
    describe(preflight),
  )

  // A token-carrying POST with a wrong token: 401 from the plugin is proof the
  // request got past the host to our handler; 403 means the fence stopped it.
  const post = await exchange({
    method: 'POST',
    path: SESSIONS_PATH,
    headers: { ...headers, 'x-anno-token': WRONG_TOKEN, 'content-type': 'application/json' },
    body: '{}',
  })
  check(`sessions POST reaches the plugin — ${name}`, post.status === 401 && errorOf(post) === 'token', describe(post))

  // The control: the GUI page route keeps the host fence. With an extension
  // Origin that is 403 on 0.3; same-origin it is 401 because no browser
  // session exists. Either way nothing of the page is served.
  const page = await exchange({ method: 'GET', path: QUEUE_PATH, headers })
  check(`page route stays fenced — ${name}`, page.status === 401 || page.status === 403, describe(page))
}

const failed = checks.filter((item) => !item.ok)
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`)
process.exitCode = failed.length === 0 ? 0 : 1
