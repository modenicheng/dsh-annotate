/**
 * The target picker's new-session arm (M4.7c): two levels, the same shape as
 * the picker itself.
 *
 * Level one is the workspace list — the ＋ 新建工作区 row pinned first, then
 * every registered workspace; one click on a workspace targets that exact
 * record the way DSH itself would (`existing` + id), and the ＋ row opens the
 * creation form one level deeper. That form is the directory browser (D26):
 * the host's tree via `/ext/anno/dirs`, starting from the locations view
 * (home, drives) and reaching any absolute path through the breadcrumb. The
 * result line and the confirm button always name the exact path being acted
 * on; a registered directory confirms as that workspace, any other path
 * registers it (`new`), and a host that cannot browse gets the typed absolute
 * path, checked against the same shared protocol rules the host enforces.
 */

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import vm from 'node:vm'

import { validateDirsPath } from '../src/shared/protocol.js'

const here = dirname(fileURLToPath(import.meta.url))
const extensionRoot = dirname(here)

class FakeNode {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase()
    this.nodeType = 1
    this.className = ''
    this.value = ''
    this.type = ''
    this.title = ''
    this.disabled = false
    this.spellcheck = false
    this.style = {}
    this.dataset = {}
    this.children = []
    this.attributes = new Map()
    this.listeners = []
    this.classList = { add() {}, remove() {} }
  }

  /** Real-DOM semantics: assigning textContent replaces the children. */
  get textContent() {
    let out = ''
    for (const child of this.children) out += typeof child === 'string' ? child : child.textContent
    return out
  }

  set textContent(value) {
    this.children = String(value) === '' ? [] : [String(value)]
  }

  append(...nodes) {
    for (const node of nodes) this.children.push(node)
  }

  appendChild(node) {
    this.children.push(node)
    return node
  }

  addEventListener(type, listener) {
    this.listeners.push({ type, listener })
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value))
  }

  getAttribute(name) {
    const value = this.attributes.get(name)
    return value === undefined ? null : String(value)
  }

  removeAttribute(name) {
    this.attributes.delete(name)
  }

  hasAttribute(name) {
    return this.attributes.has(name)
  }

  focus() {}

  fire(type, extra = {}) {
    for (const entry of this.listeners) {
      if (entry.type === type) entry.listener({ preventDefault() {}, stopPropagation() {}, ...extra })
    }
  }
}

/** Round-trip a vm-realm value so strict deep-equality against host objects works. */
function plain(value) {
  return JSON.parse(JSON.stringify(value))
}

/** Let the picker's promise chains settle; every link is a microtask. */
async function ticks(rounds = 8) {
  for (let index = 0; index < rounds; index += 1) await Promise.resolve()
}

/**
 * The creation form is `[fsToolbar, fsList, nameLabel, nameInput, resultRow,
 * titleLabel, titleInput, use, manualToggle, pathLabel, pathInput, hint]`;
 * the toolbar is `[fsUp, fsHomeBtn, fsCrumb]` and the result row is
 * `[label, badge, path]`.
 */
const F = {
  TOOLBAR: 0,
  FS_LIST: 1,
  NAME_LABEL: 2,
  NAME: 3,
  RESULT: 4,
  TITLE_LABEL: 5,
  TITLE: 6,
  USE: 7,
  MANUAL: 8,
  PATH_LABEL: 9,
  PATH: 10,
  HINT: 11,
}

/**
 * Boot `ui/dom.js` + `ui/target.js`, adopt a workspace list, and open the
 * new-session panel — level one, the workspace list.
 * @param {any[]} workspacesList
 * @param {{ onBrowseDirs?: (path: string) => any }} [extraHandlers]
 */
