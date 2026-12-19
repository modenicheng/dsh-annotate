import assert from 'node:assert/strict'
import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'

import { AnnotationStore, matchesUrl } from '../src/store.js'

const silent = { debug() {}, warn() {} }

/** @type {string} */
let root

before(async () => {
  root = await mkdtemp(join(tmpdir(), 'dsh-anno-store-'))
})

after(async () => {
  await rm(root, { recursive: true, force: true })
})

/** @param {string} name @param {Partial<any>} [overrides] */
function record(name, overrides = {}) {
  return {
    id: `an-20261118-${name}`,
    url: `https://example.com/${name}`,
    origin: 'https://example.com',
    pathname: `/${name}`,
    title: name,
    anchor: {
      kind: 'element',
      selectors: { cssPath: `#${name}`, xpath: `//*[@id="${name}"]` },
      fingerprint: { tag: 'div' },
      diagnostics: {},
      rect: { x: 1, y: 2, w: 3, h: 4 },
    },
    comment: `comment ${name}`,
    crops: {},
    routing: { source: 'user' },
    state: 'open',
    createdAt: '2026-11-18T00:00:00.000Z',
    updatedAt: '2026-11-18T00:00:00.000Z',
    ...overrides,
  }
}

test('put, patch, delete round-trip through the log', async () => {
  const dir = join(root, 'basic')
  const store = await new AnnotationStore({ dir, logger: silent }).load()
  await store.put(record('aaaaaa'))
  assert.equal(store.size, 1)
  assert.equal(store.get('an-20261118-aaaaaa')?.state, 'open')

  const patched = await store.patch('an-20261118-aaaaaa', { state: 'resolved' })
  assert.equal(patched?.state, 'resolved')

  const reopened = await new AnnotationStore({ dir, logger: silent }).load()
  assert.equal(reopened.get('an-20261118-aaaaaa')?.state, 'resolved', 'the fold survives a restart')

  assert.equal(await store.delete('an-20261118-aaaaaa'), true)
  const afterDelete = await new AnnotationStore({ dir, logger: silent }).load()
  assert.equal(afterDelete.size, 0)
})

test('a torn trailing line does not lose earlier events', async () => {
  const dir = join(root, 'torn')
  const store = await new AnnotationStore({ dir, logger: silent }).load()
  await store.put(record('bbbbbb'))
  await writeFile(
    join(dir, 'queue.jsonl'),
    `${await readFile(join(dir, 'queue.jsonl'), 'utf8')}{"op":"put","id":`,
    'utf8',
  )
  const reloaded = await new AnnotationStore({ dir, logger: silent }).load()
  assert.equal(reloaded.size, 1)
})

test('an append after a torn write stays a line of its own', async () => {
  const dir = join(root, 'torn-then-append')
  const store = await new AnnotationStore({ dir, logger: silent }).load()
  await store.put(record('ab12cd'))
  // A failed or interrupted append leaves no trailing newline (ENOSPC can
  // flush part of the buffer before it rejects; a hard kill can land anywhere).
  await appendFile(join(dir, 'queue.jsonl'), '{"op":"put","id":', 'utf8')
  await store.put(record('ef3456'))

  const reloaded = await new AnnotationStore({ dir, logger: silent }).load()
  assert.equal(
    reloaded.get('an-20261118-ef3456')?.comment,
    'comment ef3456',
    'the event written after the torn line must not be fused into it',
  )
  assert.equal(reloaded.size, 2)
  // The torn line still counts as a line; the blank ones never do.
  assert.equal(reloaded.lines, 3)
})

test('list filters by state, url and kind', async () => {
  const store = await new AnnotationStore({ dir: join(root, 'filters'), logger: silent }).load()
  await store.put(record('cccccc'))
  await store.put(record('dddddd', { state: 'resolved', url: 'https://other.test/x' }))
  assert.deepEqual(
    store.list({ status: 'open' }).map((item) => item.id),
    ['an-20261118-cccccc'],
  )
  assert.equal(store.list({ status: 'all' }).length, 2)
  assert.equal(store.list({ status: 'all', url: 'https://other.test/x' }).length, 1)
  assert.equal(store.list({ status: 'all', kind: 'region' }).length, 0)
})

test('compaction keeps the live projection and drops dead lines', async () => {
  const dir = join(root, 'compact')
  const store = await new AnnotationStore({ dir, logger: silent }).load()
  await store.put(record('eeeeee'))
  for (let index = 0; index < 2_500; index += 1) {
    await store.patch('an-20261118-eeeeee', { comment: `edit ${index}` })
  }
  const before = (await readFile(join(dir, 'queue.jsonl'), 'utf8')).split('\n').filter(Boolean).length
  assert.ok(before > 2_000)
  assert.equal(await store.maybeCompact(), true)
  const after = (await readFile(join(dir, 'queue.jsonl'), 'utf8')).split('\n').filter(Boolean).length
  assert.ok(after < 10, `expected a compacted log, got ${after} lines`)
  const reloaded = await new AnnotationStore({ dir, logger: silent }).load()
  assert.equal(reloaded.get('an-20261118-eeeeee')?.comment, 'edit 2499')
})

