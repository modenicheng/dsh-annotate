/**
 * `scripts/check-syntax.mjs` decides which files the pre-commit gate parses.
 * The directories it skips are a rule, not an implementation detail: a scratch
 * file holding a broken draft must not redden the hook, and a source file must
 * never be skipped by accident. The script has no package of its own and the
 * test glob only covers each package's `test` directory, so the test lives
 * next to the build-script tests in the extension package.
 */

import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

import { SKIP_DIRS, collect } from '../../../scripts/check-syntax.mjs'

/** The rule, spelled out: adding or removing a skipped directory is a decision. */
const SKIPPED_DIRECTORIES = [
  '.git',
  '.acl-recovery',
  '.agents',
  'coverage',
  'dist',
  'node_modules',
  'tmp',
  'web-ext-artifacts',
]

test('check-syntax skips scratch, build output, dependencies, and worktrees — and nothing else', async () => {
  assert.deepEqual([...SKIP_DIRS], SKIPPED_DIRECTORIES)

  const root = await mkdtemp(join(tmpdir(), 'dsh-marker-check-syntax-'))
  try {
    const files = [
      'packages/x/src/a.js',
      'packages/x/test/a.test.js',
      'packages/x/b.mjs',
      'packages/x/c.cjs',
      'packages/x/d.ts',
      'scripts/e.mjs',
      'docs/f.md',
      'README.md',
      ...SKIPPED_DIRECTORIES.flatMap((directory) => [`${directory}/broken.js`, `${directory}/nested/deeper.js`]),
      '.tmp-broken.js',
      'packages/x/.tmp-draft.js',
    ]
    for (const path of files) {
      await mkdir(dirname(join(root, path)), { recursive: true })
      await writeFile(join(root, path), 'this is not (valid javascript', 'utf8')
    }

    const collected = (await collect(root))
      .map((file) =>
        file
          .slice(root.length + 1)
          .split('\\')
          .join('/'),
      )
      .sort()
    assert.deepEqual(collected, [
      'packages/x/b.mjs',
      'packages/x/c.cjs',
      'packages/x/src/a.js',
      'packages/x/test/a.test.js',
      'scripts/e.mjs',
    ])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