async function installTarget(workspacesList, extraHandlers = {}) {
  const document = {
    createElement: (tag) => new FakeNode(tag),
    createElementNS: (_ns, tag) => new FakeNode(tag),
  }
  const sandbox = { document }
  sandbox.globalThis = sandbox
  // The shared protocol copy the content realm exposes to the picker.
  sandbox.__DSH_PROTOCOL__ = { validateDirsPath }
  const context = vm.createContext(sandbox)
  for (const path of ['src/content/ui/dom.js', 'src/content/ui/target.js']) {
    const code = await readFile(join(extensionRoot, path), 'utf8')
    vm.runInContext(code, context, { filename: path })
  }
  const ui = sandbox.__DSH_ANNO__.ui
  const state = {
    composerOpen: true,
    busy: false,
    targets: [],
    targetNote: '',
    workspaces: [],
    targetOpen: false,
    targetQuery: '',
    targetActive: 0,
    targetMode: 'pick',
    targetId: '',
    newPanelOpen: false,
    newMode: 'default',
    newWorkspaceId: '',
    newPath: '',
    newTitle: '',
    newManual: false,
    newUnavailable: false,
    fsReady: false,
    fsUnsupported: false,
    fsBusy: false,
    fsPath: '',
    fsParent: '',
    fsEntries: [],
    fsRoots: null,
    fsHome: '',
    fsTruncated: false,
    fsError: '',
  }
  const news = []
  const part = ui.target.install({
    t: (key) => key,
    state,
    handlers: {
      onTargetNew: (choice) => news.push(choice),
      onTarget: () => {},
      onTargetRequest: () => {},
      ...extraHandlers,
    },
    dom: ui.dom,
  })
  part.setTargets([], '', '', workspacesList)
  // The pinned ＋ row opens the panel; the panel opens on level one.
  part.panel.children[1].fire('click')
  const newPanel = part.panel.children[3]
  const options = newPanel.children[1]
  const fields = newPanel.children[2]
  return {
    part,
    state,
    news,
    newPanel,
    options,
    fields,
    error: newPanel.children[3],
    crumbHead: () => newPanel.children[0].children[1],
    backButton: () => newPanel.children[0].children[0],
    /** Click the ＋ 新建工作区 row to enter the creation form. */
    enterCreate: async () => {
      options.children[0].fire('click')
      await ticks()
    },
    crumb: () => fields.children[F.TOOLBAR].children[2],
    up: () => fields.children[F.TOOLBAR].children[0],
    home: () => fields.children[F.TOOLBAR].children[1],
    result: () => fields.children[F.RESULT].children[2],
    badge: () => fields.children[F.RESULT].children[1],
  }
}

/** A host that answers each path from a fixed table, recording every call. */
function hostOf(table, failing = new Set()) {
  const seen = []
  const onBrowseDirs = (path) => {
    seen.push(path)
    if (failing.has(path)) return { ok: false, error: `cannot read ${path}` }
    const answer = table[path]
    if (answer === undefined) throw new Error(`unexpected path ${path}`)
    return { ok: true, entries: [], truncated: false, ...answer }
  }
  return { onBrowseDirs, seen }
}

const TREE = {
  'D:\\coding': {
    path: 'D:\\coding',
    parent: 'D:\\',
    entries: [
      { name: 'app', path: 'D:\\coding\\app' },
      { name: 'zeta', path: 'D:\\coding\\zeta' },
    ],
  },
  'D:\\coding\\app': { path: 'D:\\coding\\app', parent: 'D:\\coding', entries: [] },
  'D:\\coding\\zeta': { path: 'D:\\coding\\zeta', parent: 'D:\\coding', entries: [] },
  'D:\\': { path: 'D:\\', parent: '', entries: [{ name: 'coding', path: 'D:\\coding' }] },
  '': { roots: ['C:\\', 'D:\\'], home: 'C:\\Users\\u' },
  'C:\\Users\\u': { path: 'C:\\Users\\u', parent: 'C:\\Users', entries: [] },
}

const WORKSPACES = [{ id: 'w1', title: 'app', path: 'D:\\coding\\app' }]

/** From the creation form, walk the tree into D:\coding. */
async function walkToCoding(fields) {
  fields.children[F.FS_LIST].children[2].fire('click')
  await ticks()
  fields.children[F.FS_LIST].children[0].fire('click')
  await ticks()
}

test('level one pins ＋新建工作区 first, then the workspaces', async () => {
  const host = hostOf(TREE)
  const { options, crumbHead, backButton } = await installTarget(
    [
      { id: 'w1', title: 'app', path: 'D:\\coding\\app' },
      { id: 'w2', title: 'docs', path: 'D:\\docs' },
    ],
    host,
  )
  await ticks()

  // The head: an icon + text back button on the left, a real breadcrumb on
  // the right, the current segment last.
  assert.equal(backButton().children[0].className, 'icon icon-arrow-back')
  assert.equal(backButton().children[1].textContent, 'targetBack')
  assert.deepEqual(
    crumbHead().children.map((child) => child.textContent),
    ['crumbNewSession', '', 'crumbWorkspace'],
  )
  assert.equal(options.children.length, 3)
  assert.equal(options.children[0].children[0].textContent, 'workspaceNewRow')
  const row = options.children[1]
  assert.equal(row.children[0].textContent, 'app')
  assert.equal(row.children[1].textContent, 'D:\\coding\\app')
  assert.equal(row.title, 'D:\\coding\\app')
})

