/**
 * The badge layer's change detection, without a browser.
 *
 * `setBadges` runs on every re-anchor tick (up to 4 Hz on a mutating page)
 * with the same records handed over as fresh item objects, and the markers
 * are rebuilt only when the items would paint different cards. This harness
 * installs the real `ui/dom.js` and `ui/badges.js` over a synthetic `ctx` and
 * counts how many markers were built.
 */

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const extensionRoot = dirname(here)

/** A node with just what the badge layer touches: text, dataset, style, tree. */
class FakeNode {
  /** The node's own text; children carry theirs. */
  #text = ''

  constructor(tag) {
    this.tagName = String(tag).toUpperCase()
    this.nodeType = 1
    this.className = ''
    this.title = ''
    this.type = ''
    this.disabled = false
    this.dataset = {}
    this.style = {}
    this.attributes = new Map()
    this.childNodes = []
    this.parentNode = null
    this.listeners = []
  }

  get textContent() {
    return this.#text + this.childNodes.map((child) => child.textContent).join('')
  }

  set textContent(value) {
    this.#text = String(value)
    this.childNodes = []
  }

  append(...nodes) {
    for (const node of nodes) this.appendChild(node)
  }

  appendChild(node) {
    node.parentNode = this
    this.childNodes.push(node)
    return node
  }

  insertBefore(node, before) {
    node.parentNode = this
    const at = this.childNodes.indexOf(before)
    if (at < 0) this.childNodes.push(node)
    else this.childNodes.splice(at, 0, node)
    return node
  }

  removeChild(node) {
    const at = this.childNodes.indexOf(node)
    if (at >= 0) this.childNodes.splice(at, 1)
    node.parentNode = null
    return node
  }

  addEventListener(type, listener) {
    this.listeners.push({ type, listener })
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value))
  }

  removeAttribute(name) {
    this.attributes.delete(name)
  }

  hasAttribute(name) {
    return this.attributes.has(name)
  }
}

/** Load `ui/dom.js` and `ui/badges.js` in manifest order and install the part. */
async function installBadges() {
  /** How many markers (`div.badge`) were built. */
  const counts = { built: 0 }
  const document = {
    createElement: (tag) =>
      new Proxy(new FakeNode(tag), {
        set(target, property, value) {
          if (property === 'className' && value === 'badge') counts.built += 1
          target[property] = value
          return true
        },
      }),
  }
  const sandbox = {
    document,
    navigator: { language: 'en-US' },
    innerWidth: 1000,
    innerHeight: 700,
    scrollX: 0,
    scrollY: 0,
    setTimeout: () => 1,
    clearTimeout() {},
  }
  sandbox.globalThis = sandbox
  const context = vm.createContext(sandbox)
  for (const path of ['src/content/ui/dom.js', 'src/content/ui/badges.js']) {
    const code = await readFile(join(extensionRoot, path), 'utf8')
    try {
      vm.runInContext(code, context, { filename: path })
    } catch (error) {
      throw new Error(`${path} threw while loading: ${error.message}`)
    }
  }
  const ui = sandbox.__DSH_ANNO__.ui
  assert.ok(ui.dom !== undefined, 'the DOM helpers were published')
  assert.ok(ui.badges !== undefined, 'the badge part was published')

  const state = { hidden: false, lockHolder: null, badgeItems: [] }
  const ctx = {
    global: sandbox,
    t: (key) => key,
    dom: ui.dom,
    state,
    handlers: { onDelete() {}, onBadgeLines: () => null },
    shadow: new FakeNode('div'),
    host: new FakeNode('div'),
    styles: { BADGE_PX: 22 },
    hud: { node: new FakeNode('div') },
    overlay: { setLocked() {}, clearLocked() {} },
    refreshPositions() {},
  }
  return { part: ui.badges.install(ctx), state, counts }
}

/** One selection marker whose comment is as long as the protocol allows. */
function item(overrides = {}) {
  return {
    id: 'an-20261219-aa0001',
    index: 1,
    state: 'open',
    comment: 'x'.repeat(20_000),
    note: '',
    kind: 'selection',
    target: '',
    summary: '"quoted"',
    pageRect: { x: 100, y: 40, w: 120, h: 20 },
    ...overrides,
  }
}

test('an equal-content item list does not rebuild the markers', async () => {
  const { part, counts } = await installBadges()

  part.setBadges([item()])
  assert.equal(counts.built, 1, 'the first list builds its marker')

  // What every re-anchor tick does: the same records, as fresh objects.
  part.setBadges([item()])
  part.setBadges([item()])
  assert.equal(counts.built, 1, 'nothing was rebuilt for equal content')

  part.setBadges([item({ comment: 'edited' })])
  assert.equal(counts.built, 2, 'an edited comment rebuilds')
  part.setBadges([item({ comment: 'edited', state: 'resolved' })])
  assert.equal(counts.built, 3, 'a state change rebuilds')
  part.setBadges([item({ comment: 'edited', state: 'resolved', target: 'ws · Session' })])
  assert.equal(counts.built, 4, 'a target label rebuilds')
  part.setBadges([item({ comment: 'edited', state: 'resolved', target: 'ws · Session', index: 7 })])
  assert.equal(counts.built, 5, 'a renumbered marker rebuilds')
  part.setBadges([item({ comment: 'edited', state: 'resolved', target: 'ws · Session', index: 7, note: 'fixed' })])
  assert.equal(counts.built, 6, 'an agent note rebuilds')

  part.setBadges([])
  assert.equal(counts.built, 6, 'an emptied list removes without building')
})
