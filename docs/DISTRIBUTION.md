# Release and distribution

Status: plan, revised 2026-11-19; store metadata and the per-target build landed
2026-11-20. [M5 in PLAN.md](PLAN.md) is the short acceptance list; this document is the
design behind it and the ground truth it has to satisfy. Decisions D14–D16 in
[DECISIONS.md](DECISIONS.md) fix the scope and the compatibility rule this plan
follows.

Implemented on 2026-11-20, ahead of the store submissions: the icon set and its
generator (§3.1 item 6), `_locales/en` + `_locales/zh_CN`, `homepage_url`, the
version alignment to 0.1.2 (§4.1), `scripts/build-extension.mjs` with the two
targets (§4.4), the Chromium runtime seam (§3.1), and the store jobs in
`.github/workflows/release.yml` (§4.6). Reworked on 2026-11-21 into parallel
per-store lanes after v0.1.4's release: one `stores` job that ran every store
serially hid an AMO failure behind `continue-on-error` and reported it only in
a final verdict step (§4.7). What is still manual is everything that requires
an account: the US$5 CWS registration and the Edge product.

Scope: the extension half across browser engines, the host half as a DSH bundle,
and the CI that turns a tag into artifacts. It does not cover DSH releases.

## 1. What "all mainstream engines" means

There is no single "browser" to support, but only two extension platforms are
in scope: Chromium and Gecko. WebKit was evaluated and excluded (D14, §3.3) — it
is an Apple-gated delivery channel that costs US$99/year and a review cycle per
release.

| Engine | Browsers | Extension unit | Store | Account fee | Review |
|---|---|---|---|---|---|
| Chromium | Chrome, Edge, Brave, Vivaldi, Opera, Arc, Yandex | `.zip` | Chrome Web Store (CWS); Edge Add-ons optional | US$5 once (Google), free (Microsoft) | days; longer for `<all_urls>` |
| Gecko | Firefox, Zen, LibreWolf, Waterfox, Floorp | `.zip` / signed `.xpi` | addons.mozilla.org (AMO) or a self-hosted signed XPI | free | hours (unlisted) to days (listed) |

Mobile is a different product, not a smaller desktop:

- **Firefox for Android** runs MV3 extensions but has no keyboard shortcuts
  (`commands` is unavailable on Android) and a different popup surface, so the
  primary `Alt+Shift+A` gesture disappears.
- **Chromium on Android** has no extension support in any mainstream browser.
- **Safari on iOS** is moot twice over: the bridge is loopback-only, so a phone
  cannot reach a `dsh web` bound to the Mac's `127.0.0.1`, and iOS suspends the
  background worker that owns the socket.

**Verdict.** Two packages, two stores, one pipeline. Chromium and Gecko cover the
large majority of desktop users; what remains is the platform seam in §3.1, not
a second product.

## 2. What the current extension assumes

All of the following is accurate for Firefox and wrong or unsupported elsewhere:

1. `packages/extension/manifest.json` declares `background.scripts`
   (lines 26-37). Chromium MV3 requires `background.service_worker` and rejects
   the `scripts` form. Firefox still has no service-worker background
   (`background.service_worker`: Firefox = not supported, Chrome 88+, per MDN
   compatibility data). There must be at least two background shapes, so at
   least two manifests.
2. `host_permissions` lists `ws://127.0.0.1/*` and `wss://…` (lines 21-24).
   Chromium match patterns accept only `http`, `https`, `*`, and `file`
   ([Chrome docs](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns)),
   so Chrome rejects that manifest outright. Firefox tolerates the `ws`/`wss`
   entries, which is why this has not surfaced yet.
