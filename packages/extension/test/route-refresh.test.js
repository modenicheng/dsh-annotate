/**
 * SPA route changes through the content script's refresh path.
 *
 * `main.js` loads annotations once per document load, which is once per
 * *traditional* load: an SPA router swaps the view through
 * `history.pushState` with no load event at all, and the previous route's
 * marks stay pinned into DOM that may already be gone.
 *
 * Who can see the router move depends on the world the script runs in. A
 * WebExtension content script lives in the isolated world: its `history` is a
 * wrapper of its own, so a `pushState` wrapper installed there is an expando
 * the page never calls. The navigation is visible only through what crosses
 * the world boundary — the MAIN-world hook's `{ __dshAnno: 'route' }`
 * message, the `location.href` the re-anchor tick compares, `popstate` and
 * `hashchange`. DSH Desktop's `<webview>` bundle, by contrast, is injected
 * into the guest's main world (D27) and shares `history` with the page, so
 * there the wrapper itself is what the router calls.
 *
 * This harness boots `main.js` in a `node:vm` context (the seam
 * `gesture.test.js` uses) and models both worlds with `sharedWorld`: the
 * page's `history` is either the sandbox's own object (webview) or a second
 * wrapper the sandbox cannot reach (isolated world, the default). Navigation
 * is driven the way a router would, and the refresh is checked against the
 * store's document identity — query and hash alone never separate
 * annotations, so they must not trigger a refresh.
 */

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const extensionRoot = dirname(here)
const CONTENT_SCRIPT = 'src/content/main.js'

/** The `sameDocument` predicate, copied from the protocol single source. */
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

/**
 * Boot `main.js` against a fake SPA-ish page. Timers are queued, never run
 * inline, so a test controls when the debounced refresh fires.
 * @param {{ sharedWorld?: boolean }} [options] `sharedWorld` gives the
 *   sandbox the page's own `history` (DSH Desktop's `<webview>` bundle);
 *   the default is the WebExtension isolated world, where the two are
 *   separate wrappers over the same underlying object.
 */
