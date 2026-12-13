/**
 * The page line on the chip's hover card.
 *
 * Two pages that differ only in their query string or hash — paginated views,
 * SPA tabs, anchor targets — are different pages, and a card that shows only
 * host + path makes them look identical. The card therefore shows the full
 * URL; the compact label survives only as the title fallback for an untitled
 * page.
 */

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const CLIENT = join(dirname(here), 'client.js')

/**
 * Load `pageParts` out of `client.js`. The file only hands its helpers to the
 * Host at registration time, so the declaration is cut out and evaluated on
 * its own in a fresh VM context; the module-scope `URL` stands in for the
 * browser's.
 */
async function loadPageParts() {
  const source = await readFile(CLIENT, 'utf8')
  const start = source.indexOf('function pageParts(url) {')
  assert.ok(start > 0, 'client.js still defines pageParts')
  const end = source.indexOf('\n    }\n', start)
  assert.ok(end > start, 'pageParts has a body')

  const context = vm.createContext({ URL })
  vm.runInContext(`${source.slice(start, end + '\n    }\n'.length)}\n;globalThis.pageParts = pageParts`, context)
  return context.pageParts
}

test('the full URL keeps scheme, port, query string, and hash', async () => {
  const pageParts = await loadPageParts()
  const url = 'https://docs.example.com:8443/guide/install?tab=windows&step=2#download'

  const page = pageParts(url)
  assert.equal(page.full, url, 'nothing about the address is dropped')
  assert.equal(page.label, 'docs.example.com:8443/guide/install', 'the compact label stays host + path')
})

test('two pages that differ only in the query string keep different URLs', async () => {
  const pageParts = await loadPageParts()
  const one = pageParts('https://example.com/pricing?plan=pro')
  const two = pageParts('https://example.com/pricing?plan=team')

  assert.notEqual(one.full, two.full, 'the query string is what tells the two pages apart')
  assert.equal(one.label, two.label, 'the old label could not tell them apart')
})

test('a page with no host shows its own string', async () => {
  const pageParts = await loadPageParts()
  // The results come from the VM realm, so compare them as plain values.
  const plain = (url) => ({ ...pageParts(url) })
  assert.deepEqual(plain('about:blank'), { label: 'about:blank', full: 'about:blank' })
  assert.deepEqual(plain(''), { label: '', full: '' })
})
