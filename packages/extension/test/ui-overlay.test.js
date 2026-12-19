/**
 * The overlay's chip labels, without a browser.
 *
 * `positionLocked` runs on every scroll and resize event while an outline is
 * up (the composer's, or a hovered marker's), and reads `scrollWidth` to
 * place the chip. Rewriting the chip's text on each pass dirties layout right
 * before that read - a forced synchronous layout per scroll event on a heavy
 * page - for a label that almost never changes while the user scrolls. This
 * harness installs the real `ui/dom.js` and `ui/overlay.js` and counts how
 * often the chip text is actually written.
 */

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const extensionRoot = dirname(here)

/** A node with what the overlay touches, counting writes to its text. */
class FakeNode {
  #text = ''
  #writes = 0

  constructor(tag) {
    this.tagName = String(tag).toUpperCase()
    this.nodeType = 1
    this.className = ''
    this.dataset = {}
    this.style = {}
    this.attributes = new Map()
    this.childNodes = []
  }

  get textWrites() {
    return this.#writes
  }

  get textContent() {
    return this.#text + this.childNodes.map((child) => child.textContent).join('')
  }

  set textContent(value) {
    this.#writes += 1
    this.#text = String(value)
    this.childNodes = []
  }

  appendChild(node) {
    this.childNodes.push(node)
    return node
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

/** Load `ui/dom.js` and `ui/overlay.js` in manifest order and install the part. */
async function installOverlay() {
  const document = { createElement: (tag) => new FakeNode(tag) }
  const sandbox = {
    document,
    innerWidth: 1000,
    innerHeight: 700,
    scrollX: 0,
    scrollY: 0,
  }
  sandbox.globalThis = sandbox
  const context = vm.createContext(sandbox)
  for (const path of ['src/content/ui/dom.js', 'src/content/ui/overlay.js']) {
    const code = await readFile(join(extensionRoot, path), 'utf8')
    try {
      vm.runInContext(code, context, { filename: path })
    } catch (error) {
      throw new Error(`${path} threw while loading: ${error.message}`)
    }
  }
  const ui = sandbox.__DSH_ANNO__.ui
  assert.ok(ui.dom !== undefined, 'the DOM helpers were published')
  assert.ok(ui.overlay !== undefined, 'the overlay part was published')

  const state = {
    hidden: false,
    hoverVisible: false,
    lockHolder: null,
    lockedRect: null,
    lockedPageRect: null,
    lockedLines: null,
    lockedLabel: '',
    markLines: [],
  }
  const part = ui.overlay.install({ state, dom: ui.dom })
  return { part, state, sandbox }
}

test('a locked chip keeps its text node while the page scrolls under it', async () => {
  const { part, sandbox } = await installOverlay()
  const pageRect = { x: 100, y: 400, w: 120, h: 20 }
  part.setLocked({ x: 100, y: 100, w: 120, h: 20 }, 'p.intro · 120×20', 'composer', pageRect, null)
  assert.equal(part.lockedChip.textContent, 'p.intro · 120×20')
  assert.equal(part.lockedChip.textWrites, 1, 'the label was written once')

  // What `refreshPositions` does on each scroll event: re-project, re-place.
  for (let step = 1; step <= 10; step += 1) {
    sandbox.scrollY = 200 + step * 10
    part.positionLocked()
  }
  assert.equal(part.lockedChip.textWrites, 1, 'scrolling never rewrote the unchanged label')
  // At scrollY 300 the outline sits at y=100, so its chip hangs 22 px above.
  assert.equal(part.lockedChip.style.top, '78px', 'and the chip still followed the outline')

  part.setLocked({ x: 100, y: 60, w: 120, h: 20 }, 'section.main · 800×600', 'composer', pageRect, null)
  assert.equal(part.lockedChip.textWrites, 2, 'a new label is written')
  assert.equal(part.lockedChip.textContent, 'section.main · 800×600')
})

test('a hover chip is rewritten only when the pointer means something else', async () => {
  const { part } = await installOverlay()
  const rect = { x: 10, y: 10, w: 80, h: 24 }
  part.setHover({ rect, label: 'p.lead · 80×24' })
  part.setHover({ rect, label: 'p.lead · 80×24' })
  part.setHover({ rect, label: 'p.lead · 80×24' })
  assert.equal(part.hoverChip.textWrites, 1, 'the same subject writes once')
  part.setHover({ rect, label: 'p.lead · ↑1' })
  assert.equal(part.hoverChip.textWrites, 2, 'a widened subject writes again')
  part.setHover(null)
  part.setHover({ rect, label: 'p.lead · ↑1' })
  assert.equal(part.hoverChip.textWrites, 2, 'the label survived the hide')
})
