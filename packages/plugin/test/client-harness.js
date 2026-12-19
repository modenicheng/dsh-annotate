/**
 * Load `client.js` the way the page does, for `node:test`.
 *
 * The Client half is a classic script that registers a lazy factory with the
 * page's module table, so the only honest way to get at its helpers is to run
 * that script in a `node:vm` context whose `window` and `document` carry the
 * members it touches — the same approach as `packages/extension/test/
 * content-harness.js`. A full DOM emulation would be a second engine to keep
 * honest; this one is exactly what the module reads.
 */

import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

export const pluginRoot = dirname(dirname(fileURLToPath(import.meta.url)))
export const CLIENT_PATH = join(pluginRoot, 'client.js')

/** The module ids `client.js` requires that are not the page's own table. */
const REACT_STUB = { createElement() {} }

/**
 * Round-trip a value out of the vm realm so strict deep-equality against host
 * objects works: a foreign-realm object never deep-equals one of ours.
 * @param {unknown} value
 */
export function plain(value) {
  return JSON.parse(JSON.stringify(value))
}

/** Yield once to the event loop so every pending microtask (and the chain it spawns) has run. */
export function settle() {
  return new Promise((resolve) => setImmediate(resolve))
}

/**
 * A document whose `<html>` keeps the last trace the Client half records on
 * it (`data-dsh-anno-trace`), for tests that read the delivery's decisions.
 */
export function tracedDocument() {
  const attributes = new Map()
  return {
    document: {
      documentElement: {
        setAttribute: (name, value) => {
          attributes.set(name, String(value))
        },
      },
    },
    trace: () => attributes.get('data-dsh-anno-trace'),
  }
}

/**
 * Enough of the Client locale registry for a plugin that registers one
 * namespace and binds it: dictionaries are kept per namespace, `bind` resolves
 * the way the registry does (active locale, then English, then the key), and
 * `active` is the test's to switch.
 */
export function fakeLocale(active = 'zh') {
  return {
    active,
    dictionaries: {},
    register(ns, dicts) {
      if (ns in this.dictionaries) throw new Error(`locale namespace "${ns}" already registered`)
      this.dictionaries[ns] = dicts
      return () => {}
    },
    bind(ns) {
      return (key, params) => {
        const dicts = this.dictionaries[ns] ?? {}
        const template = dicts[this.active]?.[key] ?? dicts.en?.[key] ?? key
        return params
          ? template.replace(/\{(\w+)\}/gu, (m, name) => (name in params ? String(params[name]) : m))
          : template
      }
    },
  }
}

/**
 * @param {{
 *   protocol?: string,
 *   origin?: string,
 *   userAgent?: string,
 *   vars?: Record<string, string>,
 *   darkAttr?: boolean,
 *   fetch?: (...args: any[]) => any,
 *   now?: () => number,
 *   modules?: Record<string, unknown>,
 *   document?: Record<string, unknown>,
 *   window?: Record<string, unknown>,
 * }} [options]
 *   `protocol` / `origin` / `userAgent` shape `window.location` and
 *   `navigator`; `vars` is the `--dsw-*` palette reported by `<body>` only;
 *   `darkAttr` sets `data-ds-dark-theme` on it; `fetch` replaces the page's
 *   `fetch`; `now` replaces `Date.now()`; `modules` answers `require` for
 *   every id it names before the built-in stubs — `react` included, so a test
 *   can hand in enough of React to render one component — and an id missing
 *   from it throws unless it is `react`, as a renamed module would; `document`
 *   merges into the fake document; `window` is used as the page's `window`
 *   itself (the defaults are filled in around it), so a test that needs to
 *   hand in an `EventSource` or read back a global keeps a handle on the very
 *   object the module sees.
 * @returns {Promise<any>} the plugin object the module's factory builds
 */
export async function loadClient(options = {}) {
  const {
    protocol = 'dsh-app:',
    origin = `${protocol}//app`,
    userAgent = 'Mozilla/5.0',
    vars = {},
    darkAttr = false,
    fetch: fetchImpl,
    now,
    modules = {},
    document: documentExtra = {},
    window: pageWindow = {},
  } = options

  let registered = null
  const attributes = new Map()
  const documentElement = {
    setAttribute: (name, value) => {
      attributes.set(name, String(value))
    },
    getAttribute: (name) => attributes.get(name) ?? null,
  }
  const document = {
    documentElement,
    addEventListener() {},
    removeEventListener() {},
    body: {
      hasAttribute: (attr) => attr === 'data-ds-dark-theme' && darkAttr,
    },
    createElement: () => ({ dataset: {}, remove() {}, textContent: '' }),
    head: { appendChild() {} },
    ...documentExtra,
  }
  Object.assign(pageWindow, {
    location: { protocol, origin },
    navigator: { userAgent },
    __ModuleLoader__: {
      load(mod) {
        registered = mod
      },
    },
    addEventListener() {},
    removeEventListener() {},
    // DSH defines its --dsw-alias-* palette on <body>; only that element
    // reports the palette here, so a reader pointing at <html> gets nothing.
    getComputedStyle: (element) => ({
      getPropertyValue: (name) => (element === document.body ? vars[name] || '' : ''),
    }),
  })
  const sandbox = {
    window: pageWindow,
    document,
    console,
    setTimeout: (fn, ms) => {
      const timer = setTimeout(fn, ms)
      timer.unref?.()
      return timer
    },
    clearTimeout,
    setInterval: (fn, ms) => {
      const timer = setInterval(fn, ms)
      timer.unref?.()
      return timer
    },
    clearInterval,
    // The browser's `URL` is a page global, not a vm intrinsic.
    URL,
    Buffer,
    ...(now
      ? {
          Date: class extends Date {
            static now() {
              return now()
            }
          },
        }
      : {}),
    ...(fetchImpl ? { fetch: fetchImpl } : {}),
  }
  sandbox.globalThis = sandbox
  vm.runInNewContext(await readFile(CLIENT_PATH, 'utf8'), sandbox, { filename: 'client.js' })
  if (registered === null) throw new Error('client.js never registered itself with __ModuleLoader__')
  return registered.factory((id) => {
    if (id in modules) return modules[id]
    if (id === 'react') return REACT_STUB
    throw new Error(`client-harness: no module named ${id}`)
  })
}
