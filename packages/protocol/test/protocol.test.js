import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  LIMITS,
  MAX_PAYLOAD_BYTES,
  MIN_PROTOCOL_VERSION,
  PROTOCOL_VERSION,
  SESSION_CREATE_MODES,
  describeAnchor,
  encodeFrame,
  formatAnnoMention,
  isInstanceId,
  isRect,
  newAnnotationId,
  newPickId,
  normalizeRecord,
  parseAnnoText,
  parseClientFrame,
  parseServerFrame,
  protocolCompatibleWith,
  protocolInRange,
  sameDocument,
  truncate,
  validateDirsPath,
  validateRecord,
  validateSessionCreateRequest,
  validateAnchor,
} from '../src/index.js'

/** @returns {any} a record that passes validation */
function record(overrides = {}) {
  return {
    id: 'an-20261118-abcdef',
    url: 'https://example.com/pricing?ref=docs#plans',
    title: 'Pricing',
    anchor: {
      kind: 'selection',
      quote: { exact: 'Enterprise', prefix: 'Plan: ', suffix: ' tier' },
      domRange: { blockSelector: 'main > h2', startPath: '0', startOffset: 0, endPath: '0', endOffset: 10 },
      textPosition: { start: 120, end: 130 },
      rect: { x: 10, y: 20, w: 100, h: 24 },
    },
    comment: '这个价格和文档不一致',
    intent: 'bug',
    crops: {},
    routing: { source: 'user' },
    state: 'open',
    createdAt: '2026-11-18T12:00:00.000Z',
    updatedAt: '2026-11-18T12:00:00.000Z',
    ...overrides,
  }
}

test('ids are formatted and time-scoped', () => {
  const id = newAnnotationId(new Date(2026, 10, 18), () => 0.5)
  assert.equal(id, 'an-20261118-888888')
  assert.match(id, /^an-\d{8}-[0-9a-f]{6}$/)
})

test('the protocol window is checked from both sides', () => {
  assert.equal(MIN_PROTOCOL_VERSION <= PROTOCOL_VERSION, true, 'the window is well-formed')
  // The host-side check on a client's `hello.version`, against this build's window.
  assert.equal(protocolInRange(MIN_PROTOCOL_VERSION), true)
  assert.equal(protocolInRange(PROTOCOL_VERSION), true)
  assert.equal(protocolInRange(PROTOCOL_VERSION + 1), false, 'above the window')
  assert.equal(protocolInRange(MIN_PROTOCOL_VERSION - 1), false, 'below the window')
  assert.equal(protocolInRange(1.5), false, 'a version is an integer')
  assert.equal(protocolInRange('1'), false)
  assert.equal(protocolInRange(1, 2, 3), false, 'an explicit foreign window is honored')
  assert.equal(protocolInRange(2, 1, 3), true)
  // The client-side check on the window a host advertised.
  assert.equal(protocolCompatibleWith(PROTOCOL_VERSION), true, 'an equal peer')
  assert.equal(
    protocolCompatibleWith(PROTOCOL_VERSION + 1, MIN_PROTOCOL_VERSION),
    true,
    'a newer host whose floor reaches back to this build — the rollout case D15 exists for',
  )
  assert.equal(
    protocolCompatibleWith(PROTOCOL_VERSION + 1, PROTOCOL_VERSION + 1),
    false,
    'a floor above this build: this extension is the older half',
  )
  assert.equal(
    protocolCompatibleWith(MIN_PROTOCOL_VERSION - 1),
    false,
    'a host that cannot receive this build: the host is the older half',
  )
})

test('a well-formed record validates', () => {
  assert.deepEqual(validateRecord(record()), [])
})

test('element anchors need at least one selector', () => {
  const errors = validateAnchor({
    kind: 'element',
    selectors: {},
    fingerprint: { tag: 'div' },
    rect: { x: 0, y: 0, w: 1, h: 1 },
  })
  assert.match(errors.join(), /at least one of/)
})

test('region anchors carry page and viewport rects', () => {
  const errors = validateAnchor({
    kind: 'region',
    pageRect: { x: 0, y: 0, w: 10, h: 10 },
    viewportRect: { x: 0, y: 0, w: 10, h: 10 },
  })
  assert.deepEqual(errors, [])
})

