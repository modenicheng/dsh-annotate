/**
 * The plugin entry against a fake Cordis context: what `apply` registers, and
 * what its shutdown disposer waits for. The webserver is faked at the same
 * seam the bridge test uses (`register` / `registerUpgrade`), so every route
 * is the real one and only the host is missing.
 */

import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { apply } from '../index.js'
import { WEBVIEW_RPC_PATH } from '../src/webview.js'

const PAGE = { 'sec-fetch-site': 'same-origin' }

/** @param {string} name six characters, so ids stay distinguishable */
function record(name = 'aaaa11') {
  return {
    id: `an-20261118-${name}`,
    url: 'https://example.com/docs',
    title: 'Docs',
    anchor: {
      kind: 'element',
      selectors: { cssPath: '#save' },
      fingerprint: { tag: 'button' },
      rect: { x: 1, y: 2, w: 3, h: 4 },
    },
    comment: `comment ${name}`,
    routing: { source: 'user' },
    state: 'open',
    createdAt: '2026-11-18T00:00:00.000Z',
  }
}

/** A throwaway `$DSH_HOME` with one annotation already in the log. */
async function profile() {
  const home = await mkdtemp(join(tmpdir(), 'dsh-anno-index-'))
  await mkdir(join(home, 'annotations'), { recursive: true })
  const event = { op: 'put', ts: '2026-11-18T00:00:00.000Z', seq: 1, id: record().id, data: record() }
  await writeFile(join(home, 'annotations', 'queue.jsonl'), `${JSON.stringify(event)}\n`, 'utf8')
  return home
}

/**
 * Mount the plugin the way Cordis would, with the webserver as the only
 * service present (the connection fence and the session controller stay
 * absent, as in a profile without them) and nothing but the profile directory
 * on disk. Returns everything it registered plus a shutdown that runs the
 * disposers in reverse order. `$DSH_HOME` must already point at the profile.
 * @param {{ attachments?: any, connection?: any, connectionKeys?: string[] }} [options]
 */
async function mount(options = {}) {
  /** @type {{ label: string | undefined, dispose: any }[]} */
  const effects = []
  /** @type {Map<string, any>} */
  const tools = new Map()
  /** @type {Map<string, any>} */
  const routes = new Map()
  /** @type {string[]} */
  const warnings = []
  const connectionKeys = new Set(options.connectionKeys ?? [])
  const logger = {
    debug() {},
    info() {},
    warn: (message) => warnings.push(String(message)),
    error: (message) => warnings.push(String(message)),
  }

  /** Run an effect body now and remember its disposer, as a fiber would. */
  const effect = (execute, label) => {
    const dispose = execute()
    effects.push({ label, dispose })
    return dispose
  }
  const webServer = {
    protocol: 'http:',
    host: '127.0.0.1',
    port: 3080,
    getOrigin: () => 'http://127.0.0.1:3080',
    register: (route) => {
      routes.set(route.path, route)
      return () => routes.delete(route.path)
    },
    registerUpgrade: (route) => {
      routes.set(route.path, route)
      return () => routes.delete(route.path)
    },
  }
  const ctx = {
    logger: () => logger,
    get: (service) => {
      if (service === 'attachments') return options.attachments
      if (service === 'connection' && connectionKeys.has('connection')) return options.connection
      return undefined
    },
    effect,
    inject: (services, callback) => {
      // The webServer context carries `on` too: the extension-route admission
      // registers its `webserver/authorize` listener there (see extgate.js).
      if (services.length === 1 && services[0] === 'webServer') callback({ webServer, effect, on: () => () => {} })
      if (services.length === 2 && services[0] === 'connection' && connectionKeys.has(services[1])) {
        callback({ connection: options.connection })
      }
      return () => {}
    },
    on: () => () => {},
    tools: {
      register: (tool) => {
        tools.set(tool.name, tool)
        return () => {}
      },
    },
  }

  await apply(ctx)
  return {
    tools,
    routes,
    warnings,
    effect: (label) => effects.find((entry) => entry.label === label)?.dispose,
    dispose: async () => {
      for (const entry of effects.reverse()) await entry.dispose?.()
    },
  }
}

