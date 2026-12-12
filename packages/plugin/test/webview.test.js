import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import vm from 'node:vm'

import { createBridge } from '../src/bridge.js'
import { createFocusStore, focusedSession } from '../src/focus.js'
import { describeAnchor, formatAnnoMention } from '../src/protocol.js'
import { createMentionQueue } from '../src/queue.js'
import { AnnotationStore } from '../src/store.js'
import {
  GUEST_ALLOWED_TYPES,
  WEBVIEW_BUNDLE_PATH,
  createWebviewRpcHandler,
  defaultBundleLoader,
} from '../src/webview.js'

const VALID_TOKEN = 'b'.repeat(64)
const PLUGIN_ROOT = dirname(dirname(fileURLToPath(import.meta.url)))

function sampleElementRecord(overrides = {}) {
  return {
    url: 'https://example.com/dashboard',
    title: 'Dashboard',
    anchor: {
      kind: 'element',
      selectors: { cssPath: 'button#deploy' },
      fingerprint: { tag: 'button', id: 'deploy', textExcerpt: 'Deploy' },
      rect: { x: 10, y: 20, w: 80, h: 32 },
    },
    comment: '',
    routing: { source: 'user', label: '批注 · <button> Deploy' },
    ...overrides,
  }
}

function createFakeWebServer() {
  const routes = new Map()
  return {
    routes,
    register(route) {
      routes.set(route.path, route)
      return () => routes.delete(route.path)
    },
  }
}

function invokeRoute(route, { method = 'GET', headers = {}, body = '' } = {}) {
  return new Promise((resolve) => {
    const req = new EventEmitter()
    req.method = method
    req.headers = headers
    req.url = route.path

    let status = 200
    let resHeaders = {}
    const chunks = []
    const res = {
      writeHead(code, hdrs) {
        status = code
        resHeaders = hdrs || {}
      },
      end(chunk) {
        if (chunk !== undefined) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)))
        resolve({ status, headers: resHeaders, text: Buffer.concat(chunks).toString('utf8') })
      },
    }

    route.handler(req, res)
    if (body !== '') req.emit('data', Buffer.from(body))
    req.emit('end')
  })
}

function loadClientModule({ protocol = 'dsh-app:', userAgent = 'Mozilla/5.0', vars = {}, darkAttr = false } = {}) {
  let loaded = null
  const sandbox = {
    window: {
      location: { protocol, origin: `${protocol}//app` },
      navigator: { userAgent },
      __ModuleLoader__: {
        load(mod) {
          loaded = mod.factory(() => ({ createElement: () => ({}) }))
        },
      },
      getComputedStyle: () => ({
        getPropertyValue: (name) => vars[name] || '',
      }),
    },
    document: {
      documentElement: {},
      body: {
        hasAttribute: (attr) => attr === 'data-ds-dark-theme' && darkAttr,
      },
    },
    console,
    setTimeout: (fn, ms) => {
      const t = setTimeout(fn, ms)
      t.unref?.()
      return t
    },
    clearTimeout,
    setInterval,
    clearInterval,
    Buffer,
  }
  return readFile(new URL('../client.js', import.meta.url), 'utf8').then((clientSource) => {
    vm.runInNewContext(clientSource, sandbox)
    return loaded
  })
}

