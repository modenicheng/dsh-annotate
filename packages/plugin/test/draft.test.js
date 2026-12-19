/**
 * Pin what a queued mention becomes inside a composer, and how it gets there.
 *
 * The Client half writes drafts as *documents*, not as text: a mention only
 * turns into a chip because it is carried as a reference span inside the
 * clipboard text. The `composeDraft` tests pin that arithmetic — offsets,
 * ordering, the separator, and the refusals. The delivery tests pin the
 * hand-off around it: one queue read at a time, and a write that refuses to
 * land on a snapshot the editor has already moved past. No browser involved.
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { loadClient, plain, settle } from './client-harness.js'

/** @param {string} id */
function entry(id) {
  const mention = `@[批注 · “${id}”](dsh-anno:${id})`
  return { id, mention, label: `批注 · “${id}”`, createdAt: 0 }
}

/** A composer holding exactly `draft` with no chips. */
function input(draft = '', extra = {}) {
  return { draft, occurrences: [], phase: 'plain', ...extra }
}

/**
 * A composer whose editor and React-committed snapshot are separate, as they
 * are in the product: `setDraft` moves the editor at once, while the `input`
 * a dock receives only catches up when React commits.
 */
function composer() {
  const live = { draft: '', occurrences: [], phase: 'plain', draftRev: 0 }
  const committed = {
    input: { ...live, occurrences: [...live.occurrences] },
    inputActions: null,
  }
  const writes = []
  const actions = {
    captureInsertion: () => ({ start: 0, end: 0, draftRev: live.draftRev }),
    setDraft(document) {
      writes.push(document)
      live.draft = document.text
      live.occurrences = document.references
      live.draftRev += 1
    },
  }
  committed.inputActions = actions
  return {
    live,
    writes,
    snapshot: () => committed,
    /** React commits what the editor holds: the dock's `input` becomes a copy of it. */
    commit() {
      committed.input = { ...live, occurrences: [...live.occurrences] }
    },
  }
}

/** A Host whose queue reads wait for the test to answer them; acknowledgements settle at once. */
function hostFetch() {
  const reads = []
  const acks = []
  const fetch = (url, init = {}) => {
    if (String(url).includes('/queue/ack')) {
      acks.push(JSON.parse(init.body))
      return Promise.resolve({ ok: true })
    }
    return new Promise((resolve) => reads.push(resolve))
  }
  return {
    fetch,
    reads,
    acks,
    /** @param {any[]} items */
    answer: (items) => reads.shift()({ ok: true, json: async () => ({ items }) }),
  }
}

/** A document that keeps the last trace the Client half records on `<html>`. */
function tracedDocument() {
  const attributes = new Map()
  return {
    document: { documentElement: { setAttribute: (name, value) => attributes.set(name, String(value)) } },
    trace: () => attributes.get('data-dsh-anno-trace'),
  }
}

test('a pull already in flight absorbs the next request, and the deferred read lands every chip', async () => {
  const { createQueueDelivery } = await loadClient()
  const first = entry('an-20261119-111111')
  const second = entry('an-20261119-222222')
  const editor = composer()
  const host = hostFetch()
  const delivery = createQueueDelivery({
    sessionId: 's-1',
    snapshot: editor.snapshot,
    hidden: () => false,
    fetch: host.fetch,
  })

  // The mount and the stream's `open` ask within the same tick.
  const asked = Promise.all([delivery.pull(), delivery.pull()])
  assert.equal(host.reads.length, 1, 'one queue read at a time')

  host.answer([first])
  await settle()
  assert.equal(editor.live.draft, first.mention, 'the first chip landed')
  assert.deepEqual(host.acks, [{ ids: [first.id] }])

  // React commits the chip before the deferred read is answered.
  editor.commit()
  assert.equal(host.reads.length, 1, 'the second request became one deferred read')
  host.answer([first, second])
  await settle()
  await asked

  assert.equal(editor.live.draft, `${first.mention}\n${second.mention}`, 'both chips are in the composer')
  assert.deepEqual(
    host.acks,
    [{ ids: [first.id] }, { ids: [first.id, second.id] }],
    'each entry is acknowledged by the read that saw it, never before it is in the draft',
  )
})

test('a keystroke during the read makes the plan stale: nothing is written and nothing is acknowledged', async () => {
  const traced = tracedDocument()
  const { createQueueDelivery } = await loadClient({ document: traced.document })
  const first = entry('an-20261119-333333')
  const editor = composer()
  const host = hostFetch()
  const delivery = createQueueDelivery({
    sessionId: 's-1',
    snapshot: editor.snapshot,
    hidden: () => false,
    fetch: host.fetch,
  })

  const asked = delivery.pull()
  assert.equal(host.reads.length, 1)
  // The user types while the read is in flight: the editor moves at once, the
  // dock's snapshot only on the next commit.
  editor.live.draft = '为什么这个接口会超时？'
  editor.live.draftRev += 1
  host.answer([first])
  await asked

  assert.deepEqual(editor.writes, [], 'a plan composed before the keystroke is not written over the typed text')
  assert.deepEqual(host.acks, [], 'and the entry stays queued')
  assert.equal(traced.trace(), 'stale')

  // Once React has committed the typed draft, the next nudge lands the chip after it.
  editor.commit()
  const again = delivery.pull()
  host.answer([first])
  await again
  assert.equal(editor.live.draft, `为什么这个接口会超时？\n${first.mention}`)
  assert.deepEqual(host.acks, [{ ids: [first.id] }])
})

