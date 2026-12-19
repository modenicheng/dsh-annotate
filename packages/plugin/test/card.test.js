/**
 * The chip's hover card, as the page reads it.
 *
 * A card is asked for once and then answered from memory, because a record
 * never changes underneath a transcript — but a *failed* read is not a fact
 * about the record, and must not be remembered as one.
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { loadClient } from './client-harness.js'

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