function createFakeDomContext() {
  class FakeElement {
    constructor(tag) {
      this.tagName = String(tag).toUpperCase()
      this.nodeType = 1
      this.id = ''
      this.className = ''
      this.textContent = ''
      this.title = ''
      this.type = ''
      this.value = ''
      this.disabled = false
      this.dataset = {}
      const styleProps = new Map()
      this.style = {
        setProperty(k, v) {
          styleProps.set(k, String(v))
        },
        getPropertyValue(k) {
          return styleProps.get(k) || ''
        },
        removeProperty(k) {
          styleProps.delete(k)
        },
      }
      this.children = []
      this.attributes = new Map()
      this.listeners = new Map()
      this.shadowRoot = null
    }
    attachShadow() {
      this.shadowRoot = new FakeElement('shadow-root')
      return this.shadowRoot
    }
    append(...nodes) {
      for (const node of nodes) {
        if (node && typeof node === 'object') node.parentNode = this
        this.children.push(node)
      }
    }
    appendChild(node) {
      if (node && typeof node === 'object') node.parentNode = this
      this.children.push(node)
      return node
    }
    insertBefore(node) {
      if (node && typeof node === 'object') node.parentNode = this
      this.children.push(node)
      return node
    }
    removeChild(node) {
      const idx = this.children.indexOf(node)
      if (idx >= 0) this.children.splice(idx, 1)
      if (node && typeof node === 'object') node.parentNode = null
      return node
    }
    remove() {
      if (this.parentNode && typeof this.parentNode.removeChild === 'function') {
        this.parentNode.removeChild(this)
      }
    }
    focus() {}
    setAttribute(k, v) {
      this.attributes.set(k, String(v))
    }
    getAttribute(k) {
      return this.attributes.get(k) ?? null
    }
    removeAttribute(k) {
      this.attributes.delete(k)
    }
    hasAttribute(k) {
      return this.attributes.has(k)
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, [])
      this.listeners.get(type).push(fn)
    }
    removeEventListener() {}
    querySelectorAll() {
      return []
    }
    querySelector() {
      return null
    }
    getBoundingClientRect() {
      return { left: 0, top: 0, right: 100, bottom: 20, width: 100, height: 20 }
    }
  }

  const body = new FakeElement('body')
  const documentElement = new FakeElement('html')
  const doc = {
    readyState: 'complete',
    contentType: 'text/html',
    title: 'Test Page',
    body,
    documentElement,
    createElement: (tag) => new FakeElement(tag),
    getElementById: () => null,
    addEventListener() {},
    removeEventListener() {},
    querySelectorAll: () => [],
    elementsFromPoint: () => [],
  }

  const sandbox = {
    document: doc,
    location: { href: 'https://example.com/app', protocol: 'https:', origin: 'https://example.com' },
    navigator: { language: 'zh-CN' },
    history: { pushState() {}, replaceState() {} },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
    Element: FakeElement,
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    setTimeout: (fn, ms) => {
      const t = setTimeout(fn, ms)
      t.unref?.()
      return t
    },
    clearTimeout,
    getSelection: () => null,
    scrollX: 0,
    scrollY: 0,
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
  }
  sandbox.globalThis = sandbox
  sandbox.window = sandbox
  return vm.createContext(sandbox)
}

