/**
 * `main.js`'s hot paths against the real content scripts.
 *
 * `route-refresh.test.js` and `gesture.test.js` stub the hydrator; this
 * harness loads the real `anchor.js` and `hydrator.js` over the fake DOM
 * (`content-harness.js`) so `isFresh`, `resolveAll` and the document text
 * index behave as they do in the page, and counts how often that index is
 * built (`createTreeWalker` is its only door). The realm's clock belongs to
 * the test, because the pin backoff is measured against `Date.now()`. The
 * real `shortcut.js` rides along so the keydown path can be counted too.
 *
 * Objects the scripts hand back live in the vm realm: compare them through
 * `plain()` (a foreign-realm object never deep-equals one of ours) and match
 * thrown errors by message, since `error instanceof Error` is false across
 * realms.
 */

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'
import { createDocument, extensionRoot, FakeElement, FakeText, plain } from './content-harness.js'

/** The libraries `main.js` wires together, in manifest order. */
const LIBRARIES = [
  'src/shared/protocol.global.js',
  'src/shared/shortcut.js',
  'src/content/anchor.js',
  'src/content/hydrator.js',
]
const MAIN = 'src/content/main.js'

/** Where a selection anchor was stored; a pin floats exactly there. */
const PIN_RECT = { x: 100, y: 40, w: 120, h: 20 }
/** The harness's default line box for a range, in page coordinates. */
const RESOLVED_RECT = { x: 10, y: 20, w: 50, h: 16 }

/** A stored selection over "brown fox" in `#story`, with the domRange the capture wrote. */
function pinnedRecord(id = 'an-20261219-aa0001') {
  return {
    id,
    createdAt: '2026-12-19T00:00:00.000Z',
    url: 'http://127.0.0.1:5500/app/one',
    state: 'open',
    comment: '',
    anchor: {
      kind: 'selection',
      quote: { exact: 'brown fox', prefix: 'The quick ', suffix: ' jumps over' },
      domRange: { blockSelector: '#story', startPath: '1', startOffset: 0, endPath: '1', endOffset: 9 },
      rect: { ...PIN_RECT },
    },
  }
}

/** `<p id="story">` whose text no longer holds the quote. */
function emptiedDocument() {
  const { document, body } = createDocument()
  const story = new FakeElement('p', { id: 'story' })
  story.append(new FakeText('the text moved on'))
  body.append(story)
  return { document, story }
}

/** The `ns.ui` surface `main.js` talks to, recording what reached the overlay. */
function createUi() {
  /** The last badge list, as `main.js` handed it over. */
  let badges = []
  /** The last HUD state, whose `visible` mirrors annotation mode. */
  let hud = { visible: false }
  const ui = {
    badges: () => badges,
    hudVisible: () => hud.visible === true,
    STRINGS: { en: {} },
    pickLanguage: () => 'en',
    create: () => ui,
    mount() {},
    setBadges(items) {
      badges = items
    },
    setHud(options) {
      hud = options
    },
    setHidden() {},
    setHover() {},
    setMarquee() {},
    setCursor() {},
    setShiftDrop() {},
    setMarkBands() {},
    setLocked() {},
    clearLocked() {},
    setCaptureSuppressed() {},
    isComposerOpen: () => false,
    openComposer() {},
    closeComposer() {},
    setComposerBusy() {},
    setComposerError() {},
    setTargets() {},
    setNewSessionAvailable() {},
    setBadgePending() {},
    setClearBusy() {},
    setClearProgress() {},
    setPickBanner() {},
    setExitGestures() {},
    closeContextMenu() {},
    closeBadgeCard: () => false,
    toast() {},
    focusComposer() {},
    composerText: () => '',
  }
  return ui
}

/**
 * Boot the content scripts in a fresh realm over `document`.
 * @param {{ document: any, records?: any[] }} options the records the
 *   background answers the ready handshake with
 */