test('the breadcrumb ancestors navigate, one level per segment', async () => {
  const host = hostOf(TREE)
  const { state, crumbHead, enterCreate } = await installTarget(WORKSPACES, host)
  await enterCreate()

  // 新建会话 › 工作区 › 位置 — the workspace segment returns to level one.
  crumbHead().children[2].fire('click')
  assert.equal(state.newMode, 'default')
  assert.equal(state.newPanelOpen, true)
  // Re-enter, then the session segment closes the panel.
  await enterCreate()
  crumbHead().children[0].fire('click')
  assert.equal(state.newPanelOpen, false)
})

test('one click on a workspace targets that exact record, DSH-style', async () => {
  const host = hostOf(TREE)
  const { news, options } = await installTarget(
    [
      { id: 'w1', title: 'app', path: 'D:\\coding\\app' },
      { id: 'w2', title: 'docs', path: 'D:\\docs' },
    ],
    host,
  )
  await ticks()

  options.children[2].fire('click')
  assert.deepEqual(plain(news), [{ mode: 'existing', workspaceId: 'w2', path: '', title: '' }])
})

test('the ＋ row opens the creation form one level deeper', async () => {
  const host = hostOf(TREE)
  const picker = await installTarget(WORKSPACES, host)
  await ticks()
  await picker.enterCreate()

  assert.deepEqual(
    picker.crumbHead().children.map((child) => child.textContent),
    ['crumbNewSession', '', 'crumbWorkspace', '', 'crumbLocation'],
  )
  assert.deepEqual(host.seen, [''])
  const rows = picker.fields.children[F.FS_LIST].children.map((row) => row.children[0].textContent)
  assert.deepEqual(rows, ['fsHome', 'C:\\', 'D:\\'])
})

test('a host without browsing keeps the workspace list fully usable', async () => {
  // No onBrowseDirs handler at all — the released-Host shape.
  const { part, state, news, options, fields, enterCreate } = await installTarget(WORKSPACES, {})
  await ticks()

  assert.equal(options.children.length, 2)
  await enterCreate()
  assert.equal(fields.children[F.PATH].hasAttribute('f-hidden'), false)
  assert.equal(fields.children[F.HINT].hasAttribute('f-hidden'), false)
  assert.equal(fields.children[F.MANUAL].hasAttribute('f-hidden'), true)

  // Escape walks back to level one, where the workspaces still work.
  part.row.fire('keydown', { key: 'Escape' })
  assert.equal(state.newMode, 'default')
  options.children[1].fire('click')
  assert.deepEqual(plain(news), [{ mode: 'existing', workspaceId: 'w1', path: '', title: '' }])
})

test('the browser opens into the locations view', async () => {
  const host = hostOf(TREE)
  const { fields, result, badge, up, home, crumb, enterCreate } = await installTarget(WORKSPACES, host)
  await enterCreate()

  assert.deepEqual(host.seen, [''])
  const rows = fields.children[F.FS_LIST].children.map((row) => row.children[0].textContent)
  assert.deepEqual(rows, ['fsHome', 'C:\\', 'D:\\'])
  assert.equal(up().disabled, true)
  // The toolbar is icon-only now: the buttons carry their label in the title.
  assert.equal(up().children[0].className, 'icon icon-arrow-upward')
  assert.equal(home().children[0].className, 'icon icon-home')
  assert.equal(home().title, 'fsHome')
  // The directory breadcrumb has no leading word at the locations view.
  assert.deepEqual(crumb().children, [])
  // Nothing is chosen yet: the result is an explicit placeholder, not a guess.
  assert.equal(result().className.includes('is-empty'), true)
  assert.equal(result().textContent, 'fsPickLocation')
  assert.equal(badge().hasAttribute('f-hidden'), true)
  assert.equal(fields.children[F.USE].disabled, true)
  assert.equal(fields.children[F.USE].textContent, 'workspaceChooseLocation')
})