test('a mark with no comment is still a whole annotation', () => {
  // The anchor is the payload; the comment is optional metadata (D10). Nothing
  // in the wire format may treat an empty comment as an incomplete record.
  const bare = record({ comment: '' })
  assert.deepEqual(validateRecord(bare), [])
  const normalized = normalizeRecord({ ...bare, comment: undefined })
  assert.equal(normalized.comment, '')
  assert.equal(describeAnchor(normalized), 'selection "Enterprise"')
})

test('normalize fills derived fields without mutating input', () => {
  const input = record()
  delete input.createdAt
  delete input.state
  const normalized = normalizeRecord(input, { now: () => new Date('2026-11-18T13:00:00.000Z') })
  assert.equal(normalized.state, 'open')
  assert.equal(normalized.createdAt, '2026-11-18T13:00:00.000Z')
  assert.equal(normalized.origin, 'https://example.com')
  assert.equal(normalized.pathname, '/pricing')
  assert.equal(input.state, undefined)
})

test('restricted pages normalize without an origin', () => {
  const normalized = normalizeRecord({ ...record(), url: 'about:blank' })
  assert.equal(normalized.origin, '')
  assert.equal(normalized.pathname, '')
  assert.equal(normalized.url, 'about:blank')
})

test('the click-time snapshot survives normalization field for field', () => {
  // The snapshot is what the reader is allowed to trust, so nothing may be
  // recomputed from the current page: it is carried through or dropped whole.
  const snapshot = {
    at: '2026-11-18T12:00:00.000Z',
    rect: { x: 556, y: 448, w: 920, h: 337 },
    viewport: { width: 2032, height: 1216, dpr: 1.25, scrollX: 0, scrollY: 120 },
  }
  const normalized = normalizeRecord(record({ snapshot }))
  assert.deepEqual(normalized.snapshot, snapshot)
  assert.deepEqual(validateRecord(record({ snapshot })), [])

  // A viewport that only names its size still normalizes; the rest reads as 0
  // rather than as an invented value.
  const partial = normalizeRecord(
    record({ snapshot: { at: snapshot.at, rect: snapshot.rect, viewport: { width: 800, height: 600 } } }),
  )
  assert.equal(partial.snapshot.viewport.dpr, 0)
  assert.equal(partial.snapshot.viewport.scrollY, 0)

  // A snapshot without a rect or a date is not a frame anything can be read
  // against, and is dropped instead of half-kept.
  assert.equal(normalizeRecord(record({ snapshot: { at: snapshot.at } })).snapshot, undefined)
  assert.equal(normalizeRecord(record({ snapshot: { rect: snapshot.rect } })).snapshot, undefined)
  assert.ok(
    validateRecord(record({ snapshot: { at: 'not a date', rect: snapshot.rect, viewport: { width: 1, height: 1 } } }))
      .length > 0,
  )
  assert.ok(
    validateRecord(
      record({ snapshot: { at: snapshot.at, rect: { x: 0, y: 0, w: 1 }, viewport: { width: 1, height: 1 } } }),
    ).length > 0,
  )
})

test('a record without a snapshot stays valid, because older overlays exist', () => {
  assert.equal(normalizeRecord(record()).snapshot, undefined)
  assert.deepEqual(validateRecord(record()), [])
})

test('the frame budget sits above two screenshots at the cap, and the transport above the budget', () => {
  // Three numbers, one contract: a conformant `anno.create` carries up to two
  // screenshots, the frame cap must admit it, and the websocket payload cap
  // must admit the frame — otherwise the socket dies with 1009 before the
  // protocol can answer (the bridge test sends such a frame for real).
  assert.ok(LIMITS.frameChars > 2 * LIMITS.imageBase64Chars)
  assert.ok(MAX_PAYLOAD_BYTES > LIMITS.frameChars)
  const atCap = 'A'.repeat(LIMITS.imageBase64Chars)
  assert.equal(
    parseClientFrame(
      encodeFrame({ t: 'anno.create', record: record(), targetImageB64: atCap, viewportImageB64: atCap }),
    ).ok,
    true,
    'two screenshots at the cap fit in one frame',
  )
  // The budget is inclusive, and it is checked before the JSON is.
  assert.match(parseClientFrame('x'.repeat(LIMITS.frameChars)).reason, /not valid JSON/)
  assert.match(parseClientFrame('x'.repeat(LIMITS.frameChars + 1)).reason, /size budget/)
})

