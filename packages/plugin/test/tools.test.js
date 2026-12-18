/**
 * The `annotate_*` tools against a real store and a real bridge: what they
 * write, and what they tell the browser about it.
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'

import { createBridge } from '../src/bridge.js'
import { AnnotationStore } from '../src/store.js'
import { createTools } from '../src/tools.js'

const silent = { debug() {}, info() {}, warn() {} }

/** @type {string} */
let root

before(async () => {
  root = await mkdtemp(join(tmpdir(), 'dsh-anno-tools-'))
})

after(async () => {
  await rm(root, { recursive: true, force: true })
})

/** @param {string} name @param {Record<string, any>} [overrides] */
function record(name, overrides = {}) {
  return {
    id: `an-20261118-${name}`,
    url: `https://example.com/${name}`,
    title: name,
    anchor: {
      kind: 'element',
      selectors: { cssPath: `#${name}` },
      fingerprint: { tag: 'div' },
      rect: { x: 1, y: 2, w: 3, h: 4 },
    },
    comment: `comment ${name}`,
    routing: { source: 'user' },
    state: 'open',
    createdAt: '2026-11-18T00:00:00.000Z',
    updatedAt: '2026-11-18T00:00:00.000Z',
    ...overrides,
  }
}

/**
 * A store, a bridge that is never attached (its broadcast still reaches the
 * `onBroadcast` subscriber), the tools over both, and every frame the tools
 * sent.
 * @param {string} name
 */
async function fixture(name) {
  const dir = join(root, name)
  const store = await new AnnotationStore({ dir, logger: silent }).load()
  /** @type {any[]} */
  const frames = []
  const bridge = createBridge({
    store,
    token: 'tools-test-token',
    logger: silent,
    onBroadcast: (frame) => frames.push(frame),
  })
  const tools = new Map(createTools({ store, bridge }).map((tool) => [tool.name, tool]))
  /** @param {string} name */
  const tool = (name) => {
    const found = tools.get(name)
    assert.notEqual(found, undefined, `tool ${name} is registered`)
    return found
  }
  return { dir, store, bridge, tool, frames }
}

test('tool broadcasts never carry the host-only attachment reference', async () => {
  const { store, tool, frames } = await fixture('wire')
  const ref = { attachmentId: 'sha256:abc', mediaType: 'image/png', bytes: 12 }
  await store.put(record('aaaa11', { host: { image: ref } }))
  await store.put(record('bbbb22', { host: { image: ref }, state: 'resolved' }))
  await store.put(record('cccc33', { host: { image: ref } }))
  await store.put(record('dddd44', { host: { image: ref }, state: 'resolved' }))

  const resolved = await tool('annotate_resolve').execute({ id: 'an-20261118-aaaa11', note: 'done' })
  assert.equal(resolved.ok, true)
  const deleted = await tool('annotate_delete').execute({ ids: ['an-20261118-bbbb22'] })
  assert.deepEqual(deleted.deleted, ['an-20261118-bbbb22'])
  const cleared = await tool('annotate_clear').execute({ status: 'resolved' })
  // aaaa11 was resolved by the tool above, dddd44 was stored resolved.
  assert.equal(cleared.removed, 2)

  const events = frames.filter((frame) => frame.t === 'anno.event')
  assert.deepEqual(
    events.map((event) => [event.type, event.record.id]),
    [
      ['updated', 'an-20261118-aaaa11'],
      ['deleted', 'an-20261118-bbbb22'],
      ['deleted', 'an-20261118-aaaa11'],
      ['deleted', 'an-20261118-dddd44'],
    ],
  )
  for (const event of events) {
    assert.equal('host' in event.record, false, `${event.type} for ${event.record.id} leaked the host field`)
  }
  // The model still gets the attachment: annotate_get is the one reader the
  // reference is meant for, and it is not a broadcast.
  const got = await tool('annotate_get').execute({ id: 'an-20261118-cccc33' })
  assert.equal(got.record.host.imageId, 'sha256:abc')
})