async function bootContentScript({ sharedWorld = false } = {}) {
  const listeners = new Map()
  const timers = new Map()
  let timerId = 0
  /** Messages the content script sent to the background, in order. */
  const sent = []
  /** Marks cleared off the page, counted by the hydrator stub. */
  const marks = { clear: 0, apply: 0 }
  /** The scheduler runs, in creation order: re-anchor tick, route refresh. */
  const runs = []
  /** Every MutationObserver the script constructed, and every call it made. */
  const observers = []
  const watched = []
  const location = { protocol: 'http:', href: 'http://127.0.0.1:5500/app/one' }
  // `history` the way a browser has it: the methods sit on a prototype, so
  // a wrapper installed from any world is an own property that shadows them.
  const HistoryPrototype = {
    pushState(_state, _title, url) {
      location.href = new URL(String(url), location.href).href
    },
    replaceState(_state, _title, url) {
      location.href = new URL(String(url), location.href).href
    },
  }
  /** What the page's router calls. */
  const pageHistory = Object.create(HistoryPrototype)
  /** What the content script sees: the page's own, or a wrapper of its own. */
  const sandboxHistory = sharedWorld ? pageHistory : Object.create(HistoryPrototype)

  const document = {
    title: 'spa harness',
    contentType: 'text/html',
    documentElement: { nodeType: 1, nodeName: 'HTML' },
    body: { nodeType: 1, nodeName: 'BODY' },
    addEventListener() {},
    removeEventListener() {},
  }

  class FakeMutationObserver {
    constructor(callback) {
      this.callback = callback
      observers.push(this)
    }

    observe(target, options) {
      watched.push({ observe: target, options })
    }

    disconnect() {
      watched.push({ disconnect: true })
    }
  }

  const sandbox = {
    console: { log() {}, info() {}, warn() {}, error() {} },
    location,
    history: sandboxHistory,
    navigator: { language: 'en-US' },
    document,
    getSelection: () => null,
    MutationObserver: FakeMutationObserver,
    addEventListener(type, listener) {
      const list = listeners.get(type) || []
      list.push(listener)
      listeners.set(type, list)
    },
    removeEventListener() {},
    requestAnimationFrame: (fn) => {
      fn()
      return 1
    },
    setTimeout: (fn) => {
      timerId += 1
      timers.set(timerId, fn)
      return timerId
    },
    clearTimeout(id) {
      timers.delete(id)
    },
    innerWidth: 1000,
    innerHeight: 700,
    devicePixelRatio: 1,
    scrollX: 0,
    scrollY: 0,
    browser: {
      runtime: {
        sendMessage: (message) => {
          sent.push({ ...message })
          // Boot's ready handshake gets no records (the background may not
          // answer), which is the path that exercises `queryRecords`.
          if (message.type === 'anno.content.ready') return Promise.resolve(undefined)
          return Promise.resolve({ ok: true, records: [] })
        },
        onMessage: { addListener() {} },
      },
      storage: {
        local: { get: () => Promise.resolve({}), set: () => Promise.resolve(undefined) },
        onChanged: { addListener() {} },
      },
    },
    __DSH_PROTOCOL__: {
      MAX_CLICK_MOVEMENT_PX: 6,
      LIMITS: { commentChars: 4000 },
      INTENTS: [],
      truncate: (value, max) => String(value).slice(0, max),
      sameDocument,
      validateAnchor: () => [],
      validateRecord: () => [],
    },
    __DSH_ANNO__: {
      anchor: {},
      text: { isOurs: () => false },
      geom: {
        normalizeRect: (rect) => ({ ...rect }),
        rectOf: (box) => ({ x: box.left, y: box.top, w: box.width, h: box.height }),
        roundRect: (rect) => ({ ...rect }),
        intersection: (left, _right) => ({ ...left }),
        pageToViewport: (rect) => ({ ...rect }),
        viewportToPage: (rect) => ({ ...rect }),
        markLineRects: () => [],
      },
      hydrate: {
        // The same trailing-debounce shape the real scheduler uses: one run
        // per window, requests while queued coalesce.
        createScheduler(run) {
          runs.push(run)
          let timer = 0
          return {
            request() {
              if (timer) return
              const id = sandbox.setTimeout(run)
              timer = id
            },
          }
        },
        clearMarks() {
          marks.clear += 1
        },
        applyMarks() {
          marks.apply += 1
        },
        markLineBoxes: () => [],
        isFresh: () => true,
        resolveAll: (pending) =>
          pending.map((record) => ({
            record,
            placement: { method: 'dom-range', pageRect: { x: 0, y: 0, w: 10, h: 10 }, target: {}, range: {} },
          })),
      },
      ui: {
        STRINGS: { en: {} },
        pickLanguage: () => 'en',
        create: () => ui,
        mount() {},
        setHud() {},
        setHidden() {},
        setHover() {},
        setMarquee() {},
        setCursor() {},
        setShiftDrop() {},
        setMarkBands() {},
        setLocked() {},
        clearLocked() {},
        isComposerOpen: () => false,
        openComposer() {},
        closeComposer() {},
        setComposerBusy() {},
        setComposerError() {},
        setTargets() {},
        setNewSessionAvailable() {},
        setBadges() {},
        setBadgePending() {},
        setClearBusy() {},
        setClearProgress() {},
        setPickBanner() {},
        closeBadgeCard: () => false,
        toast() {},
        focusComposer() {},
        composerText: () => '',
      },
    },
  }
  const ui = sandbox.__DSH_ANNO__.ui
  sandbox.globalThis = sandbox
  const context = vm.createContext(sandbox)
  // The `global` the script was booted with is the context's real global, not
  // the sandbox object; `onPageMessage` compares `event.source` against it.
  const window = vm.runInContext('globalThis', context)
  const code = await readFile(join(extensionRoot, CONTENT_SCRIPT), 'utf8')
  vm.runInContext(code, context, { filename: CONTENT_SCRIPT })
  // Boot's ready round-trip is a promise chain; let it settle before the
  // test counts queries.
  await new Promise((resolve) => setImmediate(resolve))

  /** Run every queued timer once (the debounced refresh among them). */
  function flushTimers() {
    const pending = [...timers.values()]
    timers.clear()
    for (const fn of pending) fn()
  }

  /** The messages of one type the script sent, by url where present. */
  const queries = () => sent.filter((message) => message.type === 'anno.query').map((message) => message.url)

  /** Deliver one event to the window listeners registered for `type`. */
  function fire(type, fields = {}) {
    const event = { type, ...fields }
    for (const listener of listeners.get(type) || []) listener(event)
    return event
  }

  /**
   * The MAIN-world hook's notice: a `message` event from this window.
   * @param {unknown} [source] the window the message claims to come from
   */
  const routeNotice = (source = window) => fire('message', { source, data: { __dshAnno: 'route' } })

  /** One re-anchor pass, as the mutation scheduler would run it. */
  const tick = () => runs[0]()

  /** Deliver a mutation record to the page observer, as the engine would. */
  const mutate = (record) => {
    assert.ok(observers.length > 0, 'the script observed the page')
    for (const observer of observers) observer.callback([record])
  }

  /** Whether the script's observer is watching `target` right now. */
  const watching = (target) => {
    let seen = false
    for (const entry of watched) {
      if (entry.disconnect) seen = false
      else if (entry.observe === target) seen = true
    }
    return seen
  }

  return {
    sandbox,
    window,
    page: { history: pageHistory, location },
    sent,
    marks,
    document,
    watched,
    watching,
    flushTimers,
    queries,
    fire,
    routeNotice,
    tick,
    mutate,
  }
}