async function bootMain({ document, records = [] }) {
  const listeners = new Map()
  const timers = new Map()
  let timerId = 0
  /** The scheduler runs, in creation order: re-anchor tick, route refresh. */
  const runs = []
  /** The runtime message listener `main.js` registered. */
  let runtimeListener = null
  /** The `storage.onChanged` listener `main.js` registered. */
  let storageListener = null
  /** How many text indexes the scripts built. */
  let walkers = 0
  const createTreeWalker = document.createTreeWalker
  document.createTreeWalker = (...args) => {
    walkers += 1
    return createTreeWalker(...args)
  }
  Object.assign(document, {
    readyState: 'complete',
    title: 'hot-path harness',
    contentType: 'text/html',
    addEventListener() {},
    removeEventListener() {},
  })

  const ui = createUi()
  const sandbox = {
    console: { log() {}, info() {}, warn() {}, error() {} },
    document,
    location: { protocol: 'http:', href: 'http://127.0.0.1:5500/app/one' },
    history: { pushState() {}, replaceState() {} },
    navigator: { language: 'en-US' },
    getSelection: () => null,
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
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
          if (message.type === 'anno.content.ready') return Promise.resolve({ ok: true, records })
          return Promise.resolve({ ok: true, records: [] })
        },
        onMessage: {
          addListener(listener) {
            runtimeListener = listener
          },
        },
      },
      storage: {
        local: { get: () => Promise.resolve({}), set: () => Promise.resolve(undefined) },
        onChanged: {
          addListener(listener) {
            storageListener = listener
          },
        },
      },
    },
  }
  sandbox.globalThis = sandbox
  const context = vm.createContext(sandbox)
  // The realm's clock is the test's: `Date.now` is the realm's own intrinsic.
  sandbox.__clockNow = 0
  vm.runInContext('Date.now = () => __clockNow', context)

  /** Load one script into the realm, naming it for a usable stack. */
  async function load(path) {
    const code = await readFile(join(extensionRoot, path), 'utf8')
    try {
      vm.runInContext(code, context, { filename: path })
    } catch (error) {
      throw new Error(`${path} threw while loading: ${error.message}`)
    }
  }

  for (const path of LIBRARIES) await load(path)
  const ns = sandbox.__DSH_ANNO__
  ns.ui = ui
  // One run per window, coalesced like the real scheduler; the test fires it.
  ns.hydrate.createScheduler = (run) => {
    runs.push(run)
    return { request() {} }
  }
  await load(MAIN)
  assert.ok(ns.booted, 'main.js booted')
  assert.equal(runs.length, 2, 'the re-anchor tick and the route refresh were scheduled')
  assert.ok(typeof runtimeListener === 'function', 'the runtime listener is registered')

  // Boot's ready round-trip is a promise chain; let it settle before counting.
  await new Promise((resolve) => setImmediate(resolve))

  return {
    sandbox,
    ns,
    ui,
    /** Set the realm's wall clock. @param {number} ms */
    clock(ms) {
      sandbox.__clockNow = ms
    },
    /** One re-anchor pass, as the mutation scheduler would run it. */
    tick: () => runs[0](),
    /** How many text indexes were built so far. */
    walkers: () => walkers,
    /** Deliver a background message the way `runtime.onMessage` would. */
    receive: (message) => runtimeListener(message),
    /** Deliver a popup write of `anno.prefs` the way `storage.onChanged` would. */
    prefs: (next) => storageListener({ 'anno.prefs': { newValue: next } }, 'local'),
    /** Whether annotation mode is on, as the HUD was last told. */
    active: () => ui.hudVisible(),
    /** The page rects of the badges `main.js` last handed the overlay. */
    badgeRects: () => plain(ui.badges().map((item) => item.pageRect)),
    /** Deliver an event to the window listeners registered for `type`. */
    fire(type, fields = {}) {
      const event = { preventDefault() {}, stopPropagation() {}, ...fields }
      for (const listener of listeners.get(type) || []) listener(event)
      return event
    },
  }
}

// ── the pin backoff ─────────────────────────────────────────────────────────

