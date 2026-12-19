/**
 * Generate the self-contained classic content-script bundle shipped inside
 * `packages/plugin` for DSH Desktop's host and embedded `<webview>` surfaces.
 *
 * Follows D3: `dsh-marker` is installed from npm as a standalone package whose
 * `files` only contain `packages/plugin/`. Reading `packages/extension` at
 * runtime would fail with ENOENT after install, so this script concatenates the
 * isolated-world `content_scripts` lists from `packages/extension/manifest.json`
 * (minus `platform.js`, which is WebExtension-only) into one committed artifact
 * verified by `scripts/check-sync.mjs`. The `"world": "MAIN"` console hook is
 * not part of it: the bundle is injected into the guest's main world as is.
 *
 * `--check` re-renders in memory and fails when the committed file differs or
 * is missing — the same generated-and-committed contract as
 * `scripts/build-icons.mjs --check`, for a CI or pre-release gate that wants
 * this one artifact on its own.
 *
 *   node scripts/sync-webview-bundle.mjs            # write packages/plugin/src/webview-bundle.js
 *   node scripts/sync-webview-bundle.mjs --check    # verify, exit 1 when stale or missing
 */

import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))

export const EXTENSION_ROOT = join(root, 'packages', 'extension')
export const MANIFEST_PATH = join(EXTENSION_ROOT, 'manifest.json')
export const BUNDLE_PATH = join(root, 'packages', 'plugin', 'src', 'webview-bundle.js')

export const BUNDLE_BANNER =
  '// GENERATED FILE — do not edit. Source: packages/extension/manifest.json + content scripts\n// Regenerate with: pnpm run sync-webview-bundle\n'

const normalize = (text) => text.replace(/\r\n/g, '\n')

/**
 * Resolve the classic content-script list from `manifest.json`: every
 * `content_scripts` group that is not `"world": "MAIN"`, in manifest order,
 * omitting `src/shared/platform.js` (no WebExtension runtime inside DSH
 * Desktop).
 * @param {string} [extensionRoot]
 * @returns {Promise<string[]>}
 */
export async function resolveContentScriptFiles(extensionRoot = EXTENSION_ROOT) {
  const raw = await readFile(join(extensionRoot, 'manifest.json'), 'utf8')
  const manifest = JSON.parse(raw)
  const groups = Array.isArray(manifest?.content_scripts) ? manifest.content_scripts : []
  const list = []
  for (const group of groups) {
    if (!group || group.world === 'MAIN') continue
    for (const entry of Array.isArray(group.js) ? group.js : []) list.push(entry)
  }
  if (list.length === 0) {
    throw new Error('packages/extension/manifest.json has no isolated-world content_scripts.js list')
  }
  return list.filter((entry) => typeof entry === 'string' && entry !== 'src/shared/platform.js')
}

/**
 * Build the deterministic classic-script bundle string from extension sources.
 * @param {string} [extensionRoot]
 * @returns {Promise<string>}
 */
export async function buildWebviewBundle(extensionRoot = EXTENSION_ROOT) {
  const files = await resolveContentScriptFiles(extensionRoot)
  const parts = [BUNDLE_BANNER]
  for (const rel of files) {
    const code = normalize(await readFile(join(extensionRoot, rel), 'utf8')).trimEnd()
    parts.push(`// ── ${rel} ──\n${code}\n`)
  }
  return `${parts.join('\n')}`
}

const invokedDirectly = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  const label = relative(root, BUNDLE_PATH).split('\\').join('/')
  const text = await buildWebviewBundle()
  if (process.argv.includes('--check')) {
    let current
    try {
      current = normalize(await readFile(BUNDLE_PATH, 'utf8'))
    } catch (error) {
      console.error(`sync-webview-bundle: cannot read ${label}: ${error.message}`)
      process.exit(1)
    }
    if (current !== normalize(text)) {
      console.error(
        `sync-webview-bundle: ${label} differs from packages/extension/manifest.json + content scripts; run \`pnpm run sync-webview-bundle\``,
      )
      process.exit(1)
    }
    console.log(`sync-webview-bundle: ok (${label} matches the extension sources)`)
  } else {
    await writeFile(BUNDLE_PATH, text, 'utf8')
    console.log(`synced ${label}`)
  }
}