/** Point `$DSH_HOME` at a fresh profile for one test and clean it up after. */
async function withProfile(t) {
  const home = await profile()
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  let host
  t.after(async () => {
    await host?.dispose()
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    await rm(home, { recursive: true, force: true })
  })
  return {
    home,
    /** @param {{ attachments?: any }} [options] */
    async mount(options) {
      host = await mount(options)
      return host
    },
  }
}

/** Drive one registered handler with a JSON body, the way the focus test does. */
function call(handler, url, init = {}) {
  return new Promise((resolve) => {
    let status = 0
    const response = {
      writeHead: (code) => {
        status = code
      },
      end: (body) => resolve({ status, body: body === undefined ? undefined : JSON.parse(body) }),
    }
    /** @type {Map<string, Function>} */
    const listeners = new Map()
    const request = {
      method: init.method ?? 'GET',
      url,
      headers: init.headers ?? {},
      on(event, listener) {
        listeners.set(event, listener)
        return request
      },
    }
    handler(request, response)
    if (init.body !== undefined) listeners.get('data')?.(Buffer.from(init.body))
    listeners.get('end')?.()
  })
}

test('shutdown awaits the store flush instead of racing the last appends', async (t) => {
  const { home, mount: mountProfile } = await withProfile(t)
  const host = await mountProfile()
  assert.equal(host.tools.size, 6, 'every annotate_* tool is registered')
  assert.equal(host.routes.has(WEBVIEW_RPC_PATH), true, 'the webserver half is mounted')

  // A write that is still in flight when the profile unloads.
  const writing = host.tools.get('annotate_resolve').execute({ id: record().id, note: 'done' })
  const settled = host.effect('dsh-marker: shutdown')()
  assert.equal(typeof settled?.then, 'function', 'the disposer is awaitable, so Cordis waits for it')
  await settled
  await writing
  const log = await readFile(join(home, 'annotations', 'queue.jsonl'), 'utf8')
  assert.match(log, /"op":"patch"/, 'the in-flight append is on disk once shutdown has resolved')
})

test('an attachment service without saveImage is reported as such, not as a TypeError', async (t) => {
  // `AttachmentStore` declares saveImage and readImage abstract, so nothing
  // guarantees a mounted provider has them; this one only stores files.
  const { mount: mountProfile } = await withProfile(t)
  const host = await mountProfile({ attachments: { saveFile: async () => ({}) } })

  const rpc = host.routes.get(WEBVIEW_RPC_PATH)?.handler
  assert.notEqual(rpc, undefined)
  const reply = await call(rpc, WEBVIEW_RPC_PATH, {
    method: 'POST',
    headers: PAGE,
    body: JSON.stringify({
      surface: 'host',
      type: 'anno.submit',
      record: record('bbbb22'),
      targetImageB64: Buffer.from('not really a png').toString('base64'),
    }),
  })
  assert.equal(reply.status, 200)
  assert.equal(reply.body.ok, true, 'the annotation is kept; only its crop is dropped')
  assert.equal('host' in reply.body.record, false)
  assert.match(host.warnings.join('\n'), /no attachment service is mounted/)
  assert.doesNotMatch(host.warnings.join('\n'), /is not a function/)
})

for (const key of ['connection.authentication', 'connection:authentication']) {
  test(`the page gate binds ${key} for a fence-bearing Connection`, async (t) => {
    const { mount: mountProfile } = await withProfile(t)
    const host = await mountProfile({
      connection: { admit: () => ({ rejection: 401 }) },
      connectionKeys: [key],
    })
    const rpc = host.routes.get(WEBVIEW_RPC_PATH)?.handler
    assert.notEqual(rpc, undefined)

    const reply = await call(rpc, WEBVIEW_RPC_PATH, { method: 'POST', headers: PAGE, body: '{}' })
    assert.equal(reply.status, 401)
    assert.equal(reply.body.error, 'auth')
  })
}
