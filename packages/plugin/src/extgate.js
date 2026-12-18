/**
 * WebServer admission for the routes the browser extension talks to: the
 * `/ext/anno` upgrade, health, sessions, session-create and dirs.
 *
 * DSH 0.3 put an authorization step in front of every webserver route,
 * anonymous ones included: before any handler or upgrade route runs, the host
 * bails `webserver/authorize`, and the Connection plugin's listener applies
 * the browser source policy there — a `sec-fetch-site: cross-site` marker or
 * an `Origin` that is not the Host's own authority is 403 — before it looks
 * at the policy at all. That is the right fence for the GUI page and the
 * wrong one for the extension: a Firefox or Chromium extension sends
 * `Origin: moz-extension://<uuid>` / `chrome-extension://<id>` on every fetch
 * that carries the token header and on every `WebSocket` handshake, so on
 * 0.3 every one of these routes was refused before this plugin saw a byte.
 *
 * These routes have their own admission — the bridge token in the handshake
 * or the `x-anno-token` header, and nothing to protect on health — so the
 * listener registered here runs first and allows exactly them. Every other
 * path, and every non-anonymous policy, returns undefined: the bail then goes
 * on to the host's fence, which keeps guarding the page routes as before.
 *
 * DSH 0.2 never emits the event; registering there is inert.
 */

import { DIRS_PATH, HEALTH_PATH, SESSIONS_PATH, SESSION_CREATE_PATH, WS_PATH } from './protocol.js'

/**
 * The exact pathnames the extension calls, each from the protocol's own
 * constant so this list cannot drift from what the routes are registered on.
 * The webview, queue, focus, events, item and image routes are deliberately
 * absent: the GUI page reaches them same-origin and keeps the host fence.
 */
export const EXTENSION_PATHS = Object.freeze([WS_PATH, HEALTH_PATH, SESSIONS_PATH, SESSION_CREATE_PATH, DIRS_PATH])

/**
 * Whether a pathname is one the extension calls.
 * @param {unknown} pathname
 */
export function isExtensionPath(pathname) {
  return typeof pathname === 'string' && EXTENSION_PATHS.includes(pathname)
}

/**
 * The pathname of an authorize request's target. DSH 0.3 hands over a `URL`
 * (the same object it matched the route by); text is accepted so a host that
 * passes the raw target is still answered, and anything else is "not ours".
 * @param {any} request
 * @returns {string | undefined}
 */
function pathnameOf(request) {
  const url = request?.url
  if (typeof url?.pathname === 'string') return url.pathname
  if (typeof url === 'string') {
    try {
      return new URL(url, 'http://dsh.invalid').pathname
    } catch {
      return undefined
    }
  }
  return undefined
}

/**
 * The `webserver/authorize` listener.
 *
 * @param {any} request the host's request facts: `headers`, `url`, `transport`, …
 * @param {unknown} policy the route's resolved policy: `'anonymous'`, `'required'` or `'deny'`
 * @returns {{ kind: 'allow' } | undefined} an allow decision for an extension-facing
 *   anonymous route, otherwise undefined so the host's fence decides
 */
export function authorizeExtensionRequest(request, policy) {
  if (policy !== 'anonymous') return undefined
  return isExtensionPath(pathnameOf(request)) ? { kind: 'allow' } : undefined
}

/**
 * Register the listener on a context that can see the webServer, ahead of
 * every listener already on the event: the bail stops at the first decision,
 * and the Connection fence must not be the one that makes it for these routes.
 *
 * A later `push` registration (Connection mounting after this plugin) still
 * lands behind this one; only another `prepend` listener can precede it.
 *
 * @param {{ on: (name: string, listener: Function, options?: any) => () => boolean }} ctx
 * @returns {() => boolean} the disposer `ctx.on` returns
 */
export function registerExtensionAdmission(ctx) {
  return ctx.on('webserver/authorize', authorizeExtensionRequest, { prepend: true })
}