test('compaction keeps seq monotonic on the wire and after a reload', async () => {
  const dir = join(root, 'compact-seq')
  const store = await new AnnotationStore({ dir, logger: silent }).load()
  await store.put(record('aaaa11'))
  await store.setImage('an-20261118-aaaa11', { attachmentId: 'sha256:abc', mediaType: 'image/png', bytes: 12 })
  for (let index = 0; index < 2_500; index += 1) {
    await store.patch('an-20261118-aaaa11', { comment: `edit ${index}` })
  }
  const before = store.seq
  assert.equal(await store.maybeCompact(), true)
  // acks, events and nudges all carry seq as a change marker; a compaction
  // must not make the next change look older than the previous one.
  assert.ok(store.seq >= before, `seq went backwards across compaction: ${before} -> ${store.seq}`)
  const next = await store.put(record('bbbb22'))
  assert.ok(next > before, `the first event after compaction (${next}) must outrank the last before it (${before})`)
  const reloaded = await new AnnotationStore({ dir, logger: silent }).load()
  assert.equal(reloaded.seq, store.seq, 'the folded log keeps the same seq')
})

test('image references survive a reload', async () => {
  const dir = join(root, 'images')
  const store = await new AnnotationStore({ dir, logger: silent }).load()
  await store.put(record('ffffff'))
  await store.setImage('an-20261118-ffffff', { attachmentId: 'sha256:abc', mediaType: 'image/png', bytes: 12 })
  const reloaded = await new AnnotationStore({ dir, logger: silent }).load()
  assert.equal(reloaded.image('an-20261118-ffffff')?.attachmentId, 'sha256:abc')
})

test('deleteWhere reaches records beyond the list window', async () => {
  const dir = join(root, 'bulk')
  const store = await new AnnotationStore({ dir, logger: silent }).load()
  for (let index = 0; index < 250; index += 1) {
    await store.put(record(`r${String(index).padStart(4, '0')}`, { state: 'resolved' }))
  }
  await store.put(record('keepme', { state: 'open', createdAt: '2026-11-20T00:00:00.000Z' }))
  // `list()` can only ever see the newest 200; `deleteWhere` must see all.
  assert.equal(store.list({ status: 'all', limit: 200 }).length, 200)
  const cutoff = Date.parse('2026-11-19T00:00:00.000Z')
  const removed = await store.deleteWhere((item) => item.state === 'resolved' && Date.parse(item.createdAt) < cutoff)
  assert.equal(removed.length, 250, 'every matching record is deleted, not just the first 200')
  assert.equal(store.size, 1)
  const reloaded = await new AnnotationStore({ dir, logger: silent }).load()
  assert.equal(reloaded.size, 1, 'the del events persist and fold after a restart')
})

/** @param {string} dir @param {string} id */
async function delEvents(dir, id) {
  const log = (await readFile(join(dir, 'queue.jsonl'), 'utf8'))
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
  return log.filter((event) => event.op === 'del' && event.id === id).length
}

test('deleteWhere and delete racing over one id append a single del event', async () => {
  const dir = join(root, 'race-delete')
  const store = await new AnnotationStore({ dir, logger: silent }).load()
  await store.put(record('aaaa11'))
  await store.put(record('bbbb22'))
  const first = 'an-20261118-aaaa11'
  const second = 'an-20261118-bbbb22'

  // deleteWhere first: its snapshot used to be taken at call time, so a
  // delete queued right after still saw the record and appended a second del.
  const [removed, deleted] = await Promise.all([store.deleteWhere((item) => item.id === first), store.delete(first)])
  assert.deepEqual(
    removed.map((item) => item.id),
    [first],
  )
  assert.equal(deleted, false, 'the record is gone by the time delete runs')
  assert.equal(await delEvents(dir, first), 1)

  // delete first: deleteWhere's snapshot must see the record already gone.
  const [deletedFirst, removedAfter] = await Promise.all([
    store.delete(second),
    store.deleteWhere((item) => item.id === second),
  ])
  assert.equal(deletedFirst, true)
  assert.deepEqual(removedAfter, [])
  assert.equal(await delEvents(dir, second), 1)
})

test('a put queued ahead of deleteWhere is part of what it removes', async () => {
  const dir = join(root, 'race-put')
  const store = await new AnnotationStore({ dir, logger: silent }).load()
  await store.put(record('aaaa11'))

  const [, removed] = await Promise.all([store.put(record('bbbb22')), store.deleteWhere(() => true)])
  assert.deepEqual(
    removed.map((item) => item.id),
    ['an-20261118-aaaa11', 'an-20261118-bbbb22'],
    'the snapshot is taken when the batch runs, not when it was requested',
  )
  assert.equal(store.size, 0)
})

test('url matching is forgiving about query strings but not paths', () => {
  assert.equal(matchesUrl('https://a.test/docs?x=1#h', 'https://a.test/docs?x=2'), true)
  assert.equal(matchesUrl('https://a.test/docs', 'https://a.test/other'), false)
  assert.equal(matchesUrl('https://a.test/docs', 'https://a.test/'), true)
  assert.equal(matchesUrl('https://a.test/docs', 'a.test'), true)
})