test('documentChanged follows sameDocument identity', async () => {
  const { sandbox } = await bootContentScript()
  const documentChanged = sandbox.__DSH_ANNO__.documentChanged
  const base = 'https://a.com/docs/one?tab=meta#section'
  assert.equal(typeof documentChanged, 'function')
  assert.equal(documentChanged(`${base}`, 'https://a.com/docs/one'), false, 'query and hash are ignored')
  assert.equal(documentChanged('https://a.com/docs/one', 'https://a.com/docs/one#top'), false, 'hash alone')
  assert.equal(documentChanged('https://a.com/docs/one', 'https://a.com/docs/two'), true, 'path change')
  assert.equal(documentChanged('https://a.com/one', 'https://b.com/one'), true, 'origin change')
  assert.equal(documentChanged('', 'https://a.com/one'), true, 'empty previous url')
  assert.equal(documentChanged('', ''), false)
})

// ── the isolated world (the browser extension) ──────────────────────────────

test('an isolated pushState wrapper never sees the page router', async () => {
  const harness = await bootContentScript()
  const before = harness.queries().length
  assert.ok(harness.watched.length > 0, 'boot observed the page')

  // The page's own call: it reaches the prototype method, updates the URL,
  // and nothing in the sandbox is the wiser until something else runs.
  harness.page.history.pushState({}, '', '/app/isolated')
  harness.flushTimers()

  assert.equal(harness.queries().length, before, 'no refresh without a cross-world signal')
  assert.equal(Object.hasOwn(harness.page.history, 'pushState'), false, 'the page history is untouched')
})

test('a MAIN-world route notice refreshes after a pushState navigation', async () => {
  const harness = await bootContentScript()
  const before = harness.queries()
  assert.equal(before.length, 1, 'boot queries once for the initial url')

  harness.page.history.pushState({}, '', '/app/two')
  harness.routeNotice()
  harness.flushTimers()

  const after = harness.queries()
  assert.equal(after.length, 2, 'one refresh query after the route notice')
  assert.equal(after[1], 'http://127.0.0.1:5500/app/two')
  assert.ok(harness.marks.clear >= 1, 'the previous route’s marks are cleared')
})

test('the re-anchor tick catches a navigation nobody announced', async () => {
  const harness = await bootContentScript()
  const before = harness.queries().length

  harness.page.history.pushState({}, '', '/app/three')
  harness.tick()
  harness.flushTimers()

  assert.equal(harness.queries().length, before + 1)
  assert.equal(harness.queries().at(-1), 'http://127.0.0.1:5500/app/three')
})

test('the tick stays quiet while the document did not move', async () => {
  const harness = await bootContentScript()
  const before = harness.queries().length

  // Same document: query and hash are not a navigation.
  harness.page.history.pushState({}, '', '/app/one?tab=2#top')
  harness.tick()
  harness.flushTimers()
  // No navigation at all: the page merely re-rendered.
  harness.tick()
  harness.flushTimers()

  assert.equal(harness.queries().length, before, 'same document, no re-query')
})

