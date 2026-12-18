/**
 * Repair injection reads the manifest's isolated-world content scripts.
 *
 * `src/shared/inject.js` is the one place that turns the manifest's
 * `content_scripts` into the file list for `browser.scripting.executeScript`,
 * which the background and the popup use to repair a tab that predates the
 * install. `executeScript` defaults to the isolated world, so a `"world":
 * "MAIN"` group — the console hook — must stay out of that list: injected
 * over here its listeners only work by accident (DOM events and postMessage
 * do cross worlds), which is not what the manifest declares and not where
 * the history wrapper does anything.
 */

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const extensionRoot = dirname(here)

/** The shipped manifest, parsed the way the background gets it. */
async function readManifest() {
  const text = await readFile(join(extensionRoot, 'manifest.json'), 'utf8')
  return JSON.parse(text.replace(/^\uFEFF/, ''))
}

/** Boot `inject.js` into a bare context and hand back `contentScriptFiles`. */
async function loadInject() {
  const sandbox = {}
  sandbox.globalThis = sandbox
  const context = vm.createContext(sandbox)
  const code = await readFile(join(extensionRoot, 'src/shared/inject.js'), 'utf8')
  vm.runInContext(code, context, { filename: 'src/shared/inject.js' })
  const files = sandbox.__DSH_INJECT__?.contentScriptFiles
  assert.equal(typeof files, 'function', 'the module published contentScriptFiles')
  /** @param {any} manifest */
  return (manifest) => JSON.parse(JSON.stringify(files(manifest)))
}

test('the shipped manifest yields the isolated-world scripts and no console hook', async () => {
  const contentScriptFiles = await loadInject()
  const manifest = await readManifest()
  const [isolated, hook] = manifest.content_scripts

  assert.equal(isolated.world, undefined, 'the first group is the isolated world (the default)')
  assert.equal(hook.world, 'MAIN', 'the second group is the MAIN-world hook')
  assert.deepEqual(hook.js, ['src/content/console-hook.js'])

  const files = contentScriptFiles(manifest)
  assert.deepEqual(files, isolated.js, 'exactly the isolated-world list, in manifest order')
  assert.equal(files.includes('src/content/console-hook.js'), false)
  assert.equal(files.includes('src/content/main.js'), true)
  assert.equal(files.includes('src/shared/platform.js'), true)
})

test('a MAIN-world group is skipped wherever it sits, and the rest deduplicates', async () => {
  const contentScriptFiles = await loadInject()
  const files = contentScriptFiles({
    content_scripts: [
      { js: ['hook.js'], world: 'MAIN' },
      { js: ['a.js', 'b.js'] },
      { js: ['b.js', 'c.js'], world: 'MAIN' },
      { js: ['c.js', 'd.js'], world: 'ISOLATED' },
    ],
  })
  assert.deepEqual(files, ['a.js', 'b.js', 'c.js', 'd.js'])
})

test('a manifest without content scripts yields an empty list', async () => {
  const contentScriptFiles = await loadInject()
  assert.deepEqual(contentScriptFiles({}), [])
  assert.deepEqual(contentScriptFiles(undefined), [])
  assert.deepEqual(contentScriptFiles({ content_scripts: [{ world: 'MAIN', js: ['hook.js'] }] }), [])
})
