/**
 * Parse every JavaScript source file in the repository with Node's own parser.
 *
 * The pre-commit hook and CI both need one cheap gate that catches missing
 * braces, stray tokens, and half-written files before tests run. No build step
 * means no compiler: the runtime itself is the parser.
 *
 * One node process parses everything (vm.SourceTextModule is the ESM parser
 * `node --check` uses); spawning a child per file cost ~140 ms of startup each,
 * which made this the slowest check in the hook by an order of magnitude.
 *
 * That parser needs `--experimental-vm-modules`, and this process either has
 * it or not. With it (how the pre-commit hook runs the script) the files are
 * parsed right here: no child process, so the hook also runs inside a confined
 * DSH session, which cannot open the pipes a captured child needs (EPERM).
 * Without it (`pnpm run check`, CI) the same parser runs in one child.
 */

import { execFile } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import vm from 'node:vm'

const run = promisify(execFile)
const root = dirname(dirname(fileURLToPath(import.meta.url)))

/**
 * Directories that never contain hand-written source worth checking. `tmp` is
 * untracked scratch (promo renders, captured profiles): a broken draft there
 * must not redden the hook. The others are tool state (`node_modules`,
 * `.agents` worktrees, `.acl-recovery`) or output (`dist`,
 * `web-ext-artifacts`, `coverage`).
 */
export const SKIP_DIRS = new Set([
  '.git',
  '.acl-recovery',
  '.agents',
  'coverage',
  'dist',
  'node_modules',
  'tmp',
  'web-ext-artifacts',
])
const EXTENSIONS = new Set(['js', 'mjs', 'cjs'])

/**
 * @param {string} directory
 * @returns {Promise<string[]>}
 */
export async function collect(directory) {
  /** @type {string[]} */
  const files = []
  const entries = await readdir(directory, { withFileTypes: true })
  for (const entry of entries) {
    // `.tmp-` scratch — logs, captured profiles, half-written fixes — is never
    // source; a broken one must not redden the pre-commit gate.
    if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.tmp-')) continue
    const full = join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...(await collect(full)))
      continue
    }
    if (entry.isFile() && EXTENSIONS.has(extname(entry.name).slice(1))) files.push(full)
  }
  return files
}

/**
 * Parse every file; one record per file that does not parse. `with` and bare
 * `return` are Script-only syntax, so .cjs files go through vm.Script.
 * @param {string[]} files
 * @returns {Promise<{ file: string, error: string }[]>}
 */
export async function parseFiles(files) {
  /** @type {{ file: string, error: string }[]} */
  const failures = []
  for (const file of files) {
    try {
      const code = await readFile(file, 'utf8')
      if (file.endsWith('.cjs')) new vm.Script(code, { filename: file })
      else new vm.SourceTextModule(code)
    } catch (error) {
      failures.push({ file, error: String(error && error.message ? error.message : error) })
    }
  }
  return failures
}

/**
 * The same parser in a child node started with the flag this process lacks.
 * The child imports this module (a direct run is what checks the repository,
 * so importing is inert) and prints the failures as JSON.
 */
const CHILD = `const { parseFiles } = await import(${JSON.stringify(import.meta.url)})
process.stdout.write(JSON.stringify(await parseFiles(process.argv.slice(1))))`

/** @param {string[]} files @returns {Promise<{ file: string, error: string }[]>} */
async function parseInChild(files) {
  const { stdout } = await run(
    process.execPath,
    [
      '--experimental-vm-modules',
      '--disable-warning=ExperimentalWarning',
      '--input-type=module',
      '-e',
      CHILD,
      '--',
      ...files,
    ],
    {
      cwd: root,
      maxBuffer: 16 * 1024 * 1024,
    },
  )
  return JSON.parse(stdout)
}

/** Collect, parse, and report; sets the exit code when something does not parse. */
async function main() {
  const files = (await collect(root)).sort()
  const failures = typeof vm.SourceTextModule === 'function' ? await parseFiles(files) : await parseInChild(files)

  if (failures.length === 0) {
    console.log(`check-syntax: ok (${files.length} files)`)
  } else {
    console.error(`check-syntax: ${failures.length} file(s) do not parse:`)
    for (const failure of failures) console.error(`\n${failure.file}\n${failure.error}`)
    process.exitCode = 1
  }
}

// Importable for the tests that pin which directories are skipped; only a
// direct run checks the repository.
const invokedDirectly =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()

if (invokedDirectly) await main()