test('rows jump into the tree and the breadcrumb climbs back', async () => {
  const host = hostOf(TREE)
  const { fields, home, up, crumb, enterCreate } = await installTarget(WORKSPACES, host)
  await enterCreate()

  await walkToCoding(fields)
  assert.deepEqual(host.seen, ['', 'D:\\', 'D:\\coding'])
  assert.equal(fields.children[F.FS_LIST].children[0].textContent, 'app')

  // D: › coding: every ancestor is one click. Icon separators read as '' in
  // the text-only map.
  assert.deepEqual(
    crumb().children.map((child) => child.textContent),
    ['D:', '', 'coding'],
  )
  crumb().children[0].fire('click')
  await ticks()
  assert.deepEqual(host.seen, ['', 'D:\\', 'D:\\coding', 'D:\\'])
  // Without the word chip, the locations view is one Up press away.
  up().fire('click')
  await ticks()
  assert.deepEqual(host.seen, ['', 'D:\\', 'D:\\coding', 'D:\\', ''])

  // Home is one button away at any depth.
  fields.children[F.FS_LIST].children[2].fire('click')
  await ticks()
  home().fire('click')
  await ticks()
  assert.deepEqual(host.seen.slice(-1), ['C:\\Users\\u'])
})

test('the result line and the confirm button track the folder and name live', async () => {
  const host = hostOf(TREE)
  const { news, fields, result, enterCreate } = await installTarget(WORKSPACES, host)
  await enterCreate()
  await walkToCoding(fields)

  // Standing in D:\coding with no name: the button adopts that directory.
  assert.equal(result().textContent, 'D:\\coding')
  assert.equal(fields.children[F.USE].disabled, false)
  assert.equal(fields.children[F.USE].textContent, 'workspaceUseAt')

  fields.children[F.NAME].value = 'fresh'
  fields.children[F.NAME].fire('input')
  assert.equal(result().textContent, 'D:\\coding\\fresh')
  assert.equal(fields.children[F.USE].textContent, 'workspaceCreateAt')

  fields.children[F.NAME].value = ''
  fields.children[F.NAME].fire('input')
  assert.equal(result().textContent, 'D:\\coding')
  fields.children[F.USE].fire('click')
  assert.deepEqual(plain(news), [{ mode: 'new', workspaceId: '', path: 'D:\\coding', title: '' }])

  // Enter commits from the name field itself.
  fields.children[F.NAME].value = 'fresh'
  fields.children[F.NAME].fire('input')
  fields.children[F.NAME].fire('keydown', { key: 'Enter' })
  assert.deepEqual(plain(news[1]), { mode: 'new', workspaceId: '', path: 'D:\\coding\\fresh', title: '' })
})

test('a registered directory confirms as that workspace, the way DSH does', async () => {
  const host = hostOf(TREE)
  const { news, fields, result, badge, enterCreate } = await installTarget(WORKSPACES, host)
  await enterCreate()
  await walkToCoding(fields)
  fields.children[F.FS_LIST].children[0].fire('click')
  await ticks()

  // Standing on the registered directory itself: the result line shows that
  // path and nothing was typed into the name field.
  assert.equal(result().textContent, 'D:\\coding\\app')
  assert.equal(badge().hasAttribute('f-hidden'), false)
  assert.equal(badge().textContent, 'workspaceRegistered')
  assert.equal(fields.children[F.USE].textContent, 'workspaceUseAt')
  fields.children[F.USE].fire('click')
  assert.deepEqual(plain(news), [{ mode: 'existing', workspaceId: 'w1', path: '', title: '' }])

  // A name inside it creates a child instead: a different directory, a
  // different outcome, visible before the click.
  fields.children[F.NAME].value = 'sub'
  fields.children[F.NAME].fire('input')
  assert.equal(result().textContent, 'D:\\coding\\app\\sub')
  assert.equal(badge().hasAttribute('f-hidden'), true)
  assert.equal(fields.children[F.USE].textContent, 'workspaceCreateAt')
  fields.children[F.USE].fire('click')
  assert.deepEqual(plain(news[1]), { mode: 'new', workspaceId: '', path: 'D:\\coding\\app\\sub', title: '' })
})

test('registration matches windows paths case-insensitively', async () => {
  const host = hostOf(TREE)
  const { news, fields, result, enterCreate } = await installTarget(
    [{ id: 'w1', title: 'app', path: 'd:\\CODING\\APP' }],
    host,
  )
  await enterCreate()
  await walkToCoding(fields)
  fields.children[F.FS_LIST].children[0].fire('click')
  await ticks()
  assert.equal(result().textContent, 'D:\\coding\\app')
  fields.children[F.USE].fire('click')
  assert.equal(news[0].mode, 'existing')
  assert.equal(news[0].workspaceId, 'w1')
})

