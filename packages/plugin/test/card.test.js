/**
 * The chip's hover card, as the page reads and words it.
 *
 * A card is asked for once and then answered from memory, because a record
 * never changes underneath a transcript — but a *failed* read is not a fact
 * about the record, and must not be remembered as one. Every word of the
 * card's own comes from the locale registry: the chip is rendered here with
 * just enough fake React to walk its element tree and check which keys it
 * asked for.
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { fakeLocale, loadClient, plain, tracedDocument } from './client-harness.js'

/** Enough of React for one synchronous render: elements are plain records, hooks never re-run. */
const fakeReact = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {},
}

/** The product's hover card, reduced to the content it would portal. */
const fakePrimitives = { HoverCard: (props) => props.content }

/**
 * Call every function component down to host elements, then gather the text.
 * @param {any} element
 */
function renderText(element) {
  let node = element
  while (typeof node?.type === 'function') node = node.type(node.props)
  const walk = (value) =>
    value === null || value === undefined || value === false
      ? ''
      : typeof value === 'object'
        ? value.children.map(walk).join(' ')
        : String(value)
  return walk(node).replace(/\s+/gu, ' ').trim()
}

/** A `t` that answers with its own key, so the test can see which key was asked. */
function recordingT() {
  const asked = []
  const t = (key, params) => {
    asked.push([key, params])
    return params === undefined ? `<${key}>` : `<${key} ${JSON.stringify(params)}>`
  }
  return { t, asked, keys: () => asked.map(([key]) => key) }
}

/** Load the Client half with the fake React and hover card, apply it, and hand back the chip's component. */
async function loadChip({ fetch: fetchImpl } = {}) {
  const traced = tracedDocument()
  const plugin = await loadClient({
    protocol: 'http:',
    document: traced.document,
    modules: { react: fakeReact, '@deepseek-ai/dsh-client-ui-primitives': fakePrimitives },
    ...(fetchImpl ? { fetch: fetchImpl } : {}),
  })
  const ctx = {
    locale: fakeLocale('en'),
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') (ctx.disposers ??= []).push(dispose)
    },
    uiConversation: { userText: { register() {} } },
    slots: {
      inject(_name, factory) {
        for (const entry of factory()) void entry
      },
      register(options, component) {
        ;(ctx.seats ??= []).push({ options, component })
      },
    },
  }
  plugin.apply(ctx)
  const chip = ctx.seats.find((seat) => seat.options.name === 'conversation.user.text.node').component
  return { plugin, chip, locale: ctx.locale }
}

const REGION = {
  id: 'an-20261119-555555',
  url: 'https://example.com/guide?step=2',
  title: '',
  anchor: { kind: 'region', rect: { x: 0, y: 0, w: 120.4, h: 40.6 } },
  comment: '',
  state: 'open',
  createdAt: '2026-11-19T00:00:00Z',
  image: { href: '/ext/anno/image?id=an-20261119-555555', bytes: 2048 },
}

test('the card asks the locale for every word of its own, passing placeholders as params', async () => {
  const host = hostFetch([{ ok: true, status: 200, json: async () => ({ ok: true, item: REGION }) }])
  const { plugin, chip } = await loadChip({ fetch: host.fetch })
  await plugin.readAnnotation(REGION.id)
  const { t, asked, keys } = recordingT()

  const text = renderText(chip({ node: { data: { id: REGION.id, label: '批注' } }, raw: '@[批注](dsh-anno:x)', t }))
  assert.ok(text.includes('<card.loading>') === false, 'a ready record does not show the loading line')
  assert.deepEqual(
    plain(asked),
    [
      ['card.mark.region', { width: 120, height: 41 }],
      ['card.shotAlt', { id: REGION.id }],
      ['card.shot', { size: '2 KB' }],
    ],
    'the mark line, the screenshot alt, and the size caption are the only words of its own',
  )
  assert.ok(text.includes('https://example.com/guide?step=2'), "the record's own facts render as they are")
  assert.deepEqual(
    keys().filter((key) => !key.startsWith('card.')),
    [],
  )
})

test('the loading and failed lines ask the locale too', async () => {
  const { plugin, chip } = await loadChip({ fetch: () => Promise.resolve({ ok: false, status: 503 }) })
  const loading = recordingT()
  renderText(chip({ node: { data: { id: 'an-x', label: '' } }, raw: '@[x](dsh-anno:an-x)', t: loading.t }))
  assert.deepEqual(loading.keys(), ['card.loading'])

  await plugin.readAnnotation('an-x')
  const failed = recordingT()
  const text = renderText(chip({ node: { data: { id: 'an-x', label: '' } }, raw: '@[x](dsh-anno:an-x)', t: failed.t }))
  assert.deepEqual(plain(failed.asked), [['card.failed', { reason: 'Error: HTTP 503' }]])
  assert.ok(text.includes('<card.failed'), 'the failure line is the localized one')
})

test('a chip handed no locale seat reads through the bound registry, in the active locale', async () => {
  const { chip, locale } = await loadChip()
  const node = { data: { id: 'an-x', label: '' } }
  const raw = '@[x](dsh-anno:an-x)'

  locale.active = 'en'
  assert.equal(renderText(chip({ node, raw })), 'Reading annotation…')
  locale.active = 'zh'
  assert.equal(renderText(chip({ node, raw })), '读取批注…', 'the bound function reads the locale at call time')
})
/** A Host answering `item` reads from a script, counting every request. */
function hostFetch(responses) {
  const calls = []
  const fetch = (url) => {
    calls.push(String(url))
    return Promise.resolve(responses[Math.min(calls.length, responses.length) - 1])
  }
  return { fetch, calls }
}

const ITEM = { ok: true, status: 200, json: async () => ({ ok: true, item: { id: 'an-1', url: 'https://a.test/' } }) }
const DOWN = { ok: false, status: 503 }

test('a ready read is answered from memory for the life of the page', async () => {
  const host = hostFetch([ITEM])
  const { readAnnotation } = await loadClient({ fetch: host.fetch })

  assert.equal((await readAnnotation('an-1')).status, 'ready')
  assert.equal((await readAnnotation('an-1')).status, 'ready')
  assert.equal(host.calls.length, 1, 'the second hover never reaches the Host')
})

test('a failed read is retried after thirty seconds instead of staying cached', async () => {
  let clock = 1_000_000
  const host = hostFetch([DOWN, ITEM])
  const { readAnnotation } = await loadClient({ fetch: host.fetch, now: () => clock })

  const first = await readAnnotation('an-1')
  assert.equal(first.status, 'failed')
  assert.equal((await readAnnotation('an-1')).status, 'failed', 'within the TTL the failure is still the answer')
  assert.equal(host.calls.length, 1, 'so a hover and a re-hover share one failed read')

  clock += 30_000
  const healed = await readAnnotation('an-1')
  assert.equal(healed.status, 'ready', 'after the TTL the Host is asked again, and a restarted Host heals')
  assert.equal(host.calls.length, 2)
})