test('defaultBundleLoader works from a standalone npm-installed package layout without sibling packages', async () => {
  const isolatedRoot = await mkdtemp(join(tmpdir(), 'dsh-marker-installed-'))
  try {
    const pkgDir = join(isolatedRoot, 'node_modules', 'dsh-marker')
    await mkdir(pkgDir, { recursive: true })
    const pkgJson = JSON.parse(await readFile(join(PLUGIN_ROOT, 'package.json'), 'utf8'))
    await cp(join(PLUGIN_ROOT, 'package.json'), join(pkgDir, 'package.json'))
    // Copy ONLY entries declared in package.json `files` (no packages/extension, no injector).
    for (const entry of pkgJson.files) {
      if (entry.includes('*')) continue
      await cp(join(PLUGIN_ROOT, entry), join(pkgDir, entry), { recursive: true })
    }

    const isolatedWebview = await import(pathToFileURL(join(pkgDir, 'src', 'webview.js')).href)
    const webServer = createFakeWebServer()
    const dispose = isolatedWebview.registerWebviewRoutes(webServer, {
      bridge: { queryRecords: () => [] },
    })

    const bundleRoute = webServer.routes.get(WEBVIEW_BUNDLE_PATH)
    const res = await invokeRoute(bundleRoute, { method: 'GET', headers: { 'sec-fetch-site': 'same-origin' } })
    assert.equal(res.status, 200)
    assert.match(res.headers['content-type'], /application\/javascript/)
    assert.ok(res.text.includes('GENERATED FILE'))
    // Extension default palette must stay intact (not overwritten with DSH charcoal).
    assert.ok(res.text.includes('--chrome-solid: #111827;'))
    assert.ok(res.text.includes('--hud-top: 12px;'))

    // Boot the served bundle in an extension-less VM with the nonce guest bootstrap.
    const client = await loadClientModule()
    const nonce = 'nonce-test-1234567890'
    const hostKey = `__dsh_anno_h_${nonce}`
    const ctx = createFakeDomContext()
    vm.runInContext(`${client.createGuestBootstrapScript(nonce, hostKey)}${res.text}`, ctx)

    assert.equal(ctx.__DSH_ANNO__.booted, true)
    // Security: global __DSH_ANNO_BRIDGE__ must be removed immediately after boot.
    assert.equal(ctx.__DSH_ANNO_BRIDGE__, undefined)
    // Security: random hostKey must be non-enumerable and reject wrong nonces.
    assert.equal(Object.keys(ctx).includes(hostKey), false)
    assert.deepEqual(JSON.parse(JSON.stringify(ctx[hostKey].drain('wrong-nonce'))), [])

    const drained = JSON.parse(JSON.stringify(ctx[hostKey].drain(nonce)))
    assert.equal(drained.length, 1)
    assert.equal(drained[0].message.type, 'anno.content.ready')
    assert.equal(ctx[hostKey].resolve('wrong-nonce', drained[0].id, { ok: true }), false)
    assert.equal(ctx[hostKey].resolve(nonce, drained[0].id, { ok: true, records: [] }), true)

    dispose()
  } finally {
    await rm(isolatedRoot, { recursive: true, force: true })
  }
})