test('client frames reject unknown types and bad payloads', () => {
  assert.equal(parseClientFrame('not json').ok, false)
  assert.equal(parseClientFrame({ t: 'nope' }).ok, false)
  assert.equal(parseClientFrame({ t: 'hello', token: '', version: 1 }).ok, false)
  assert.equal(parseClientFrame({ t: 'hello', token: 't', version: 1 }).ok, true)
  assert.equal(parseClientFrame({ t: 'anno.create', record: {} }).ok, false)
  assert.equal(parseClientFrame({ t: 'anno.create', record: record() }).ok, true)
  assert.equal(parseClientFrame({ t: 'anno.mutate', id: record().id, action: 'delete' }).ok, true)
  assert.equal(parseClientFrame({ t: 'anno.mutate', id: record().id, action: 'edit' }).ok, false)
})

test('anno.mutate names a real annotation and bounds what edit writes', () => {
  const id = record().id
  assert.equal(parseClientFrame({ t: 'anno.mutate', id, action: 'edit', comment: '' }).ok, true)
  assert.equal(
    parseClientFrame({ t: 'anno.mutate', id, action: 'edit', comment: 'c'.repeat(LIMITS.commentChars) }).ok,
    true,
  )
  assert.equal(
    parseClientFrame({ t: 'anno.mutate', id, action: 'edit', comment: 'c'.repeat(LIMITS.commentChars + 1) }).ok,
    false,
    'an edit is bounded like the comment it replaces',
  )
  // Only a stored id can be mutated, and every stored id has this shape.
  for (const bad of ['', 'x', 'an-20261118-ABCDEF', 'an-20261118-abcde', 'an-20261-abcdef']) {
    assert.equal(parseClientFrame({ t: 'anno.mutate', id: bad, action: 'delete' }).ok, false, JSON.stringify(bad))
  }
})

test('anchor text is bounded on the wire, and the bounds admit what the overlay sends', () => {
  const long = (count) => 'x'.repeat(count)
  const selection = record().anchor
  // The overlay cuts the quote without an ellipsis and every css path with
  // one, so both land exactly on their limits; the context is 32 each side.
  assert.deepEqual(
    validateAnchor({
      ...selection,
      quote: { exact: long(LIMITS.quoteChars), prefix: long(32), suffix: long(32) },
      domRange: { ...selection.domRange, blockSelector: long(LIMITS.selectorChars) },
    }),
    [],
  )
  assert.match(
    validateAnchor({ ...selection, quote: { ...selection.quote, exact: long(LIMITS.quoteChars + 1) } }).join(),
    /quote\.exact exceeds 4000/,
  )
  assert.match(
    validateAnchor({ ...selection, quote: { ...selection.quote, prefix: long(LIMITS.quoteContextChars + 1) } }).join(),
    /quote\.prefix exceeds/,
  )
  assert.match(
    validateAnchor({
      ...selection,
      domRange: { ...selection.domRange, blockSelector: long(LIMITS.selectorChars + 1) },
    }).join(),
    /blockSelector exceeds/,
  )

  const element = {
    kind: 'element',
    selectors: { stable: '#go', cssPath: long(LIMITS.selectorChars), xpath: long(LIMITS.selectorChars) },
    fingerprint: {
      tag: 'button',
      textExcerpt: long(LIMITS.excerptChars),
      outerHtmlPreview: long(LIMITS.outerHtmlChars),
    },
    rect: { x: 0, y: 0, w: 1, h: 1 },
  }
  assert.deepEqual(validateAnchor(element), [])
  assert.match(
    validateAnchor({ ...element, selectors: { ...element.selectors, stable: long(LIMITS.selectorChars + 1) } }).join(),
    /selectors\.stable exceeds/,
  )
  assert.match(
    validateAnchor({ ...element, selectors: { ...element.selectors, cssPath: long(LIMITS.selectorChars + 1) } }).join(),
    /selectors\.cssPath exceeds/,
  )
  assert.match(
    validateAnchor({
      ...element,
      fingerprint: { ...element.fingerprint, textExcerpt: long(LIMITS.excerptChars + 1) },
    }).join(),
    /textExcerpt exceeds/,
  )
  assert.match(
    validateAnchor({
      ...element,
      fingerprint: { ...element.fingerprint, outerHtmlPreview: long(LIMITS.outerHtmlChars + 1) },
    }).join(),
    /outerHtmlPreview exceeds/,
  )

  const region = {
    kind: 'region',
    pageRect: { x: 0, y: 0, w: 10, h: 10 },
    viewportRect: { x: 0, y: 0, w: 10, h: 10 },
    anchorElement: { selector: long(LIMITS.selectorChars), offsetX: 0, offsetY: 0 },
    intersectingElements: [{ tag: 'p', selector: long(LIMITS.selectorChars), textExcerpt: long(80) }],
  }
  assert.deepEqual(validateAnchor(region), [])
  assert.match(
    validateAnchor({
      ...region,
      anchorElement: { ...region.anchorElement, selector: long(LIMITS.selectorChars + 1) },
    }).join(),
    /anchorElement\.selector exceeds/,
  )
  assert.match(
    validateAnchor({
      ...region,
      intersectingElements: [{ tag: 'p', selector: long(LIMITS.selectorChars + 1) }],
    }).join(),
    /intersectingElements\[0\]\.selector exceeds/,
  )
})