test('a folder name that is really a path is refused live', async () => {
  const host = hostOf(TREE)
  const { news, fields, result, enterCreate } = await installTarget(WORKSPACES, host)
  await enterCreate()
  await walkToCoding(fields)

  for (const bad of ['a/b', 'a\\b', '..', '.']) {
    fields.children[F.NAME].value = bad
    fields.children[F.NAME].fire('input')
    assert.equal(result().className.includes('is-invalid'), true)
    assert.equal(result().textContent, 'workspaceNameInvalid')
    assert.equal(fields.children[F.USE].disabled, true)
  }
  assert.equal(news.length, 0)
})

test('a probe failure forces the typed path, and relative paths are refused live', async () => {
  const host = hostOf(TREE, new Set(['']))
  const { news, fields, result, enterCreate } = await installTarget(WORKSPACES, host)
  await enterCreate()

  assert.equal(fields.children[F.PATH].hasAttribute('f-hidden'), false)
  assert.equal(fields.children[F.HINT].hasAttribute('f-hidden'), false)
  assert.equal(fields.children[F.TOOLBAR].hasAttribute('f-hidden'), true)
  // Nothing to browse back to: the toggle is absent, not a dead end.
  assert.equal(fields.children[F.MANUAL].hasAttribute('f-hidden'), true)

  fields.children[F.PATH].value = 'rel\\sub'
  fields.children[F.PATH].fire('input')
  assert.equal(result().className.includes('is-invalid'), true)
  assert.equal(result().textContent, 'workspacePathInvalid')
  assert.equal(fields.children[F.USE].disabled, true)

  fields.children[F.PATH].value = 'E:\\ws'
  fields.children[F.PATH].fire('input')
  assert.equal(result().textContent, 'E:\\ws')
  fields.children[F.USE].fire('click')
  assert.deepEqual(plain(news), [{ mode: 'new', workspaceId: '', path: 'E:\\ws', title: '' }])
})

test('a later browse failure keeps the level and stays confirmable', async () => {
  const host = hostOf(TREE, new Set(['D:\\coding\\zeta']))
  const { news, fields, result, enterCreate } = await installTarget(WORKSPACES, host)
  await enterCreate()
  await walkToCoding(fields)
  fields.children[F.FS_LIST].children[1].fire('click')
  await ticks()

  assert.equal(fields.children[F.FS_LIST].children[0].textContent, 'cannot read D:\\coding\\zeta')
  assert.equal(result().textContent, 'D:\\coding')
  fields.children[F.USE].fire('click')
  assert.deepEqual(plain(news), [{ mode: 'new', workspaceId: '', path: 'D:\\coding', title: '' }])
})

test('manual chosen during the probe keeps manual, and the toggle round-trips', async () => {
  let release
  const reply = new Promise((resolve) => {
    release = resolve
  })
  const seen = []
  const { fields, enterCreate } = await installTarget(WORKSPACES, {
    onBrowseDirs: (path) => {
      seen.push(path)
      return reply
    },
  })
  await enterCreate()
  fields.children[F.MANUAL].fire('click')
  assert.equal(fields.children[F.PATH].hasAttribute('f-hidden'), false)
  release({ ok: true, roots: ['C:\\', 'D:\\'], home: 'C:\\Users\\u', entries: [], truncated: false })
  await ticks()

  // The browse state was adopted, not thrown away: the view stays manual by
  // the user's choice, and the toggle brings the browser back.
  assert.equal(fields.children[F.PATH].hasAttribute('f-hidden'), false)
  assert.equal(fields.children[F.MANUAL].textContent, 'manualToBrowse')
  fields.children[F.MANUAL].fire('click')
  assert.equal(fields.children[F.FS_LIST].hasAttribute('f-hidden'), false)
  assert.equal(fields.children[F.PATH].hasAttribute('f-hidden'), true)
  assert.deepEqual(
    fields.children[F.FS_LIST].children.map((row) => row.children[0].textContent),
    ['fsHome', 'C:\\', 'D:\\'],
  )
})

/**
 * A host that answers the locations view at once and holds every other
 * level until the test releases it, so answers can be made to arrive out of
 * order.
 */
