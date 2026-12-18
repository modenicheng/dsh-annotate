/**
 * The bounded JSON body reader every route shares.
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { readJsonBody } from '../src/body.js'

/**
 * The slice of an IncomingMessage the reader uses: handlers registered up
 * front, then chunks, end and errors driven by the test.
 */
function fakeRequest() {
  /** @type {Map<string, Function[]>} */
  const listeners = new Map()
  let destroyCalls = 0
  const request = {
    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, [])
      listeners.get(event).push(listener)
      return request
    },
    destroy() {
      destroyCalls += 1
    },
    emit(event, ...args) {
      for (const listener of listeners.get(event) ?? []) listener(...args)
    },
    get destroyCalls() {
      return destroyCalls
    },
  }
  return request
}

test('a body within the limit parses, and an empty one reads as an empty object', async () => {
  const request = fakeRequest()
  const reading = readJsonBody(request, 16)
  request.emit('data', Buffer.from('{"a":1}'))
  request.emit('end')
  assert.deepEqual(await reading, { a: 1 })

  const empty = fakeRequest()
  const readingEmpty = readJsonBody(empty, 16)
  empty.emit('end')
  assert.deepEqual(await readingEmpty, {})
})

test('a body over the limit rejects with code too-large and leaves the socket to the route', async () => {
  const request = fakeRequest()
  const reading = readJsonBody(request, 8)
  request.emit('data', Buffer.from('{"a":"12345'))
  request.emit('data', Buffer.from('6789'))
  request.emit('end')
  await assert.rejects(reading, (error) => {
    return error.code === 'too-large' && error.message === 'request body too large'
  })
  // The old per-route copies destroyed the request here and then tried to
  // answer on the dead socket; the client saw a reset, never a status.
  assert.equal(request.destroyCalls, 0, 'the route still needs the socket to answer with a status')
})

test('invalid JSON rejects with a plain message, not a parser stack', async () => {
  const request = fakeRequest()
  const reading = readJsonBody(request, 64)
  request.emit('data', Buffer.from('not json'))
  request.emit('end')
  await assert.rejects(reading, /^Error: invalid json$/)
})

test('a socket error rejects the read', async () => {
  const request = fakeRequest()
  const reading = readJsonBody(request, 8)
  request.emit('error', new Error('socket hang up'))
  await assert.rejects(reading, /socket hang up/)
})
