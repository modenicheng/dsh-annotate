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
import { test } from 'node:test'

import { loadClient, plain } from './client-harness.js'

test('the full URL keeps scheme, port, query string, and hash', async () => {
  const { pageParts } = await loadClient()
  const url = 'https://docs.example.com:8443/guide/install?tab=windows&step=2#download'

  const page = pageParts(url)
  assert.equal(page.full, url, 'nothing about the address is dropped')
  assert.equal(page.label, 'docs.example.com:8443/guide/install', 'the compact label stays host + path')
})

test('two pages that differ only in the query string keep different URLs', async () => {
  const { pageParts } = await loadClient()
  const one = pageParts('https://example.com/pricing?plan=pro')
  const two = pageParts('https://example.com/pricing?plan=team')

  assert.notEqual(one.full, two.full, 'the query string is what tells the two pages apart')
  assert.equal(one.label, two.label, 'the old label could not tell them apart')
})

test('a page with no host shows its own string', async () => {
  const { pageParts } = await loadClient()
  assert.deepEqual(plain(pageParts('about:blank')), { label: 'about:blank', full: 'about:blank' })
  assert.deepEqual(plain(pageParts('')), { label: '', full: '' })
})