test('every client frame type parses with a valid payload and refuses its own malformations', () => {
  // hello: the token is the admission check, the version a number the bridge
  // then checks against its window.
  assert.equal(parseClientFrame({ t: 'hello', token: 't', version: PROTOCOL_VERSION }).ok, true)
  assert.equal(parseClientFrame({ t: 'hello', token: 't', version: '1' }).ok, false)
  assert.equal(parseClientFrame({ t: 'hello', version: PROTOCOL_VERSION }).ok, false)

  // ping carries nothing; the reqId bound is shared by every frame type.
  assert.equal(parseClientFrame({ t: 'ping' }).ok, true)
  assert.equal(parseClientFrame({ t: 'ping', reqId: 'r'.repeat(120) }).ok, true)
  assert.equal(parseClientFrame({ t: 'ping', reqId: 'r'.repeat(121) }).ok, false, 'reqId over 120')
  assert.equal(parseClientFrame({ t: 'hello', token: 't', version: 1, reqId: 42 }).ok, false)
  assert.equal(parseClientFrame({ t: 'anno.query', reqId: 42 }).ok, false)

  // anno.query: an absent or empty url asks for everything, a state filters.
  assert.equal(parseClientFrame({ t: 'anno.query' }).ok, true)
  assert.equal(parseClientFrame({ t: 'anno.query', url: '' }).ok, true)
  assert.equal(parseClientFrame({ t: 'anno.query', url: 'https://example.com/pricing?tab=1#plans' }).ok, true)
  assert.equal(parseClientFrame({ t: 'anno.query', url: 'u'.repeat(LIMITS.urlChars) }).ok, true)
  assert.equal(
    parseClientFrame({ t: 'anno.query', url: 'u'.repeat(LIMITS.urlChars + 1) }).ok,
    false,
    'url over its bound',
  )
  assert.equal(parseClientFrame({ t: 'anno.query', url: 42 }).ok, false)
  for (const state of ['open', 'resolved', 'wont_fix', 'all']) {
    assert.equal(parseClientFrame({ t: 'anno.query', state }).ok, true, state)
  }
  assert.equal(parseClientFrame({ t: 'anno.query', state: 'deleted' }).ok, false)

  // anno.create: a screenshot is non-empty and within the per-image cap.
  const atCap = 'A'.repeat(LIMITS.imageBase64Chars)
  assert.equal(parseClientFrame({ t: 'anno.create', record: record(), targetImageB64: atCap }).ok, true)
  assert.equal(parseClientFrame({ t: 'anno.create', record: record(), viewportImageB64: atCap }).ok, true)
  assert.equal(
    parseClientFrame({ t: 'anno.create', record: record(), targetImageB64: `${atCap}A` }).ok,
    false,
    'one character over the cap',
  )
  assert.equal(parseClientFrame({ t: 'anno.create', record: record(), viewportImageB64: '' }).ok, false)
  assert.equal(parseClientFrame({ t: 'anno.create', record: record(), viewportImageB64: 42 }).ok, false)

  // pick.result: a picked record is a record; a refusal carries a short reason.
  assert.equal(parseClientFrame({ t: 'pick.result', pickId: 'pk-abcdef', ok: true, record: record() }).ok, true)
  assert.equal(
    parseClientFrame({ t: 'pick.result', pickId: 'pk-abcdef', ok: true, record: { ...record(), comment: '' } }).ok,
    true,
  )
  assert.equal(
    parseClientFrame({
      t: 'pick.result',
      pickId: 'pk-abcdef',
      ok: true,
      record: record({ comment: 'c'.repeat(LIMITS.commentChars + 1) }),
    }).ok,
    false,
  )
  assert.equal(parseClientFrame({ t: 'pick.result', pickId: 'pk-abcdef', ok: false }).ok, true, 'no reason needed')
  assert.equal(parseClientFrame({ t: 'pick.result', pickId: 'pk-abcdef', ok: false, reason: 'r'.repeat(400) }).ok, true)
  assert.equal(
    parseClientFrame({ t: 'pick.result', pickId: 'pk-abcdef', ok: false, reason: 'r'.repeat(401) }).ok,
    false,
    'reason over 400',
  )
  assert.equal(parseClientFrame({ t: 'pick.result', ok: false }).ok, false, 'pickId is required')
  assert.equal(parseClientFrame({ t: 'pick.result', pickId: 'pk-abcdef' }).ok, false, 'ok is required')
  assert.equal(parseClientFrame({ t: 'pick.result', pickId: 'pk-abcdef', ok: 'yes' }).ok, false)

  // anno.mutate: the note is optional but bounded.
  assert.equal(parseClientFrame({ t: 'anno.mutate', id: record().id, action: 'resolve' }).ok, true)
  assert.equal(
    parseClientFrame({ t: 'anno.mutate', id: record().id, action: 'resolve', note: 'n'.repeat(LIMITS.noteChars) }).ok,
    true,
  )
  assert.equal(
    parseClientFrame({ t: 'anno.mutate', id: record().id, action: 'resolve', note: 'n'.repeat(LIMITS.noteChars + 1) })
      .ok,
    false,
  )
})