function slowHost() {
  /** @type {Map<string, { resolve: (reply: any) => void, reject: (reason: unknown) => void }>} */
  const held = new Map()
  const onBrowseDirs = (path) => {
    if (path === '') return { ok: true, roots: ['C:\\', 'D:\\'], home: 'C:\\Users\\u', entries: [], truncated: false }
    return new Promise((resolve, reject) => held.set(path, { resolve, reject }))
  }
  /** Settle one held request and let the picker's promise chains run. */
  const settle = async (path, action) => {
    action(held.get(path))
    await ticks()
  }
  return {
    onBrowseDirs,
    answer: (path, reply) =>
      settle(path, (request) => request.resolve({ ok: true, entries: [], truncated: false, ...reply })),
    fail: (path) => settle(path, (request) => request.reject(new Error('offline'))),
  }
}

test('a late answer to an earlier directory never overwrites the latest one', async () => {
  const host = slowHost()
  const { state, fields, home, crumb, enterCreate } = await installTarget(WORKSPACES, host)
  await enterCreate()

  // D:\ is loading (the list says so) when Home is pressed — the one control
  // that stays live while a level is in flight — and the host answers Home
  // first.
  fields.children[F.FS_LIST].children[2].fire('click')
  assert.equal(fields.children[F.FS_LIST].children[0].textContent, 'fsLoading')
  home().fire('click')
  await host.answer('C:\\Users\\u', { path: 'C:\\Users\\u', parent: 'C:\\Users' })
  assert.equal(state.fsPath, 'C:\\Users\\u')
  assert.equal(state.fsBusy, false)

  await host.answer('D:\\', { path: 'D:\\', parent: '' })
  assert.equal(state.fsPath, 'C:\\Users\\u', "D:\\'s late answer is dropped")
  assert.equal(state.fsParent, 'C:\\Users')
  assert.deepEqual(
    crumb().children.map((child) => child.textContent),
    ['C:', '', 'Users', '', 'u'],
  )
})

test('an earlier failure lands only while its request is still the latest', async () => {
  const host = slowHost()
  const { state, fields, home, enterCreate } = await installTarget(WORKSPACES, host)
  await enterCreate()
  fields.children[F.FS_LIST].children[2].fire('click')
  home().fire('click')
  await host.answer('C:\\Users\\u', { path: 'C:\\Users\\u', parent: 'C:\\Users' })

  // D:\ fails after Home already answered: no error, no busy flag.
  await host.fail('D:\\')
  assert.equal(state.fsError, '')
  assert.equal(state.fsBusy, false)
  assert.equal(state.fsPath, 'C:\\Users\\u')
})

test('an answer that lands after the composer reopened is dropped', async () => {
  const host = slowHost()
  const { part, state, fields, enterCreate } = await installTarget(WORKSPACES, host)
  await enterCreate()
  fields.children[F.FS_LIST].children[2].fire('click')

  // Leave and reopen while D:\ is still loading: its answer belongs to the
  // previous open and must not resurrect that level in the fresh panel.
  part.resetForOpen()
  await host.answer('D:\\', { path: 'D:\\', parent: '' })
  assert.equal(state.fsReady, false)
  assert.equal(state.fsPath, '')

  await enterCreate()
  assert.deepEqual(
    fields.children[F.FS_LIST].children.map((row) => row.children[0].textContent),
    ['fsHome', 'C:\\', 'D:\\'],
  )
})

test('Escape walks back one level per press and reopening resets the arm', async () => {
  const host = hostOf(TREE)
  const { part, state, fields, crumbHead, enterCreate } = await installTarget(WORKSPACES, host)
  await enterCreate()
  fields.children[F.FS_LIST].children[2].fire('click')
  await ticks()

  // Creation form → workspace list → out.
  part.row.fire('keydown', { key: 'Escape' })
  assert.equal(state.newPanelOpen, true)
  assert.equal(state.newMode, 'default')
  assert.deepEqual(
    crumbHead().children.map((child) => child.textContent),
    ['crumbNewSession', '', 'crumbWorkspace'],
  )
  part.row.fire('keydown', { key: 'Escape' })
  assert.equal(state.newPanelOpen, false)

  part.resetForOpen()
  assert.equal(state.fsPath, '')
  assert.equal(state.fsReady, false)
  assert.equal(state.newManual, false)
  assert.equal(state.newPath, '')
})