test('query-only and hash-only route notices never refresh', async () => {
  const harness = await bootContentScript()
  const before = harness.queries().length

  harness.page.history.replaceState({}, '', '/app/one?tab=2')
  harness.routeNotice()
  harness.flushTimers()
  harness.page.history.pushState({}, '', '/app/one?tab=2#top')
  harness.routeNotice()
  harness.flushTimers()

  assert.equal(harness.queries().length, before, 'same document, no re-query')
})

test('a replaceState burst coalesces into one refresh', async () => {
  const harness = await bootContentScript()
  const before = harness.queries().length

  harness.page.history.replaceState({}, '', '/app/three')
  harness.routeNotice()
  harness.page.history.pushState({}, '', '/app/three/final')
  harness.routeNotice()
  // No flush between the two: the debounce window must coalesce them.
  harness.flushTimers()

  assert.equal(harness.queries().length, before + 1, 'one query after the burst')
  assert.equal(harness.queries().at(-1), 'http://127.0.0.1:5500/app/three/final')
})

test('a route notice from another window is ignored', async () => {
  const harness = await bootContentScript()
  const before = harness.queries().length

  harness.page.history.pushState({}, '', '/app/forged')
  harness.routeNotice({})
  harness.fire('message', {
    source: harness.window,
    data: { __dshAnno: 'console', item: { kind: 'error', message: 'x' } },
  })
  harness.flushTimers()
  assert.equal(harness.queries().length, before, 'neither a foreign source nor a console item refreshes')

  harness.routeNotice()
  harness.flushTimers()
  assert.equal(harness.queries().length, before + 1)
  assert.equal(harness.queries().at(-1), 'http://127.0.0.1:5500/app/forged')
})

test('popstate refreshes when the document moved', async () => {
  const harness = await bootContentScript()
  const before = harness.queries().length

  harness.page.location.href = 'http://127.0.0.1:5500/app/back-here'
  harness.fire('popstate')
  harness.flushTimers()

  assert.equal(harness.queries().length, before + 1)
  assert.equal(harness.queries().at(-1), 'http://127.0.0.1:5500/app/back-here')
})

test('the observer follows a replaced body', async () => {
  const harness = await bootContentScript()
  const bodyBefore = harness.document.body
  assert.equal(harness.watching(bodyBefore), true, 'boot watches the body')
  assert.equal(harness.watching(harness.document.documentElement), true, '<html> is watched for a body swap')

  // Turbolinks-style: the whole node is swapped, detaching the one watched.
  // The swap is a childList mutation of <html>, and the engine delivering it
  // is the only reason the script can notice: nothing inside the new body
  // reaches an observer still parked on the old one.
  const replacement = { nodeType: 1, nodeName: 'BODY' }
  harness.document.body = replacement
  harness.mutate({
    type: 'childList',
    target: harness.document.documentElement,
    removedNodes: [bodyBefore],
    addedNodes: [replacement],
  })
  harness.flushTimers()

  assert.equal(harness.watching(replacement), true, 'the next pass watches the new body')
  assert.equal(harness.watching(bodyBefore), false, 'and lets go of the detached one')
})

// ── the page world (DSH Desktop's <webview> bundle, D27) ────────────────────

test('a shared-world pushState wrapper is what the router calls', async () => {
  const harness = await bootContentScript({ sharedWorld: true })
  const before = harness.queries()
  assert.equal(before.length, 1, 'boot queries once for the initial url')

  harness.page.history.pushState({}, '', '/app/two')
  harness.flushTimers()

  const after = harness.queries()
  assert.equal(after.length, 2, 'one refresh query after the route change')
  assert.equal(after[1], 'http://127.0.0.1:5500/app/two')
  assert.ok(harness.marks.clear >= 1, 'the previous route’s marks are cleared')
})

test('a shared-world replaceState burst coalesces into one refresh', async () => {
  const harness = await bootContentScript({ sharedWorld: true })
  const before = harness.queries().length

  harness.page.history.replaceState({}, '', '/app/three')
  harness.page.history.pushState({}, '', '/app/three/final')
  harness.flushTimers()

  assert.equal(harness.queries().length, before + 1, 'one query after the burst')
  assert.equal(harness.queries().at(-1), 'http://127.0.0.1:5500/app/three/final')
})