test('webview RPC enforces guest allowlist, URL binding, and session-routing strip while allowing host surface', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-webview-sec-'))
  try {
    const store = new AnnotationStore({ dir })
    await store.load()
    const queue = createMentionQueue({ dir })
    await queue.load()
    const focus = createFocusStore({ dir })
    await focus.load()
    await focus.set('session-focused-1')

    const bridge = createBridge({
      store,
      token: VALID_TOKEN,
      hasExternalClients: () => true,
      onCreated: async (record) => {
        const sessionId = record.routing?.sessionId || focusedSession(focus)
        if (!sessionId) return
        const label = record.routing?.label || describeAnchor(record)
        const mention = formatAnnoMention({ id: record.id, label })
        await queue.enqueue({ id: record.id, sessionId, mention, label })
      },
    })

    const catalog = {
      async list() {
        return {
          items: [{ id: 'session-focused-1', title: 'Current', updatedAt: 200, running: false, blank: false }],
          total: 1,
          truncated: false,
        }
      },
    }
    const provisioner = {
      async listWorkspaces() {
        return [{ id: 'ws-1', title: 'dsh-annotate', path: '/tmp/dsh-annotate' }]
      },
      async createSession(req) {
        return { sessionId: `created-${req.mode}`, workspace: null }
      },
    }
    const dirBrowser = {
      async list() {
        return { path: '/tmp', entries: [] }
      },
    }

    const rpc = createWebviewRpcHandler({ bridge, catalog, provisioner, dirBrowser, focus })

    // Privileged RPCs MUST be rejected on guest surface (and when surface is omitted).
    for (const forbidden of [
      { type: 'anno.sessions' },
      { type: 'anno.sessions', surface: 'guest' },
      { type: 'anno.session.create', surface: 'guest', mode: 'default' },
      { type: 'anno.fs.dirs', surface: 'guest', path: '/etc' },
      { type: 'anno.mutate', surface: 'guest', id: 'an-20261212-000001', action: 'delete' },
      { type: 'anno.picks', surface: 'guest' },
    ]) {
      const reply = await rpc(forbidden)
      assert.equal(reply.ok, false, `expected ${forbidden.type} to be rejected on guest surface`)
      assert.match(reply.error, /Forbidden/)
    }

    // Guest submit with spoofed URL is rejected.
    const spoofed = await rpc({
      type: 'anno.submit',
      surface: 'guest',
      guestUrl: 'https://evil.example/phish',
      record: sampleElementRecord({ url: 'https://victim.example/bank' }),
    })
    assert.equal(spoofed.ok, false)
    assert.match(spoofed.error, /does not match/)

    // Guest submit on matching URL succeeds, strips untrusted routing.sessionId, and routes to focused session.
    const guestSubmit = await rpc({
      type: 'anno.submit',
      surface: 'guest',
      guestUrl: 'https://example.com/dashboard?tab=1',
      record: sampleElementRecord({
        routing: { source: 'user', sessionId: 'session-hijack-999', label: 'guest mark' },
      }),
    })
    assert.equal(guestSubmit.ok, true)
    assert.equal(guestSubmit.record.routing.sessionId, undefined)
    assert.equal(queue.list('session-hijack-999').length, 0)
    assert.equal(queue.list('session-focused-1').length, 1)

    // Guest query is bound to guestUrl even if message.url asks for another document.
    const guestQuery = await rpc({
      type: 'anno.query',
      surface: 'guest',
      guestUrl: 'https://other.example/page',
      url: 'https://example.com/dashboard',
    })
    assert.equal(guestQuery.ok, true)
    assert.equal(guestQuery.records.length, 0)

    // Trusted host surface CAN access sessions, dirs, mutate, session.create, and picks.
    assert.equal((await rpc({ type: 'anno.sessions', surface: 'host' })).ok, true)
    assert.equal((await rpc({ type: 'anno.fs.dirs', surface: 'host', path: '/tmp' })).ok, true)
    assert.equal((await rpc({ type: 'anno.session.create', surface: 'host', mode: 'default' })).ok, true)
    assert.equal(
      (await rpc({ type: 'anno.mutate', surface: 'host', id: guestSubmit.record.id, action: 'delete' })).ok,
      true,
    )
    assert.equal(GUEST_ALLOWED_TYPES.has('anno.fs.dirs'), false)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('D24 nudge + pull: bridge.activePicks and coordinator forwardHostEvent pull picks without SSE payloads', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-webview-d24-'))
  try {
    const store = new AnnotationStore({ dir })
    await store.load()
    const nudges = []
    const bridge = createBridge({
      store,
      token: VALID_TOKEN,
      hasExternalClients: () => true,
      onBroadcast: (frame) => {
        if (frame?.t === 'anno.event') nudges.push({ t: 'anno.nudge', seq: frame.seq })
        else if (frame?.t === 'pick.request') nudges.push({ t: 'pick.nudge', pickId: frame.pickId })
        else if (frame?.t === 'pick.cancel') nudges.push({ t: 'pick.nudge', pickId: frame.pickId, cancelled: true })
      },
    })

    const rpc = createWebviewRpcHandler({ bridge })
    const pickPromise = bridge.requestPick({ mode: 'element', prompt: 'Pick save button', timeoutMs: 5_000 })
    assert.equal(nudges.length, 1)
    assert.deepEqual(Object.keys(nudges[0]).sort(), ['pickId', 't'])

    const client = await loadClientModule()
    const coordinator = client.createSurfaceCoordinator({
      sendRpc: (msg, meta) => rpc({ ...msg, surface: meta?.surface }),
    })
    const hostInbox = []
    const guestInbox = []
    coordinator.registerSurface({ id: 'host', isHost: true, receive: (m) => hostInbox.push(m) })
    coordinator.registerSurface({ id: 'guest-1', isHost: false, receive: (m) => guestInbox.push(m) })
    hostInbox.length = 0
    guestInbox.length = 0

    // anno.nudge -> surfaces receive lightweight anno.refresh to pull their own URL
    coordinator.forwardHostEvent({ t: 'anno.nudge', seq: 1 })
    assert.ok(hostInbox.some((m) => m.type === 'anno.refresh'))
    assert.ok(guestInbox.some((m) => m.type === 'anno.refresh'))

    // pick.nudge -> coordinator pulls active picks via host RPC and fans out anno.pick.request
    coordinator.forwardHostEvent(nudges[0])
    await new Promise((r) => setTimeout(r, 10))
    const pickReq = guestInbox.find((m) => m.type === 'anno.pick.request')
    assert.ok(pickReq)
    assert.equal(pickReq.prompt, 'Pick save button')

    // Guest submits pick result through restricted guest surface
    const reply = await rpc({
      type: 'anno.pick.result',
      surface: 'guest',
      pickId: pickReq.pickId,
      ok: true,
      record: sampleElementRecord(),
    })
    assert.equal(reply.ok, true)
    const settled = await pickPromise
    assert.equal(settled.ok, true)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('captureWebviewTargetImage captures PNG base64 via webview.capturePage and degrades gracefully on failure', async () => {
  const client = await loadClientModule()
  let seenRect = null
  const shotFromDataUrl = await client.captureWebviewTargetImage(
    {
      capturePage: async (rect) => {
        seenRect = rect
        return {
          isEmpty: () => false,
          toDataURL: () => 'data:image/png;base64,iVBORw0KGgo=',
        }
      },
    },
    { x: 10.4, y: 20.6, w: 120.2, h: 40.8 },
  )
  assert.deepEqual(JSON.parse(JSON.stringify(seenRect)), { x: 10, y: 21, width: 120, height: 41 })
  assert.deepEqual(JSON.parse(JSON.stringify(shotFromDataUrl)), {
    targetImageB64: 'iVBORw0KGgo=',
    targetImageMime: 'image/png',
  })

  const shotFromPng = await client.captureWebviewTargetImage(
    {
      capturePage: async () => ({
        toPNG: () => Uint8Array.from([137, 80, 78, 71]),
      }),
    },
    { x: 0, y: 0, w: 10, h: 10 },
  )
  assert.equal(shotFromPng.targetImageB64, Buffer.from([137, 80, 78, 71]).toString('base64'))

  const failed = await client.captureWebviewTargetImage(
    {
      capturePage: async () => {
        throw new Error('capture unavailable')
      },
    },
    { x: 0, y: 0, w: 10, h: 10 },
  )
  assert.equal(failed, null)
})

test('client isDshDesktopHost only matches dsh-app:// and readHostThemeTokens maps --dsw-* and charcoal fallback', async () => {
  const desktop = await loadClientModule({ protocol: 'dsh-app:', userAgent: 'Mozilla/5.0' })
  assert.equal(desktop.isDshDesktopHost(), true)
  // On DSH Desktop without --dsw-* tokens, falls back to DSH neutral charcoal.
  assert.equal(desktop.readHostThemeTokens()['--chrome-solid'], '#18181b')

  // Regular Electron or web browser is NOT treated as DSH Desktop host.
  const otherElectron = await loadClientModule({
    protocol: 'http:',
    userAgent: 'Mozilla/5.0 Electron/33.0.0 Chrome/130.0',
  })
  assert.equal(otherElectron.isDshDesktopHost(), false)
  assert.deepEqual(JSON.parse(JSON.stringify(otherElectron.readHostThemeTokens())), {})

  const themed = await loadClientModule({
    protocol: 'dsh-app:',
    vars: {
      '--dsw-alias-bg-layer-1': '#ffffff',
      '--dsw-alias-bg-module-platform': '#f7f7f8',
      '--dsw-alias-label-primary': '#222222',
      '--dsw-alias-button-primary-fill': '#4d6bfe',
    },
    darkAttr: false,
  })
  const lightTokens = themed.readHostThemeTokens()
  assert.equal(lightTokens['--chrome-solid'], '#ffffff')
  assert.equal(lightTokens['--panel'], '#f7f7f8')
  assert.equal(lightTokens['--ink'], '#222222')
  assert.equal(lightTokens['--accent'], '#4d6bfe')
})

test('client createSurfaceCoordinator unifies numbering, composer mutex, mode sync, navigation reset, and blocks guest privilege escalation', async () => {
  const loaded = await loadClientModule()
  const rpcCalls = []
  const coordinator = loaded.createSurfaceCoordinator({
    sendRpc: async (msg, meta) => {
      rpcCalls.push({ msg, meta })
      return { ok: true }
    },
    readThemeTokens: () => ({ '--chrome-solid': '#18181b' }),
    readHostHudOffset: () => ({ '--hud-top': '48px', '--pick-top': '94px' }),
  })

  const hostInbox = []
  const guest1Inbox = []
  const guest2Inbox = []
  coordinator.registerSurface({ id: 'host', isHost: true, receive: (m) => hostInbox.push(m) })
  coordinator.registerSurface({ id: 'guest-1', isHost: false, receive: (m) => guest1Inbox.push(m) })
  coordinator.registerSurface({ id: 'guest-2', isHost: false, receive: (m) => guest2Inbox.push(m) })

  const hostTheme = hostInbox.find((m) => m.type === 'anno.theme')
  const guestTheme = guest1Inbox.find((m) => m.type === 'anno.theme')
  assert.equal(hostTheme.tokens['--hud-top'], '48px')
  assert.equal(guestTheme.tokens['--hud-top'], undefined)
  assert.ok(guest1Inbox.some((m) => m.type === 'anno.surface' && m.suppressHud === true))

  // Guest cannot invoke forbidden RPCs or bulk-clear fan-out through the coordinator.
  const deniedDirs = await coordinator.handleOutbound('guest-1', { type: 'anno.fs.dirs', path: '/' })
  assert.equal(deniedDirs.ok, false)
  const deniedClear = await coordinator.handleOutbound('guest-1', { type: 'anno.clear.request', kind: 'all' })
  assert.equal(deniedClear.ok, false)
  assert.equal(rpcCalls.length, 0)

  // Global numbering merges host + guest records sorted by createdAt.
  hostInbox.length = 0
  guest1Inbox.length = 0
  await coordinator.handleOutbound('host', {
    type: 'anno.counts.changed',
    total: 2,
    resolved: 1,
    records: [
      { id: 'an-1', createdAt: '2026-12-11T00:00:01Z' },
      { id: 'an-3', createdAt: '2026-12-11T00:00:03Z' },
    ],
  })
  await coordinator.handleOutbound('guest-1', {
    type: 'anno.counts.changed',
    total: 1,
    resolved: 0,
    records: [{ id: 'an-2', createdAt: '2026-12-11T00:00:02Z' }],
  })
  const plain = (v) => JSON.parse(JSON.stringify(v))
  assert.deepEqual(plain(coordinator.getState().indexMap), { 'an-1': 1, 'an-2': 2, 'an-3': 3 })

  // Composer mutex: opening composer on guest-1 closes host and guest-2.
  hostInbox.length = 0
  guest1Inbox.length = 0
  guest2Inbox.length = 0
  await coordinator.handleOutbound('guest-1', { type: 'anno.composer.opened' })
  assert.ok(hostInbox.some((m) => m.type === 'anno.composer.close'))
  assert.ok(guest2Inbox.some((m) => m.type === 'anno.composer.close'))
  assert.equal(guest1Inbox.length, 0)

  // Mode sync & host clear fan-out.
  await coordinator.handleOutbound('host', { type: 'anno.mode.changed', active: true })
  assert.equal(coordinator.getState().active, true)
  assert.ok(guest1Inbox.some((m) => m.type === 'anno.activate' && m.source === 'sync'))

  await coordinator.handleOutbound('host', { type: 'anno.clear.request', kind: 'all' })
  assert.ok(guest1Inbox.some((m) => m.type === 'anno.clear' && m.kind === 'all'))
  assert.ok(guest2Inbox.some((m) => m.type === 'anno.clear' && m.kind === 'all'))

  // Navigation reset: anno.content.ready drops stale guest-1 counts immediately.
  await coordinator.handleOutbound(
    'guest-1',
    { type: 'anno.content.ready', url: 'https://new.example.com/' },
    { guestUrl: 'https://new.example.com/' },
  )
  assert.deepEqual(plain(coordinator.getState().indexMap), { 'an-1': 1, 'an-3': 2 })
  assert.equal(rpcCalls.length, 1)
  assert.equal(rpcCalls[0].meta.surface, 'guest')
  assert.equal(rpcCalls[0].meta.guestUrl, 'https://new.example.com/')

  coordinator.dispose()
})

test('embedded guest bundle right-click shows dual entries, yields to editable/<webview>, and quick-sends element', async () => {
  const client = await loadClientModule()
  const bundle = await defaultBundleLoader()
  const nonce = 'nonce-ctx-test'
  const hostKey = `__dsh_anno_h_${nonce}`

  const ctx = createFakeDomContext()
  const windowListeners = new Map()
  ctx.addEventListener = (type, fn) => {
    if (!windowListeners.has(type)) windowListeners.set(type, [])
    windowListeners.get(type).push(fn)
  }
  ctx.removeEventListener = () => {}

  const button = ctx.document.createElement('button')
  button.id = 'save-btn'
  button.textContent = '保存设置'
  button.ownerDocument = ctx.document
  ctx.document.body.ownerDocument = ctx.document
  button.parentElement = ctx.document.body
  button.parentNode = ctx.document.body
  button.attributes.set('id', 'save-btn')
  button.getAttribute = (k) => (k === 'id' ? 'save-btn' : null)
  button.closest = () => null
  button.matches = () => false
  const input = ctx.document.createElement('input')
  input.type = 'text'
  input.ownerDocument = ctx.document
  input.parentElement = ctx.document.body
  input.parentNode = ctx.document.body
  const webviewEl = ctx.document.createElement('webview')
  ctx.document.body.appendChild(button)
  ctx.document.body.appendChild(input)
  ctx.document.body.appendChild(webviewEl)
  ctx.document.elementsFromPoint = (x) => (x === 99 ? [webviewEl, ctx.document.body] : [button, ctx.document.body])
  ctx.document.querySelectorAll = (sel) => (sel === '#save-btn' ? [button] : [])
  ctx.getComputedStyle = () => ({ display: 'inline-block', visibility: 'visible', opacity: '1' })

  vm.runInContext(`${client.createGuestBootstrapScript(nonce, hostKey)}${bundle}`, ctx)
  const ready = ctx[hostKey].drain(nonce)
  ctx[hostKey].resolve(nonce, ready[0].id, { ok: true, records: [], status: { connection: 'connected' } })

  const host = ctx.document.documentElement.children.find((el) => el.id === 'dsh-anno-root')
  const menu = host.shadowRoot.children.find((el) => el.className === 'ctx-menu')
  const fireCtx = (ev) => {
    for (const fn of windowListeners.get('contextmenu') || []) fn(ev)
  }

  // Yields to editable input and <webview>.
  let prevented = false
  fireCtx({
    target: input,
    clientX: 10,
    clientY: 10,
    defaultPrevented: false,
    preventDefault() {
      prevented = true
    },
    stopPropagation() {},
  })
  assert.equal(prevented, false)
  assert.equal(menu.hasAttribute('f-hidden'), true)
  assert.equal(ctx.__DSH_ANNO__.anchor.meaningfulAt(99, 10), null)

  // Opens on normal button with dual entries and quick-sends element.
  fireCtx({
    target: button,
    clientX: 40,
    clientY: 20,
    defaultPrevented: false,
    preventDefault() {
      prevented = true
    },
    stopPropagation() {},
  })
  assert.equal(prevented, true)
  assert.equal(menu.hasAttribute('f-hidden'), false)
  const labels = menu.children.filter((el) => el.className === 'ctx-menu-item').map((el) => el.textContent)
  assert.equal(labels[0], '进入标注模式')
  assert.match(labels[1], /^发送元素 <button> 保存设置$/)

  const sendBtn = menu.children.find((el) => el.dataset?.action === 'send-element')
  for (const fn of sendBtn.listeners.get('click') || []) fn({ preventDefault() {}, stopPropagation() {} })
  const out = JSON.parse(JSON.stringify(ctx[hostKey].drain(nonce)))
  assert.equal(out.length, 1)
  assert.equal(out[0].message.type, 'anno.submit')
  assert.equal(out[0].message.record.anchor.kind, 'element')
})