test('a pin is not searched for again on every mutation tick', async () => {
  const { document } = emptiedDocument()
  const harness = await bootMain({ document, records: [pinnedRecord()] })

  const afterBoot = harness.walkers()
  assert.ok(afterBoot >= 1, "boot's `mode: 'all'` pass ran the whole-document search")
  assert.deepEqual(harness.badgeRects(), [PIN_RECT], 'the record sits on its stored rect')

  harness.clock(500)
  harness.tick()
  harness.clock(1999)
  harness.tick()
  assert.equal(harness.walkers(), afterBoot, 'no search inside the backoff window')
  assert.deepEqual(harness.badgeRects(), [PIN_RECT], 'the pin stays where it was')

  harness.clock(2000)
  harness.tick()
  assert.ok(harness.walkers() > afterBoot, 'the backoff expired, the search ran again')
})

test('text that comes back upgrades the pin once the backoff expires', async () => {
  const { document, story } = emptiedDocument()
  const harness = await bootMain({ document, records: [pinnedRecord()] })
  const afterBoot = harness.walkers()

  story.childNodes.length = 0
  story.append(new FakeText('The quick brown fox jumps over'))

  harness.clock(500)
  harness.tick()
  assert.deepEqual(harness.badgeRects(), [PIN_RECT], 'inside the window the pin is left alone')
  assert.equal(harness.walkers(), afterBoot)

  harness.clock(2000)
  harness.tick()
  assert.deepEqual(harness.badgeRects(), [RESOLVED_RECT], 'the quote is found in its block again')
})

test('a records broadcast searches at once, backoff or not', async () => {
  const { document } = emptiedDocument()
  const harness = await bootMain({ document, records: [pinnedRecord()] })
  const afterBoot = harness.walkers()

  harness.clock(100)
  harness.receive({ type: 'anno.records', records: [pinnedRecord()] })
  assert.ok(harness.walkers() > afterBoot, "a `mode: 'all'` pass never waits")

  const afterBroadcast = harness.walkers()
  harness.tick()
  assert.equal(harness.walkers(), afterBroadcast, 'the backoff restarts from that pass')
})

// ── the shortcut spec ───────────────────────────────────────────────────────

test('the shortcut spec is parsed when preferences change, never on a keydown', async () => {
  const { document } = emptiedDocument()
  const harness = await bootMain({ document })
  const shortcut = harness.sandbox.__DSH_SHORTCUT__
  assert.ok(shortcut, 'the real shortcut module is loaded')
  // `matches` parses its spec through a closure, invisible from here, so the
  // keydown path is pinned to `fromEvent` outright: any `matches` call on it
  // would be the re-parse this test is about.
  const calls = { parsed: 0, matched: 0 }
  const normalize = shortcut.normalize
  shortcut.normalize = (value) => {
    calls.parsed += 1
    return normalize(value)
  }
  shortcut.matches = () => {
    calls.matched += 1
    return false
  }

  harness.fire('keydown', { code: 'KeyA', key: 'A', altKey: true, shiftKey: true })
  assert.equal(harness.active(), true, 'the default combination enters annotation mode')
  harness.fire('keydown', { code: 'KeyA', key: 'A', altKey: true, shiftKey: true })
  assert.equal(harness.active(), false, 'and leaves it again')
  assert.deepEqual(calls, { parsed: 0, matched: 0 }, 'no keydown parsed or matched a spec')

  // A popup write swaps the combination before the next press.
  harness.prefs({ shortcut: 'Ctrl+Shift+K' })
  const afterWrite = calls.parsed
  assert.ok(afterWrite >= 1, 'the preference write parsed the new spec')
  harness.fire('keydown', { code: 'KeyA', key: 'A', altKey: true, shiftKey: true })
  assert.equal(harness.active(), false, 'the old combination no longer toggles')
  harness.fire('keydown', { code: 'KeyK', key: 'K', ctrlKey: true, shiftKey: true })
  assert.equal(harness.active(), true, 'the new combination does')
  assert.deepEqual(calls, { parsed: afterWrite, matched: 0 }, 'and the keydowns still parsed nothing')
})