test('frames arrive as text or as bytes, with the same budget', () => {
  const bytes = (text) => new TextEncoder().encode(text)
  assert.deepEqual(parseClientFrame(bytes(encodeFrame({ t: 'ping', reqId: 'bytes' }))), {
    ok: true,
    frame: { t: 'ping', reqId: 'bytes' },
  })
  assert.equal(parseServerFrame(bytes(encodeFrame({ t: 'pong' }))).ok, true)
  assert.match(parseClientFrame(bytes('not json')).reason, /not valid JSON/)
  assert.match(parseServerFrame(bytes('not json')).reason, /not valid JSON/)
  // Invalid UTF-8 decodes to replacement characters, which is still not JSON.
  assert.equal(parseClientFrame(new Uint8Array([0xff, 0xfe, 0xfd])).ok, false)
  assert.match(parseClientFrame(bytes('x'.repeat(LIMITS.frameChars + 1))).reason, /size budget/)
  assert.match(parseServerFrame(bytes('x'.repeat(LIMITS.frameChars + 1))).reason, /size budget/)
  // A value that is neither text nor bytes is checked as an object.
  assert.equal(parseClientFrame(42).ok, false)
  assert.equal(parseClientFrame(null).ok, false)
  assert.equal(parseClientFrame([{ t: 'ping' }]).ok, false)
})

test('record text bounds are inclusive at the limit, and title is cut rather than refused', () => {
  const url = `https://example.com/${'p'.repeat(LIMITS.urlChars - 'https://example.com/'.length)}`
  assert.deepEqual(
    validateRecord(
      record({
        url,
        comment: 'c'.repeat(LIMITS.commentChars),
        routing: { source: 'user', label: 'l'.repeat(LIMITS.labelChars) },
      }),
    ),
    [],
  )
  assert.match(validateRecord(record({ comment: 'c'.repeat(LIMITS.commentChars + 1) })).join(), /comment exceeds 20000/)
  assert.match(validateRecord(record({ url: `${url}p` })).join(), /url exceeds 8192/)
  assert.match(validateRecord(record({ url: '' })).join(), /non-empty/)
  assert.match(
    validateRecord(record({ routing: { source: 'user', label: 'l'.repeat(LIMITS.labelChars + 1) } })).join(),
    /label/,
  )
  assert.match(validateRecord(record({ routing: { source: 'user', label: 42 } })).join(), /label/)
  assert.match(validateRecord(record({ routing: { source: 'nobody' } })).join(), /routing\.source/)
  assert.match(validateRecord(record({ routing: undefined })).join(), /routing must be an object/)
  assert.match(validateRecord(record({ intent: 'noise' })).join(), /intent/)
  assert.match(validateRecord(record({ state: 'deleted' })).join(), /state must be one of/)
  assert.match(validateRecord(record({ createdAt: 'yesterday' })).join(), /createdAt/)
  assert.match(validateRecord(record({ id: 'an-20261118-ABCDEF' })).join(), /record\.id/)
  assert.match(validateRecord(null).join(), /must be an object/)
  // The title is presentation, cut on the way in rather than refused.
  assert.deepEqual(validateRecord(record({ title: 't'.repeat(5_000) })), [])
  assert.equal(normalizeRecord(record({ title: 't'.repeat(5_000) })).title.length, LIMITS.titleChars)
  assert.equal(
    normalizeRecord(record({ comment: 'c'.repeat(LIMITS.commentChars + 1) })).comment.length,
    LIMITS.commentChars,
  )
})

