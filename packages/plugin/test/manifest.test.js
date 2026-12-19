/**
 * The plugin's client manifest against what `client.js` actually loads.
 *
 * `react` is baseline: the browser module table always holds it. Any other
 * module the Client half `require`s must be declared in `dsh.client.external`,
 * or the module system has no row to arrive before the factory runs
 * (`ui-plugin.md`: "declare non-baseline runtime imports in
 * `dsh.client.external`"). A declared row that this DSH build does not have is
 * skipped, so declaring is always safe and never declaring is the only way to
 * be wrong.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const pluginRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const BASELINE = new Set(['react'])

test('every module client.js requires beyond the baseline is declared as a client external', () => {
  const manifest = JSON.parse(readFileSync(join(pluginRoot, 'package.json'), 'utf8'))
  const source = readFileSync(join(pluginRoot, 'client.js'), 'utf8')
  const required = [...source.matchAll(/require\('([^']+)'\)/gu)]
    .map((match) => match[1])
    .filter((id) => !BASELINE.has(id))

  assert.deepEqual(required, ['@deepseek-ai/dsh-client-ui-primitives'], 'the primitives are the one optional import')
  assert.deepEqual(manifest.dsh.client.external, required, 'declared, so the loader can order it before this factory')
  assert.deepEqual(
    manifest.dsh.client.inject,
    ['@deepseek-ai/dsh-client-ui-conversation'],
    'the conversation UI is the one package edge; slots and locale arrive through it',
  )
})
