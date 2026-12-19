/**
 * What the Client half wires up when DSH applies it.
 *
 * `apply` is where the plugin meets the page: the chip rule, the two slot
 * seats, the one event stream, and the follow that opens a Session the Host
 * just created for something the user marked. These tests drive it with a
 * fake `ctx` and a fake `EventSource`, without React.
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { loadClient, plain, tracedDocument } from './client-harness.js'

/** A fake `EventSource`: one instance per page stream, driven by the test. */
function eventSources() {
  const sources = []
  return {
    sources,
    Source: class {
      constructor(url) {
        this.url = url
        this.onmessage = null
        this.onopen = null
        this.onerror = null
        this.closed = false
        sources.push(this)
      }
      close() {
        this.closed = true
      }
    },
  }
}

/**
 * The slice of the Cordis context `apply` touches, recording what it
 * registers. `services` is read per call, like the real `ctx.get`.
 */
function fakeCtx({ services = {} } = {}) {
  const disposers = []
  const userTextRules = []
  const seats = []
  return {
    disposers,
    userTextRules,
    seats,
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
    },
    get(name) {
      return services[name]
    },
    uiConversation: {
      userText: {
        register: (rule) => userTextRules.push(rule),
      },
    },
    slots: {
      inject(_name, factory) {
        for (const entry of factory()) void entry
      },
      register(options, component) {
        seats.push({ options, component })
      },
    },
  }
}

/** Apply the plugin on a plain web page (`http:`) with a page stream, and hand back the handles. */
async function applyPlugin(services = {}) {
  const traced = tracedDocument()
  const stream = eventSources()
  const window = { EventSource: stream.Source }
  const plugin = await loadClient({ protocol: 'http:', document: traced.document, window })
  const ctx = fakeCtx({ services })
  plugin.apply(ctx)
  const dispose = () => {
    for (const dispose of ctx.disposers.reverse()) dispose()
  }
  return { ctx, stream, traced, window, dispose }
}

test('apply registers the chip rule, the two seats, and one stream — and leaves no context on the page', async () => {
  const { ctx, stream, window, dispose } = await applyPlugin()

  assert.deepEqual(plain(ctx.userTextRules.map((rule) => rule.id)), ['anno'], 'the user-text rule is registered once')
  assert.deepEqual(
    plain(ctx.seats.map((seat) => seat.options.name)),
    ['conversation.user.text.node', 'conversation.input.dock'],
    'the chip renderer and the queue dock each take their seat',
  )
  assert.equal(stream.sources.length, 1, 'one event stream per page')
  assert.equal(stream.sources[0].url, '/ext/anno/events')
  assert.equal(
    window.__DSH_ANNO_CONTEXT__,
    undefined,
    'the context stays inside the plugin; nothing is published on the page',
  )

  dispose()
  assert.equal(stream.sources[0].closed, true, 'the stream is closed with the plugin')
})

test('a created-session nudge opens the Session through uiWorkspace', async () => {
  const opened = []
  const { stream, traced, dispose } = await applyPlugin({
    uiWorkspace: { openSession: (id) => opened.push(id) },
  })

  stream.sources[0].onmessage({ data: JSON.stringify({ t: 'session', sessionId: 's-9' }) })
  assert.deepEqual(opened, ['s-9'], "the workspace browser's own verb is what the page switches with")
  assert.equal(traced.trace(), 'session-nav')
  dispose()
})

test('a uiWorkspace service that arrives late is found at the next nudge', async () => {
  const opened = []
  const services = {}
  const { stream, traced, dispose } = await applyPlugin(services)

  stream.sources[0].onmessage({ data: JSON.stringify({ t: 'session', sessionId: 's-1' }) })
  assert.deepEqual(opened, [], 'nothing to navigate with yet')
  assert.equal(traced.trace(), 'session-nav-unavailable')

  services.uiWorkspace = { openSession: (id) => opened.push(id) }
  stream.sources[0].onmessage({ data: JSON.stringify({ t: 'session', sessionId: 's-2' }) })
  assert.deepEqual(opened, ['s-2'], 'the service is read per event, not captured at apply')
  dispose()
})