test('small helpers behave at their edges', () => {
  assert.equal(
    newPickId(() => 0.5),
    'pk-888888',
  )
  assert.equal(
    newPickId(() => 0),
    'pk-000000',
  )
  assert.match(
    newPickId(() => 0.999),
    /^pk-[0-9a-f]{6}$/,
  )

  assert.equal(truncate('abc', 3), 'abc')
  assert.equal(truncate('abcd', 3), 'ab…', 'one character makes room for the ellipsis')
  assert.equal(truncate(null, 3), '')
  assert.equal(truncate(42, 5), '42')

  assert.equal(isInstanceId('0123456789abcdef'), true)
  for (const bad of ['0123456789ABCDEF', '0123456789abcde', '0123456789abcdef0', '', 42, null]) {
    assert.equal(isInstanceId(bad), false, String(bad))
  }

  assert.equal(isRect({ x: 0, y: 0, w: 1, h: 1 }), true)
  for (const bad of [
    { x: 0, y: 0, w: 1 },
    { x: 0, y: 0, w: 'a', h: 1 },
    { x: NaN, y: 0, w: 1, h: 1 },
    [0, 0, 1, 1],
    null,
  ]) {
    assert.equal(isRect(bad), false, JSON.stringify(bad))
  }
})

test('server frames are parsed symmetrically, and each payload has a shape', () => {
  // hello.ok: the extension reads `version` and `openCount`; D15 added the
  // window floor, so a host without it still parses.
  const hello = { t: 'hello.ok', version: PROTOCOL_VERSION, minProtocol: MIN_PROTOCOL_VERSION, openCount: 2 }
  assert.equal(parseServerFrame(encodeFrame(hello)).ok, true)
  assert.equal(
    parseServerFrame({ t: 'hello.ok', version: PROTOCOL_VERSION }).ok,
    true,
    'the pre-D15 shape still parses',
  )
  assert.match(parseServerFrame({ t: 'hello.ok', version: '1' }).reason, /hello\.ok\.version/)
  assert.match(parseServerFrame({ t: 'hello.ok', version: PROTOCOL_VERSION, minProtocol: 1.5 }).reason, /minProtocol/)
  assert.match(parseServerFrame({ t: 'hello.ok', version: PROTOCOL_VERSION, openCount: '2' }).reason, /openCount/)

  // anno.ack: the outbox removes by `id`, the popup shows `state`.
  const ack = { t: 'anno.ack', reqId: 'outbox:an-20261118-abcdef', id: record().id, seq: 3, state: 'open' }
  assert.equal(parseServerFrame(ack).ok, true)
  assert.equal(parseServerFrame({ ...ack, state: 'deleted' }).ok, true, 'delete acknowledges with a state of its own')
  assert.match(parseServerFrame({ ...ack, reqId: 'r'.repeat(121) }).reason, /reqId/)
  assert.match(parseServerFrame({ ...ack, id: 'an-20261118-ABCDEF' }).reason, /anno\.ack\.id/)
  assert.match(parseServerFrame({ ...ack, seq: '3' }).reason, /seq/)
  assert.match(parseServerFrame({ ...ack, state: 'archived' }).reason, /anno\.ack\.state/)

  // anno.query.ok / anno.event: the snapshot keeps whatever has a string id.
  const query = { t: 'anno.query.ok', reqId: 'query:1', records: [record()], openCount: 1 }
  assert.equal(parseServerFrame(query).ok, true)
  assert.match(parseServerFrame({ ...query, records: {} }).reason, /records must be an array/)
  assert.match(parseServerFrame({ ...query, records: [{ id: 1 }] }).reason, /records/)
  assert.match(
    parseServerFrame({ ...query, records: new Array(LIMITS.listLimit + 1).fill(record()) }).reason,
    /list limit/,
    'the host lists at most LIMITS.listLimit records',
  )
  const event = { t: 'anno.event', seq: 4, type: 'updated', record: record() }
  assert.equal(parseServerFrame(event).ok, true)
  assert.match(parseServerFrame({ ...event, type: 'archived' }).reason, /anno\.event\.type/)
  assert.match(parseServerFrame({ ...event, record: null }).reason, /anno\.event\.record/)
  assert.match(parseServerFrame({ ...event, seq: undefined }).reason, /seq/)

  // pick.request / pick.cancel: the banner keys on `pickId`.
  const pick = { t: 'pick.request', pickId: 'pk-abcdef', mode: 'region', prompt: 'Which chart?', timeoutMs: 5_000 }
  assert.equal(parseServerFrame(pick).ok, true)
  assert.equal(parseServerFrame({ t: 'pick.cancel', pickId: 'pk-abcdef' }).ok, true)
  assert.match(parseServerFrame({ ...pick, pickId: '' }).reason, /pickId/)
  assert.match(parseServerFrame({ ...pick, timeoutMs: '5000' }).reason, /timeoutMs/)

  assert.equal(parseServerFrame({ t: 'error', code: 'not-found', message: 'no annotation' }).ok, true)
  assert.match(parseServerFrame({ t: 'error', code: 42 }).reason, /code/)
  // Host-authored text — a pick prompt, the reason for an error — has no
  // bound of its own; the whole-frame budget below is its only limit.
  assert.equal(parseServerFrame({ ...pick, prompt: 'x'.repeat(5_000) }).ok, true)
  assert.equal(parseServerFrame({ t: 'error', code: 'protocol', message: 'x'.repeat(5_000) }).ok, true)
  assert.equal(parseServerFrame({ t: 'pong' }).ok, true)
  assert.equal(parseServerFrame({ t: 'anno.create' }).ok, false, 'a client frame type is not a host frame')
  // The same whole-frame budget as client frames.
  assert.match(parseServerFrame('x'.repeat(LIMITS.frameChars + 1)).reason, /size budget/)
})