3. Every context calls `browser.*` directly. Chrome exposes `browser` only from
   Chrome 148 ([Chrome docs](https://developer.chrome.com/docs/extensions/develop/concepts/browser-namespace));
   until then only `chrome` exists.
4. `background/main.js:29` registers `ns.routing.handleMessage` — an `async`
   function — directly as the `runtime.onMessage` listener. Promise-returning
   listeners only work natively from Chrome 148 (same page). Older Chromium
   closes the channel and the caller sees `undefined`, so every routing reply
   would silently vanish.
5. The event page is kept awake by a 20-second alarm. Chrome clamps alarm
   periods to 30 s minimum, so this cannot be the keepalive there.
6. ~~The manifest has no `icons`, no `_locales`, no `homepage_url`, and a
   description that names Firefox/Zen only.~~ Done 2026-11-20: five PNG sizes
   plus an SVG from one geometry (`scripts/build-icons.mjs`, checked in CI), two
   locales through `__MSG_`, `homepage_url`, and an engine-neutral description.
   The prompt also surfaced a real defect worth recording: the description and
   the store copy must not promise "all browsers" (§5).

None of this is a redesign. It is a platform seam: one adapter, one generated
manifest per target, and a service-worker entry point.

## 3. Engine by engine

### 3.1 Chromium desktop (Chrome, Edge, Brave, Vivaldi, Opera, Arc)

| Item | Finding | Fix | Size |
|---|---|---|---|
| Manifest | `background.scripts` rejected; `ws://` host permissions invalid | generated `manifest.chromium.json` + `sw.js` using `importScripts`; drop the four ws/wss entries | S |
| Namespace | `browser` only on ≥148 | `globalThis.browser ??= chrome` as the first file in every context | XS |
| Messaging | async listener needs `sendResponse` + `return true` below 148 | one `onMessage` adapter used by all three contexts; keep the handler shape | S |
| SW lifetime | 30 s idle termination; WebSocket messages within the window keep it alive since Chrome 116 ([docs](https://developer.chrome.com/docs/extensions/how-to/web-platform/websockets)) | send `{t:'ping'}` from a 20 s interval while authenticated. The host already answers `pong` (`bridge.js:191`), so no protocol change | S |
| Alarms | 30 s minimum | keep the alarm for reconnect/refresh only, never as the keepalive | XS |
| Capture | `captureVisibleTab` (Chrome 5+) and `OffscreenCanvas`/`createImageBitmap` exist in workers; the `new Image()` fallback is already guarded by `typeof document` | verify the OffscreenCanvas path in a real SW | S |
| Permissions | Correction (2026-11-20): the assumption that "`<all_urls>` content scripts already grant URL access" is false in MV3 — `content_scripts.matches` grants no host permission, and `host_permissions` is loopback-only, so reading `tab.url`/`tab.title` needs `tabs` | keep `tabs`, justify it as "route marks to their page" in the listing; the warning stays and the justification must be specific | S |
| Store | CWS, US$5 one-time, review days; `<all_urls>` explicitly slows review | privacy policy, permission justifications, `minimum_chrome_version` | S |

The service-worker lifetime is the only item that touches runtime design, and it
is smaller than it first appears: the client already speaks `ping`/`pong`
(`protocol/src/index.js:84-89`), so an interval that sends the frame that
already exists is enough. `setInterval` inside a service worker is the pattern
Chrome's own guide uses; a 20 s loop is the sanctioned keepalive, not a hack.

Consequence to accept: with a persistent bridge the worker never idles, so the
extension costs a wake-up every 20 s while connected. That is acceptable for a
developer tool connected to a local host, but it should become a preference
("keep the bridge connected") rather than an unconditional behaviour.

### 3.2 Gecko (Firefox, Zen and forks)

Already works and is verified in a real browser (D9, Firefox 159.0). Changes
needed for release, not for porting:

- AMO listed signing, or `browser_specific_settings.gecko.update_url` for a
  self-distributed signed XPI. A store build and a self-hosted build differ by
  one manifest key and one update manifest file.
- Keep `strict_min_version` at the version actually tested; raising it silently
  drops users on ESR.
- The `data_collection_permissions` key (declared 2026-11-20, `"required":
  ["none"]` — the extension collects nothing) is only honoured from Firefox 142,
  so addons-linter warns that our 128 floor predates it. Accepted on purpose:
  128–141 ignore the key, 142+ get the built-in consent prompt, and raising the
  floor to 142 would cut off the current ESR. The warning stays until ESR
  reaches 142.
- Firefox for Android is a separate decision (§5).

### 3.3 WebKit (Safari) — out of scope

Decided 2026-11-19 (D14). Safari is not a third manifest variant: the extension
must live inside a native container app built with Xcode, every release goes
through App Store review, and the Mac App Store is the only channel a normal user
can follow. Distribution outside the store is officially allowed with a
Developer ID signature plus notarization, but in practice it still requires the
"allow unsigned extensions" developer toggle
([Apple forum thread](https://developer.apple.com/forums/thread/782005)) — which
is developer mode by another name. That is US$99/year and a review loop on every
release, for the smallest audience of the three engines.

The porting cost alone would be manageable: `background.scripts` works (14+), so
the Gecko target is a starting point, and the popup, the `commands` suggested
key, `tabs.captureVisibleTab`, and the overlay would need one real Safari pass.
The delivery model is what disqualifies it.

iOS is ruled out separately: the bridge is loopback-only, so a phone cannot reach
the host, and iOS suspends the background worker that owns the socket.

Revisit only if someone funds the account and the per-release review time — and
then as its own track, not as a third target in this pipeline.

## 4. Release engineering

The shape you described — semver tag on main, CI builds, automated publish,
generated changelog — is right. Several details need to change.

### 4.1 One product version, one protocol version

At the time of this decision: `packages/plugin/package.json` was 0.1.1,
`packages/extension/manifest.json` was 0.1.0, `PROTOCOL_VERSION` was 1
(`protocol/src/index.js:13`). Three unrelated numbers guarantee that a release
forgets one.

- One **product version** for both halves, bumped by the release tooling. They
  ship together and are useless apart.
- The **protocol version** stays an independent integer. It changes only when
  the wire changes, and it is negotiated, not derived from the product version.
- `engines.dsh` goes into `packages/plugin/package.json`. DSH refuses the
  install before `pnpm` runs when the requirement is unmet, which is the only
  place that check can happen cheaply.
- `minimum_chrome_version` and `gecko.strict_min_version` are release inputs:
  changing them is at least a minor bump, because it changes who can install.

Version sources that must be bumped atomically: `packages/plugin/package.json`,
`packages/extension/manifest.json`, `packages/extension/amo-metadata.json` (the
version's release notes, which become the store "what's new"), the tag, the
changelog, and (only when the wire changes) `PROTOCOL_VERSION` /
`MIN_PROTOCOL_VERSION` plus the two generated copies.

The two manifests carried 0.1.0 and 0.1.2 until 2026-11-20; the extension now
reads 0.1.2 so that the first store version matches the npm half, and the
one-product-version rule above has a single number to start from.

Note the split of duties: the product version names a release and appears in
store listings; the protocol version is the only thing a connection checks
(§7, D15). Neither is ever compared to the other.

### 4.2 Prereleases never go to a store

Chrome accepts one to four dot-separated integers as a version and nothing else;
`0.2.0-rc.1` cannot be installed. AMO keeps a monotonic version sequence per
add-on ID, so a prerelease uploaded as `0.2.0.1` permanently outranks the
eventual `0.2.0` for that ID. Both facts make prereleases hostile to store
channels, independently of review time.

Policy (D16): a store only ever receives finals, `MAJOR.MINOR.PATCH`, with an
integer manifest version. Prereleases are GitHub pre-releases that interested
users install themselves:

- Chromium: an unpacked directory (developer mode). Without a store there is no
  other way to install it.
- Gecko: a temporary add-on from `about:debugging`, or a signed build under a
  **separate beta add-on ID** (`…-beta@…`). One add-on ID cannot host both
  channels; the beta ID has its own version sequence and update manifest.

The beta artifacts are built from the same tag as the final, never from a
different commit, so "prerelease" means "not published", not "different code".
The documentation has to say plainly that a prerelease install is manual and,
on Firefox, temporary unless the beta build is signed.

### 4.3 Two-phase pipeline: tag builds, release publishes

A single tag → publish chain is the wrong shape because store publishing is
irreversible: a CWS version cannot be deleted, an AMO version cannot be
withdrawn silently, and a signed XPI cannot be un-signed. If the changelog is
wrong or an artifact is broken, the tag is already burned.

Recommended, and as implemented — the triggers are the ones `release.yml`
(`release: published`, `workflow_call`, `workflow_dispatch`) and
`release-please.yml` (`push` to `main`) declare:

```
merge the Release PR (release-please: version bump + changelog)
  └─ release-please tags vX.Y.Z and opens the DRAFT GitHub Release
       └─ workflow_call → verify (CI checks on the tag, version and ancestry gates)
            └─ build artifacts once, checksum, attach to the DRAFT
                 └─ human reviews notes + artifacts, clicks Publish
                      └─ release: published
                           ├─ npm publish (plugin, with provenance)
                           ├─ AMO: upload (listed); the signed XPI is attached to the release
                           ├─ CWS: upload + submit for review
                           └─ Edge: upload + submit (optional)
```

The draft is the human gate. It also decouples "the code is released" from
"the store has reviewed it": a store submission is asynchronous and can sit in
review for days, so the GitHub Release must be publishable before the store
entries are live.

Publishing the draft is the only release approval after the Release PR is
merged. The `release` environment exists to scope the store credentials and
variables, not to add a second gate: it has no required reviewers, so the
lanes start as soon as the release is published.

The implemented pipeline has exactly this shape. `.github/workflows/release.yml`
is only the dispatcher; the lane bodies live in `.github/actions/`
(`build-release-artifacts`, `npm-publish`, `amo-submit`, `cws-submit`,
`fetch-verified-asset`). The release-please workflow_call runs `draft` (a
`workflow_dispatch` replay with `build_draft: true` can run it again); a tag
push runs nothing, because release-please pushes the tag with `GITHUB_TOKEN`
and events it creates start no workflow (triggers below).
Publishing the release runs `channels`, which reduces the store credentials and the
dry-run flag to booleans because secrets may not appear in `if:` conditions, and
then the four lanes `npm ∥ amo ∥ cws ∥ edge`, each gated on its own credentials,
each red on its own failure, with a `summary` job that fails the run once every
lane has had its turn (§4.7). No lane ever waits on another lane. There is no
shared verify job on purpose: every lane verifies itself (the release is
published, its own assets are the checksummed bytes, and the artifact's version
names the tag), so one lane's red never blocks another lane's submission. The
version gates that a shared pre-flight used to run once are now each lane's
first steps; the tag's own CI gate ran at draft time, when the artifacts were
built and attached. The draft job also overlays `.github/actions` from the run
ref (the dispatched branch, or `main` on a release) before using its local
actions, as the publish lanes do: an action fix or a dry-run replay reaches an
already-cut tag while the product tree and scripts still come from the tag.

Triggers:

- `workflow_call` from the release-please workflow — the only build entry.
  release-please merges the Release PR, tags `vX.Y.Z` (force-tag-creation, so
  the tag exists while the release is still a draft), and opens the draft
  release with the changelog as its body; the called draft job then verifies
  the tag, builds, and attaches the artifacts. The call cannot be a tag-push
  event: release-please pushes the tag with `GITHUB_TOKEN`, and events created
  by `GITHUB_TOKEN` do not start other workflows.
- No tag-push trigger, on purpose. A hand-pushed `v*` tag triggers nothing:
  the version bypassed the Release PR review, so it ships no artifacts. This
  is the enforced form of "the tag always follows a reviewed diff"; pair it
  with a `v*` tag protection rule so only release-please can move release
  tags.
- `workflow_dispatch` with an explicit tag for retries, so a failed upload does
  not require re-tagging. `build_draft: true` replays the draft job only;
  `dry_run: true` runs the tag gate and the whole draft build/validation but
  skips the attach, the npm publish, and every store lane.
- `concurrency: { group: release, cancel-in-progress: false }`. Never cancel a
  publishing run.
- Repository rulesets protect `main` (pull requests only, the seven CI checks
  below required, no deletion or force-push) and `dev` (no deletion or
  force-push, no status-check gate so `sync-dev` can fast-forward it). The
  required checks are `test (Node 22)`, `test (Node 24)`, `test (Node 26)`,
  `format`, `extension manifest`, `dependency review`, and `audit production
  dependencies`, all from `ci.yml`. A `v*` tag ruleset so only release-please
  can move release tags is still a follow-up. The `release` environment needs
  no reviewers: anyone who can publish a draft release or dispatch
  `release.yml` for it already holds the release permission the environment
  would ask them to approve.

release-please owns the version bump (`release-please-config.json`, package at
the repository root): it reads the Conventional Commits on `main`, maintains a
Release PR that bumps the root `package.json` and, through the extra-files JSON
updater, `packages/plugin/package.json`, `packages/extension/package.json`,
`packages/protocol/package.json`, and `packages/extension/manifest.json`
($.version) in the same diff, writes the root `CHANGELOG.md`, and records the
version in `.release-please-manifest.json`. The tag then always follows a
reviewed diff that already bumped every version source.

The branch model around it changed without touching it (CONTRIBUTING.md
§Branches): feature PRs target `dev`, and `main` receives only PRs — a
`dev→main` PR for a release, or this Release PR. release-please still reads
`main`, so the version bump lands on `main` alone; the `sync-dev` workflow
fast-forwards `dev` back to `main` after every push there, keeping the two
branches one fast-forward apart instead of forking on the changelog and
version files.

### 4.4 Artifacts

| Artifact | Produced by | Goes to |
|---|---|---|
| `dsh-marker-firefox-<v>.zip` | `zip -r -X` of the firefox target | GitHub Release; AMO upload (listed) |
| `dsh-marker-firefox-<v>.xpi` | AMO, through `web-ext sign --channel listed`; the AMO lane attaches it to the release when AMO returns the signed file (every release since v1.1.0) | GitHub Release — a permanent install for release Firefox |
| `dsh-marker-chromium-<v>.zip` | `zip -r -X` of the chromium target | GitHub Release; CWS upload; Edge upload |
| `dsh-marker-<v>.tgz` | `npm pack` of `packages/plugin` (the package is `dsh-marker`, D23) | GitHub Release; npm |
| `checksums.txt` | SHA-256 over the zips and the tarball; the AMO lane appends the XPI's line | GitHub Release |

Prerelease builds would reuse the same targets, carry a `-beta` suffix in the
artifact name, and use the beta add-on ID in the gecko manifest (design only —
no workflow builds a beta artifact today, §8). They are never uploaded to CWS,
and AMO sees them only as unlisted signing under that ID.

Build both extension targets from one source tree with a small
`scripts/build-extension.mjs` that copies the shared files and writes the
target's `manifest.json` — the same "generated, committed, checked in CI"
pattern as `sync-protocol.mjs` (D3), not a bundler (D1). Each target directory
is copied from a whitelist — `manifest.json` plus the `_locales/`, `assets/`,
`icon/`, and `src/` trees — so `package.json`, `test/`, `dist/`, and any local
build debris (`web-ext-artifacts/`, `*.xpi`, `.tmp-*`) stay out; the release
pipeline re-checks the built directories with `build-extension.mjs --verify`
before zipping (§4.10).

Phase 1 (the draft build) produces both zips, the tarball, and `checksums.txt`
and attaches them to the **draft** release. The publish lanes download those
files and submit the same bytes; they never rebuild them (§4.9). A manual first
submission downloads the same draft asset, so the listing, the release and the
store all describe one build.

### 4.5 Changelog

Conventional Commits are already enforced by the local hooks, so the changelog
is mechanical: release-please maintains `CHANGELOG.md` in the Release PR and
writes the draft release body from the same parsing, in the sections
configured in `release-please-config.json`. Two rules:

- The generated notes are a draft for a human to edit; they become the store
  "what's new" text, which is user-facing and cannot be regenerated after
  submission.
- Keep a hand-written summary section for anything a commit title cannot say
  (protocol changes, required DSH version, store availability).

### 4.6 Store automation

| Store | API | Notes |
|---|---|---|
| npm | `npm publish --provenance` | OIDC trusted publishing; the plugin manager's `updateBundle` only offers updates for packages installed from the registry under their own name |
| AMO | `web-ext sign --channel unlisted` (or `--channel listed`) or the v5 upload API | a listed upload submits for review through the v5 submission API; an authenticated API key can submit the first listed version, and the anonymous version API answers 401 until a listing is public, so the lane's idempotency probe treats 401/404 as "not visible yet" and lets web-ext decide. `--amo-metadata packages/extension/amo-metadata.json` carries the whole listing and must be in the v5 wire format: `categories` is an object of application slug to valid category slugs (listed by `addons.mozilla.org/api/v5/addons/categories/`), and `homepage`/`support_url` are `{lang-code: value}` objects — v0.1.4's submission failed on exactly those three fields being plain strings. Signing of a listed upload is not immediate — poll, do not treat the upload response as "published" |
| CWS | Chrome Web Store API v2 (`:upload`, `:publish`) with an OAuth refresh token | the item must exist in the dashboard first; `:publish` submits for review, it does not publish |
| Edge | Edge Add-ons submission API with a Partner Center API key | Edge also installs CWS items, so this listing is optional and can follow later |

Everything here is a small Node script against a REST endpoint; none of it
justifies a dependency-heavy release toolchain.

### 4.7 Failure handling and idempotency

The realistic failure is a partial release: npm and AMO succeeded, CWS rejected
the package, the tag is spent. Design for it:

- A pre-flight job runs every check the store will run (manifest lint per
  target, size limits, referenced files, icon dimensions, description length)
  before anything is uploaded.
- Each publish step checks whether that version already exists upstream and
  skips instead of failing the run.
- The workflow resumes from `workflow_dispatch` with the same tag; no step may
  depend on a fresh tag.
- The release notes state which channels are live, and the checklist for a
  failed channel is "upload again for the next patch", never "reuse the
  version".

### 4.8 Secrets and permissions

- AMO JWT issuer/secret, CWS OAuth refresh token + item id, and Edge API key
  live as secrets of the `release` GitHub Environment (npm uses OIDC trusted
  publishing and needs none). That environment stages the store credentials;
  it deliberately has no required reviewers, because publishing the draft is
  already the release gate (§4.3).
- `permissions: contents: write` only on the jobs that attach release assets —
  the `draft` job and the AMO lane (signed XPI); every other lane stays at
  `contents: read`, and the npm lane adds only `id-token: write`.
- Pin third-party actions by commit SHA and pin `web-ext` to an exact version.
  The AMO lane does (`web-ext@10.8.0`, `amo-submit`);
  `packages/extension/package.json` still shells out to `npx web-ext` for its
  local `lint`/`run`/`sign` scripts — a maintainer convenience that never
  produces a shipped artifact.

### 4.9 Reproducibility, stated honestly

PLAN.md M5 asked for "release artifacts reproducible from a tag". Stated
honestly, that holds as *verifiable*, not *byte-identical*: the artifacts are
built once from the tag in CI and published with `checksums.txt`, and every
publish lane downloads and verifies those bytes instead of rebuilding (§4.3,
§4.10). A rebuild is not expected to match — the zips are made with `zip -r -X`,
which strips extra fields but keeps each entry's mtime, so two builds of the
same tag differ; the tarball's bytes depend on the npm version that packs it;
and the signed XPI carries AMO's own signature and timestamp. PLAN.md therefore
words the criterion as: built once from the tag with published checksums, the
signed XPI identified by its AMO version and signing hash. Do not promise
byte-identical output, signed or unsigned.

### 4.10 Adjacent infrastructure worth having

Cheap, and directly useful for this repository. The dependency and code
scanning items are wired into CI; the rest are still candidates:

- **Dry run.** `workflow_dispatch` with `dry_run: true` runs the tag gate and
  the draft build (tests, lint, format, manifests, artifacts, checksums) but
  skips the draft attach and every publish lane. Store versions are permanent,
  so the pipeline must be testable without burning one.
- **Validate what ships.** Run `check-manifest` and the store pre-flight against
  the generated target directory and the zip contents, not the source tree. The
  source tree is not the artifact.
- **Dependency updates.** `.github/dependabot.yml` checks npm and GitHub Actions
  weekly. The Actions entry lists `/.github/actions/*` explicitly because
  Dependabot does not recurse into composite actions; `group-by:
  dependency-name` keeps every directory on the same pin. Version-update PRs
  target `dev`; security-update PRs always target the default branch (`main`)
  because GitHub ignores `target-branch` for them, and `sync-dev` reconciles
  those back. Dependabot alerts and security updates are enabled on the
  repository. The global tools installed in workflow steps (`web-ext`, `npm`)
  are not package dependencies and stay manually pinned.
- **Dependency review and audit.** `ci.yml` runs
  `actions/dependency-review-action` on every PR (fails on high severity) and
  `pnpm audit --prod --audit-level high` on every run, which stays cheap with
  one runtime dependency.
- **CodeQL for JavaScript and GitHub Actions.**
  `.github/workflows/codeql.yml` analyzes `javascript-typescript` and `actions`
  on PRs into `main`, pushes to `main`, and a weekly schedule. Dev PRs stay on
  the fast checks in `ci.yml`.
- **A Windows CI job.** The README documents PowerShell paths and the tests are
  path-sensitive, but CI runs `ubuntu-latest` only today.
- **Build provenance.** `actions/attest-build-provenance` for the zips, so a
  downloaded artifact can be tied to the commit and workflow that produced it.
- **Staged rollout on CWS.** Publish a version to a percentage of users, watch
  it, then go to 100%. With store review in the loop this is the only canary a
  store-distributed extension can have.
- **Rollback procedures.** CWS can roll back to a previous published version,
  AMO has version rollback for listed add-ons, and the npm half rolls back with
  `npm deprecate` plus a patch release. Write the three commands down before the
  first release, not during the first incident.
- **`SECURITY.md`.** A disclosure address; reviewers and users both look for it,
  and an extension that reads every page should have one.

Deliberately not worth it here: SBOM generation for a five-file extension,
signed commits (protected tags are enough), a documentation site, and full
end-to-end browser automation on every push. One Playwright Chromium load of the
built target per release, plus a manual Firefox checklist, is the useful subset.

### 4.11 DSH compatibility smoke

A tag build runs the repository's own checks; it cannot tell whether the
plugin still gets past a real host. `.github/workflows/dsh-compat.yml`
installs a published `@deepseek-ai/dsh` into `$RUNNER_TEMP`, links
`packages/plugin` from the checkout into an isolated profile, boots `dsh web`
on 127.0.0.1:3081, and runs the two smoke scripts against it:
`scripts/smoke-origin.mjs` — the extension's own requests over raw
`node:http`, with the `moz-extension://` / `chrome-extension://` Origin the
DSH 0.3 and newer webserver fence refuses
([#64](https://github.com/modenicheng/dsh-annotate/pull/64)) — and
`scripts/smoke-ws.mjs`, the bridge round trip. A unit test cannot boot the
host, and the Node client `smoke-ws.mjs` uses sends no Origin at all, so this
is the only automated check of the host's admission.

It runs on a push to `main` that touches the plugin's runtime files, the
protocol source, the smoke scripts, the workflow, or the toolchain action; it
also runs on `workflow_dispatch`. It does not run on `dev` or on pull requests:
each leg installs about 650 packages from npm, and the integrated `main` tree
is what users run. Dispatch it from Actions → "DSH compatibility" → Run
workflow before a release that touches the plugin's routes, after a DSH release
that changes the webserver, or when an extension user reports a 403. A newly
added workflow can be dispatched only once its file exists on the default
branch, so the first run happens after the first `dev→main` merge that carries
it.

The matrix at the top of the workflow is the list of DSH versions under test,
each paired with the Node major that release requires. Add a row when DSH
ships a release users run; drop one when `engines.dsh` and the README stop
claiming it.

## 5. Support tiers and sequencing

| Tier | Targets | Gate |
|---|---|---|
| T1 | Firefox/Zen via AMO listed | today's behaviour, signed |
| T2 | Chromium desktop via CWS (+ Edge) | platform seam in §3.1 |
| T3 | Firefox for Android | needs a non-keyboard entry point; separate UX pass |
| — | Safari (all platforms), Chromium Android | out of scope (D14) |

Statement discipline: the README and both store listings say "Firefox and
Chromium". No "all browsers" claim. Safari is a documented non-goal, not a
pending target.

## 6. Host bundle distribution

- **The package is `dsh-marker` (D23).** `dsh-annotate` on the public registry
  belongs to another maintainer's element-annotation plugin for DSH previews, so
  the rename is what makes `npm publish` possible and `dsh plugin add dsh-marker`
  unambiguous.
- **The package carries its own metadata.** `repository`, `homepage`, `bugs`,
  and `engines.dsh: >=0.2.0` are set. An `engines.dsh` range is the install-time
  admission check and decides alone — when it is present, DSH ignores
  `peerDependencies` — and it is evaluated with prereleases included, so a
  `0.2.x-rc` runtime passes while an older one is refused before install. The
  range is a floor on purpose: an upper bound would lock every installed copy
  out the day DSH ships a newer minor, and `^0.2.0` carried exactly that
  hidden `<0.3.0` ceiling.
- **Display metadata ships inside the package.** `meta.title`,
  `meta.description`, `docs/DETAIL.md`, and `icon.svg` are read from the
  installed copy and from the registry copy before installation, so every one of
  them must stay in `files`.
- **Publish with provenance (OIDC) from CI** once the package exists, and keep
  versions `saveExact`-friendly; `updateBundle` only offers updates for registry
  packages installed under their own name. §6.1 has the workflow and the one-time
  bootstrap it cannot perform itself.

### 6.1 The release workflow, and the step that cannot be tokenless

`.github/workflows/release.yml` has two phases. release-please opens the
**draft** release for `v*` when it tags, after the Release PR merges; the
`draft` job it then calls verifies the tag (version match, ancestor of `main`,
the CI gate), builds the artifacts, packs the tarball, and attaches everything
to that draft — the workflow never opens a release itself. Publishing that
draft fires the second phase, which downloads the tarball from the release,
checks its checksum, and publishes those bytes with `--provenance`. Nothing
reaches the registry before a human clicks Publish, and `workflow_dispatch`
replays phase 2 for a tag whose publish failed (or, with `build_draft`, a
failed draft build) without burning a new tag. A prerelease never reaches
phase 2 (D16): release-please tags finals only, and the draft build refuses a
non-numeric manifest version before anything is attached.

Authentication is OIDC trusted publishing; no `NPM_TOKEN` exists in the
repository. Three details decide whether it works:

- npm must be 11.5.1 or newer. The lane runs on Node 24 and still installs
  npm, pinned to exactly 11.5.1 (`npm install -g npm@11.5.1`), because the
  runner image's bundled npm is not trusted to be new enough.
- `actions/setup-node` must not receive `registry-url`. With it, setup-node
  writes an `_authToken` line into `.npmrc`, npm prefers that credential over the
  OIDC exchange, and the failure surfaces as `E404` on `PUT`, not as an auth
  error.
- `package.json` `repository.url` must name this repository, or the provenance
  check rejects the publish with `E422`.

**The first publish is the exception.** A trusted publisher is registered on a
package that already exists, so `0.1.x` needs one credential OIDC cannot supply:
either publish that version once by hand from the packed tarball, or add a
granular token as `NPM_TOKEN`, run the workflow once, then delete the secret and
revoke the token. After that, register the publisher — npmjs.com → `dsh-marker` →
Settings → Trusted publishing → GitHub Actions, repository
`modenicheng/dsh-annotate`, workflow `release.yml`, no environment — and delete
`NPM_TOKEN` for good. Granular tokens that bypass 2FA stop working for direct
publishing in January 2027, so that migration is a deadline rather than an
option.

npm's staged publishing (`npm stage publish`, approved with 2FA on npmjs.com) is
the alternative gate if a review inside npm is preferred over the GitHub draft.
Staging needs an authenticated session but not a 2FA prompt, and staging a
package that does not exist yet publishes a `0.0.0-stage` placeholder — so a
maintainer can stage the first version from a logged-in CLI and approve it with
2FA, instead of publishing a real version by hand.

### 6.2 Listing in the community catalog

- **There is no official DSH plugin store to apply to.** DSH ships no index of
  its own: Plugins → Discover reads the index URLs a user configures, and an
  index is a format-1 JSON file on any static host ([plugin
  index](https://deepseek-harness.github.io/deepseek-harness/guide/plugin-market)).
  What "being in the market" means in practice is being in
  [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin),
  which publishes the index users add first
  (`https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json`, mirrored at
  `https://dshmarket.com/index.json`) and which the storefronts read as well.
- **A listing is one upstream file, not a release artifact.** The catalog keeps
  one YAML file per plugin in `data/plugins/` and generates both READMEs and the
  site from it, so a submission never edits the list itself and never conflicts
  with another one. Ours is
  `data/plugins/modenicheng__dsh-annotate--packages-plugin.yml`:

  ```yaml
  url: https://github.com/modenicheng/dsh-annotate/tree/main/packages/plugin
  name: modenicheng/dsh-annotate#plugin
  category: browser
  description: { en: …, zh: … }
  icon: https://raw.githubusercontent.com/modenicheng/dsh-annotate/main/packages/extension/icon/icon-128.png
  ```

  The filename is not a choice — `slugFor(url)` in `scripts/lib/entries.mjs`
  derives it, and CI rejects a mismatch. The `url` points at the subpackage
  rather than the repository root because the root is a private workspace
  without a manifest, and an install command built from a root-pointing entry
  would install nothing. `browser` rather than `tools`: the mark is made in the
  user's own browser window, not in anything DSH renders.
- **The description is a claim that gets read against the code.** It names the
  six `annotate_*` tools and the dependency on the extension, and it leads with
  the difference from the plugins that annotate DSH's own preview or embedded
  browser — several of those are already listed, and an entry that reads as the
  same thing under another name is the one shape that does get sent back.
- **The gate verifies the manifest where the entry points.** A `dsh.bundle` in
  the entry's subpackage is authoritative; a repository that declares only
  `dsh.client` is refused, as is one younger than a day. One PR may add at most
  three entries, and `awesome-lint` plus the site build must pass. Green CI is
  the precondition, not the decision: a maintainer then reads the repository and
  checks every claim in the description.
- **The icon is a storefront tile, and it must be a raster on GitHub hosting.**
  SVG and third-party image hosts are refused, so the tile points at
  `packages/extension/icon/icon-128.png`, which `build-icons.mjs` draws from the
  same geometry as the bundle's `icon.svg`. There is no `screenshots.json` yet:
  storefronts fall back to images in the README, and declaring captures before
  real ones exist is how a listing grows dead links.
- **npm linkage needs nothing declared.** The catalog maps entries to packages
  from the published package's own `repository` field, which already points
  back here; an `npm:` key in the entry is rejected as an unknown field.
- **After the merge, nothing else is needed.** The site and the
  `dsh-plugin-catalog` package rebuild from the same data, and an installed DSH
  caches an index for ten minutes (`cacheTtlMs`) before Discover lists it. Later
  edits change only our own file and only its description. A `held: author`
  label means a maintainer asked for a change: push to the same branch and leave
  one comment saying what changed. The first submission is
  [PR #17568](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/17568);
  until it merges, the repository is installable from its Git URL and from npm,
  but not yet listed.

## 7. Compatibility policy: protocol only (D15)

Decided 2026-11-19. A connection is accepted or rejected on the protocol version
alone. No product version — neither the extension's manifest version nor the
plugin's package version — is compared across the bridge, in either direction.
Product versions name releases; they are not a compatibility signal.

Why: the halves are released on different clocks. npm is instant; CWS and AMO
are not, and review can take days. Any check that couples the two product
versions turns a store review delay into an outage for everyone already
installed — which is what an exact-match protocol check did before the window
landed.

The contract:

- `hello` carries `{ token, protocol }` and never a product version. It already
  carries only the protocol version (`bridge.js`); keep it that way.
- The host accepts a window: `MIN_PROTOCOL ≤ protocol ≤ PROTOCOL_VERSION`. The
  window spans at least the previous protocol version; shrinking it is an
  announced decision, never a side effect of a release.
- `/ext/anno/health` advertises `version`, `minProtocol`, and `caps` so a client
  can explain a mismatch before it connects. The same window rides on the
  locator answer and the endpoint record.
- Differences inside the window are negotiated with `caps` (`hello.ok` and
  health carry them), not inferred from a number.
- The UI says "this extension is too old for the installed plugin" or the
  reverse, with both protocol numbers; it never renders a product-version
  comparison.

`PROTOCOL_VERSION` and `MIN_PROTOCOL_VERSION` live in
`packages/protocol/src/index.js`, are copied by `sync-protocol.mjs` like
everything else, and change only when the wire changes.

**The window shipped dormant (2026-11-21).** Both constants are 1, so this
changes nothing on the wire today: `bridge.js` accepts the window, `hello.ok`
and health carry `minProtocol`, and the extension checks the window before it
opens a socket. The payoff arrives at the next wire change, which bumps
`PROTOCOL_VERSION` to 2 while `MIN_PROTOCOL_VERSION` stays 1 — and only
window-aware extensions survive it, which is the point of shipping the logic
a release cycle early. A pre-window extension still speaks to a windowed host
while both carry version 1.

`engines.dsh` is a different check in a different place: it is package metadata
that DSH evaluates at install time, and it never reaches the socket.

## 8. Estimated effort

| Work | Estimate |
|---|---|
| Platform seam (manifest targets, SW entry, namespace guard, onMessage adapter, ping interval) | 3-5 d |
| Chromium QA (capture, popup, reconnect, pick, permissions audit) | 3-5 d |
| Store assets and listings (icons, screenshots, privacy policy, EN/ZH copy) | 2-3 d |
| Release automation (build matrix, draft release, changelog, npm, AMO, CWS) | 4-6 d |
| Protocol window (`MIN_PROTOCOL`, health, UI states) | landed 2026-11-21 (§7) |
| Beta channel (separate add-on ID, unpacked builds, install docs) | 1 d |

T1+T2 lands in roughly two working weeks, plus the store review calendars, which
run in parallel and cannot be compressed.

## 9. Open questions

1. Is the Chromium target allowed to keep a permanent 20 s heartbeat, or should
   it idle and reconnect on demand? The latter is friendlier to laptops and
   needs a host-side pending-pick queue. **Answered for v1 (2026-11-20): the
   heartbeat ships, Chromium only and unconditionally.** `background/main.js`
   starts a 20 s `setInterval` that sends the `{ t: 'ping' }` frame the protocol
   already carries, and the alarm drops to reconnect plus snapshot refresh at
   Chrome's 1-minute floor; Firefox keeps its 20 s alarm and starts no second
   timer. Turning it into a preference stays open.
2. Does the product want the Edge listing, or is CWS-only (Edge installs CWS
   items) enough for v1?
3. ~~Is the extension's public name settled?~~ Settled by D23: `dsh-marker`
   everywhere a user types it — npm, the plugin row, and both store listings.
   Still open is whether the GitHub repository follows the rename; until it
   does, npm metadata points at `dsh-annotate` and GitHub redirects the old
   URLs.
4. How long does the protocol window stay open — one release cycle, or a fixed
   number of months? The answer becomes `MIN_PROTOCOL_VERSION`'s bump rule.
5. Who reviews and publishes the draft release — a single maintainer, or does it
   need a second pair of eyes before a store submission?