test('a dock that unmounts mid-read neither writes nor re-reads', async () => {
  const { createQueueDelivery } = await loadClient()
  const first = entry('an-20261119-444444')
  const editor = composer()
  const host = hostFetch()
  const delivery = createQueueDelivery({
    sessionId: 's-1',
    snapshot: editor.snapshot,
    hidden: () => false,
    fetch: host.fetch,
  })

  const asked = delivery.pull()
  void delivery.pull()
  delivery.stop()
  host.answer([first])
  await asked
  await settle()

  assert.deepEqual(editor.writes, [], 'nothing is written into a composer that is gone')
  assert.deepEqual(host.acks, [], 'nothing is acknowledged either')
  assert.equal(host.reads.length, 0, 'and the deferred read is not issued')
})

test('an empty draft becomes one chip, at the start', async () => {
  const { composeDraft } = await loadClient()
  const item = entry('an-20261119-aaaaaa')
  const plan = composeDraft(input(), [item])

  assert.equal(plan.text, item.mention, 'the clipboard projection is the mention itself')
  assert.deepEqual(plain(plan.references), [
    {
      source: 'reference',
      ref: item.mention,
      offset: 0,
      length: item.mention.length,
      label: item.label,
      clipboardText: item.mention,
    },
  ])
  assert.deepEqual(plain(plan.ack), [item.id])
})

test('a drafted question keeps its text and the chip follows on its own line', async () => {
  const { composeDraft } = await loadClient()
  const item = entry('an-20261119-bbbbbb')
  const plan = composeDraft(input('为什么这个接口会超时？'), [item])

  assert.equal(plan.text, `为什么这个接口会超时？\n${item.mention}`)
  const [reference] = plan.references
  assert.equal(reference.offset, '为什么这个接口会超时？\n'.length)
  assert.equal(plan.text.slice(reference.offset, reference.offset + reference.length), item.mention)
})

test('a draft that already ends with a newline gains no blank line', async () => {
  const { composeDraft } = await loadClient()
  const item = entry('an-20261119-cccccc')
  const plan = composeDraft(input('第一段\n'), [item])
  assert.equal(plan.text, `第一段\n${item.mention}`)
})

test('chips already in the draft keep their spans', async () => {
  const { composeDraft } = await loadClient()
  const existing = {
    source: 'reference',
    ref: '@package.json',
    offset: 3,
    length: 13,
    label: 'package.json',
    clipboardText: '@package.json',
  }
  const draft = '看下 @package.json 的脚本'
  const item = entry('an-20261119-dddddd')
  const plan = composeDraft(input(draft, { occurrences: [existing] }), [item])

  assert.deepEqual(plan.references[0], existing, 'an existing chip is carried through untouched')
  const appended = plan.references[1]
  assert.equal(appended.ref, item.mention)
  assert.equal(plan.text.slice(appended.offset, appended.offset + appended.length), item.mention)
})

test('a mention the draft already carries is acknowledged, not inserted twice', async () => {
  const { composeDraft } = await loadClient()
  const item = entry('an-20261119-eeeeee')
  const plan = composeDraft(
    input('hi', {
      occurrences: [
        {
          source: 'reference',
          ref: item.mention,
          offset: 3,
          length: item.mention.length,
          label: item.label,
          clipboardText: item.mention,
        },
      ],
    }),
    [item],
  )

  assert.equal(plan.text, undefined, 'nothing to write')
  assert.deepEqual(plain(plan.ack), [item.id], 'but the entry is still accounted for')
})

test('several entries land in queue order', async () => {
  const { composeDraft } = await loadClient()
  const first = entry('an-20261119-ffffff')
  const second = entry('an-20261119-gggggg')
  const plan = composeDraft(input(), [first, second])

  assert.equal(plan.text, `${first.mention}\n${second.mention}`)
  assert.deepEqual(plain(plan.references.map((reference) => [reference.offset, reference.length])), [
    [0, first.mention.length],
    [first.mention.length + 1, second.mention.length],
  ])
  assert.deepEqual(plain(plan.ack), [first.id, second.id])
})

test('a busy composer is left alone', async () => {
  const { composeDraft } = await loadClient()
  const item = entry('an-20261119-hhhhhh')
  for (const state of [
    input('', { phase: 'submitting' }),
    input('', { phase: 'adjudicating' }),
    input('', { phase: 'claimed', claim: { name: 'goal', token: '/goal ' } }),
  ]) {
    assert.equal(composeDraft(state, [item]), undefined, `phase ${state.phase} refuses the write`)
  }
})

test('entries with no identity or no mention are ignored, not acknowledged', async () => {
  const { composeDraft } = await loadClient()
  const plan = composeDraft(input(), [
    { mention: '@[x](dsh-anno:an-1)' },
    { id: 'an-2', mention: '' },
    { id: 'an-3' },
    null,
  ])
  assert.deepEqual(plain(plan.ack), [], 'nothing was handled')
  assert.equal(plan.text, undefined)
})