test('sameDocument identity ignores query and hash', () => {
  assert.equal(sameDocument({ url: 'https://a.com/x?1#h' }, 'https://a.com/x?2'), true)
  assert.equal(sameDocument({ url: 'https://a.com/x' }, 'https://a.com/y'), false)
  assert.equal(sameDocument({ url: 'about:blank' }, 'about:blank'), true)
})

test('describeAnchor stays short', () => {
  assert.match(describeAnchor(record()), /^selection "Enterprise"$/)
  assert.match(
    describeAnchor({ ...record(), anchor: { kind: 'element', fingerprint: { tag: 'button', textExcerpt: 'Buy' } } }),
    /^element <button> "Buy"$/,
  )
})

test('an annotation mention round-trips through its canonical form', () => {
  const mention = formatAnnoMention({ id: 'an-20261118-ab12cd', label: '批注 · “Enterprise”' })
  assert.equal(mention, '@[批注 · “Enterprise”](dsh-anno:an-20261118-ab12cd)')
  const parsed = parseAnnoText(`看这里 ${mention} 谢谢`)
  assert.equal(parsed.text, '看这里 @批注 · “Enterprise” 谢谢')
  assert.deepEqual(parsed.references, [{ id: 'an-20261118-ab12cd', label: '批注 · “Enterprise”' }])
})

test('mention labels escape brackets and backslashes', () => {
  const label = 'see [this] \\ that'
  const mention = formatAnnoMention({ id: 'an-1', label })
  assert.equal(mention, '@[see \\[this\\] \\\\ that](dsh-anno:an-1)')
  assert.equal(parseAnnoText(mention).references[0].label, label)
})

test('only URL-safe ids form mentions', () => {
  assert.equal(formatAnnoMention({ id: 'an 1/x', label: 'x' }), '')
  assert.equal(formatAnnoMention({ id: 'an-20261118-ab12cd' }), '@[an-20261118-ab12cd](dsh-anno:an-20261118-ab12cd)')
})

test('broken or unrelated mentions stay literal text', () => {
  for (const text of ['@[x](dsh-anno:)', '@[x](dsh-anno:has space)', 'no mentions here', '@[x](dsh-session:abc)']) {
    const parsed = parseAnnoText(text)
    assert.equal(parsed.text, text)
    assert.deepEqual(parsed.references, [])
  }
})

test('mentions parse in order, and a bare URI counts too', () => {
  const text = '@[a](dsh-anno:an-1) and dsh-anno:an-2 plus @[a](dsh-anno:an-1)'
  const parsed = parseAnnoText(text)
  assert.equal(parsed.text, '@a and @an-2 plus @a')
  assert.deepEqual(
    parsed.references.map((reference) => reference.id),
    ['an-1', 'an-2', 'an-1'],
  )
})

test('the shared mention pattern carries no state between calls', () => {
  // One global regex serves every call; `replace` starts each from
  // `lastIndex` 0, so a match in one text must not shift the scan of the next.
  const text = 'see @[a](dsh-anno:an-1) and dsh-anno:an-2'
  const first = parseAnnoText(text)
  assert.deepEqual(parseAnnoText(text), first)
  assert.deepEqual(parseAnnoText('no mentions here'), { text: 'no mentions here', references: [] })
  assert.deepEqual(parseAnnoText(text), first)
})

// ── session-create requests ─────────────────────────────────────────────────

test('session-create bodies accept each workspace mode', () => {
  assert.deepEqual(validateSessionCreateRequest({ mode: 'default' }), [])
  assert.deepEqual(validateSessionCreateRequest({ mode: 'existing', workspaceId: 'w-1' }), [])
  assert.deepEqual(validateSessionCreateRequest({ mode: 'new', path: 'D:\\projects\\my-app', title: 'My App' }), [])
  assert.deepEqual(validateSessionCreateRequest({ mode: 'new', path: '/home/me/my-app' }), [])
})

test('session-create bodies reject unknown modes and bad payloads', () => {
  assert.deepEqual(validateSessionCreateRequest(null), ['body must be a JSON object'])
  assert.deepEqual(validateSessionCreateRequest({}), [`mode must be one of ${SESSION_CREATE_MODES.join('|')}`])
  // `existing` names a workspace; anything else is not a choice.
  for (const body of [{ mode: 'existing' }, { mode: 'existing', workspaceId: '' }]) {
    assert.match(validateSessionCreateRequest(body).join(), /workspaceId is required/)
  }
})

test('session-create paths are absolute, bounded and null-free', () => {
  for (const path of ['projects/app', '', 'a\0b']) {
    const errors = validateSessionCreateRequest({ mode: 'new', path })
    assert.notEqual(errors.length, 0, path)
  }
  const long = `D:\\${'x'.repeat(2_000)}`
  assert.match(validateSessionCreateRequest({ mode: 'new', path: long }).join(), /exceeds/)
})

test('session-create titles are optional but bounded and non-blank', () => {
  assert.deepEqual(validateSessionCreateRequest({ mode: 'default', title: undefined }), [])
  assert.match(validateSessionCreateRequest({ mode: 'default', title: '  ' }).join(), /blank/)
  assert.match(validateSessionCreateRequest({ mode: 'default', title: 3 }).join(), /string/)
  assert.match(validateSessionCreateRequest({ mode: 'default', title: 'x'.repeat(300) }).join(), /exceeds/)
})

// ── directory browse queries ────────────────────────────────────────────────

test('dirs paths accept the roots view and absolute directories', () => {
  assert.deepEqual(validateDirsPath(undefined), [])
  assert.deepEqual(validateDirsPath(''), [])
  assert.deepEqual(validateDirsPath('/home/u'), [])
  assert.deepEqual(validateDirsPath('D:\\coding'), [])
})

test('dirs paths share the create route rules otherwise', () => {
  assert.deepEqual(validateDirsPath('projects/app'), ['path must be absolute'])
  assert.deepEqual(validateDirsPath('D:\\a\0b'), ['path must not contain null bytes'])
  assert.deepEqual(validateDirsPath(`/${'x'.repeat(2_000)}`), ['path exceeds 1024 characters'])
  assert.deepEqual(validateDirsPath(42), ['path must be a string'])
})
