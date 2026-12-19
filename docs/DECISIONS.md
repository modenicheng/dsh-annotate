# Decisions

Short records of choices that shape the repository. Each one lists the force
behind it and the cost we accept.

## D1 — Plain ESM JavaScript, no build step

**Decision.** Both the DSH bundle and the extension are hand-written ESM
JavaScript loaded as-is. Types are expressed in JSDoc where they earn their
keep; there is no TypeScript, bundler, or transpile stage.

**Why.** The two runtime hosts load raw files: DSH pulls the bundle from a
profile directory and Firefox loads the extension from disk in
`about:debugging`. A build step would add a second copy of every source file, a
watch loop during development, and a way for the committed code to drift from
what actually runs. It would also make the extension impossible to debug from
the browser's own source view without source maps.

**Consequences.** No compile-time type checking; the protocol tests and
`node --check` are the safety net. Refactors that a type checker would catch
must be covered by tests. JSDoc `@type`/`@typedef` annotations are used
liberally, and the linter disables `noExplicitAny` (the code interacts with
untyped DSH host APIs) and `noAssignInExpressions` (the content-script
namespace bootstrap intentionally assigns inside an expression).

## D2 — The host plugin depends on `ws` for the websocket server

**Decision.** `packages/plugin` declares `ws` as its only runtime dependency and
mounts `new WebSocketServer({ noServer: true })` on the DSH host webserver. The
earlier hand-written RFC 6455 implementation in `src/ws.js` was deleted.

**Why.** The first version of this decision was "stay dependency-free so a
profile install works without a registry". That premise was wrong: it was based
on a failed `Invoke-WebRequest` probe of the registry, while `pnpm add ws` in the
same session succeeded — the probe measured .NET's TLS stack, not pnpm's. Once
the offline argument fell, the remaining trade-off is one of correctness against
convenience, and protocol parsers are the wrong place to be original. `ws`
handles UTF-8 validation with the mandatory 1007 close, control-frame size
limits, the close handshake, backpressure, and permessage-deflate; the
hand-written version handled none of those properly.

**Consequences.** Installing the bundle now needs the registry reachable once, and
`link:`-based development needs `pnpm install` in the workspace so the linked
package can resolve `ws`. In exchange the bridge stops owning a protocol parser.
`scripts/smoke-ws.mjs` still exercises the live socket end to end, and the bridge
tests drive a real `ws://` connection rather than a stub.

## D3 — The protocol is one file copied by a script

**Decision.** `packages/protocol/src/index.js` is copied verbatim into
`packages/plugin/src/protocol.js` and
`packages/extension/src/shared/protocol.js` by `scripts/sync-protocol.mjs`. The
copies are committed and checked by `scripts/check-sync.mjs` in CI and the
pre-commit hook.

**Why.** A DSH profile is a separate pnpm workspace, and the extension is loaded
by Firefox with no resolver at all. A workspace dependency would have to be
packed, linked, or installed in both places, and any failure would show up as a
runtime import error in the browser. Copying one dependency-free file makes the
protocol available everywhere the code already is, keeps both sides on exactly
the same version, and works from a fresh clone with no install.

**Consequences.** Generated files exist in git and must never be edited
directly. Forgetting `pnpm run sync-protocol` fails CI with a line-numbered
diff instead of shipping skew. The protocol cannot import anything, including
Node built-ins, because the extension also loads it.

## D4 — Timestamps are ISO-8601 strings

**Decision.** Record timestamps that cross the wire (`createdAt`, `updatedAt`)
are ISO-8601 strings in UTC, produced with `Date.prototype.toISOString()`. The
append-only event log additionally carries a monotonic `seq` for delivery
ordering.

**Why.** ISO strings are JSON-native, unambiguous about timezone, sort
lexicographically, and stay readable in the append-only log when a user debugs
it by hand. Epoch milliseconds would save a few bytes but turn every log line
into a number to decode, and numeric timestamps invite comparing clocks across
machines where only ordering within one store matters.

**Consequences.** Parsing is explicit (`Date.parse`) and validation rejects
unparseable values. Listing sorts the ISO strings lexicographically, which works
because `normalizeRecord` generates UTC strings with fixed precision; a
client-supplied timestamp is only checked for parseability, so sorting imported
records is best-effort. The one legacy exception is `resolution.resolvedAt`,
which still stores epoch milliseconds; it is display metadata, not the record's
canonical timestamp, and moves to ISO when the resolution shape is revised.

## D5 — Development runs in an isolated `anno` DSH profile

**Decision.** Development and manual testing use a dedicated DSH profile named
`anno`, created from the shipped Web template, rather than the user's daily
`web` profile.

**Why.** The plugin mounts a websocket on the host webserver, writes to
`$DSH_HOME/annotations`, and can be toggled many times an hour. Doing that in
the daily profile risks interrupting real sessions, polluting the annotation
queue with test data, and making "is this a plugin bug or my profile?" hard to
answer. A disposable profile can be reset from the template at any time.

**Consequences.** Contributors need one extra profile on disk. The bridge token
and annotation log live under `$DSH_HOME`, not the profile directory, so they
are shared between profiles; only one profile should run the bridge at a time.
A fresh profile is initialised with `dsh --profile anno
--from-default-profile web`.

## D6 — Local hooks instead of Husky and commitlint

**Decision.** Conventional Commits are enforced by `.githooks/commit-msg` and
checked by `.githooks/pre-commit`, enabled with
`git config core.hooksPath .githooks`. No hook framework is installed.

**Why.** The repository has no third-party dependencies by design. Husky and
commitlint would require an install before a contributor can make a first
commit, which contradicts the offline-first goal and adds a toolchain for
twenty lines of shell. `core.hooksPath` is built into Git and works the same in
Git Bash on Windows.

**Consequences.** Each clone runs one documented command to enable the hooks;
Git never enables them automatically. The scripts are POSIX `sh` and keep LF
endings via `.gitattributes`. Contributors who skip the setup still get the
same checks in CI.

## D7 — Biome is pinned as the workspace's single devDependency

**Decision.** Formatting and linting use Biome at one exact version
(`2.4.14`), declared as the workspace's only devDependency
(`@biomejs/biome`) and resolved through the local install: the npm scripts
call `biome` from `node_modules/.bin`, the pre-commit hook prefers
`node_modules/.bin/biome` and only falls back to a pinned `npx` call on a
machine that never ran `pnpm install`, and CI runs `pnpm exec biome check .`.

**Why.** The exact pin keeps the formatter's output stable across machines
and prevents silent style churn. Resolving locally keeps every gate — hooks,
`pnpm run check`, CI — offline after one `pnpm install`, which the earlier
npx-on-demand scheme (D7's original form) could not: it needed the registry
the first time on every machine.

**Consequences.** The workspace carries exactly one devDependency; the
runtime story is unchanged (the plugin still depends only on `ws`). Bump the
pin in `package.json`, the hook's fallback line, and any CI reference
together.

## D8 — The host advertises its scheme; the extension does not guess

**Decision.** `/ext/anno/health` reports `secure` (boolean) and a complete
`wsUrl` (`ws://…` or `wss://…`), computed from the serving socket
(`request.socket.encrypted`), the DSH webserver listener (`protocol` /
`getOrigin()`), or a TLS-terminating reverse proxy (`x-forwarded-proto`, first
value, with `x-forwarded-host` / `Host` for the authority). The extension probes
that endpoint before opening a socket, connects to the advertised URL when it
names the configured host, and falls back to the address saved in the popup when
the probe fails. A scheme typed into the popup (`wss://anno.example.com`) is an
explicit override of the probe, not the normal path.

**Why.** This serves deployments where the bridge is genuinely behind TLS: `dsh
web` with `tls` configured, or a TLS-terminating proxy in front of a plain
listener. Those need `wss://`, while the default local install — `dsh web` on
`127.0.0.1`, no TLS anywhere — must stay on `ws://`. Nothing in the browser can
tell the two apart from a port number: `wss://` against a plain listener and
`ws://` against a TLS one fail the same way, and the console gives no clue which
side is wrong. The host is the only party that knows, so it says it once.

This decision is deliberately *not* the fix for the reported "everything works
except the socket" bug: that was the MV3 default extension CSP upgrading our
`ws://` to `wss://` (D9), which no backend change can repair. Keeping the
negotiation means a real HTTPS deployment works as well.

**Consequences.** Health is now a small public contract: it must stay readable
cross-origin (`access-control-allow-origin: *`), and it reveals the advertised
scheme and URL but still no annotation content. The extension probes `http`
first and only tries `https` when that does not answer, so the default local path
costs one request and never sends a TLS ClientHello to a plain listener. The
answer is cached for ten minutes and invalidated on a failed upgrade, so a host
that switches from plain HTTP to TLS is noticed on the next retry instead of
after the TTL. A reverse proxy must forward the `Upgrade`/`Connection` headers
for `/ext/anno` and set `X-Forwarded-Proto`; without the header the host can only
advertise `ws://`. The manifest needs both schemes and both loopback origins over
HTTPS (so the probe itself is allowed), and reading `x-forwarded-host` means the
health URL follows the client's `Host` header — the extension refuses an
advertised authority that differs from the configured one instead of following
it.

## D9 — The extension declares its own CSP, without `upgrade-insecure-requests`

**Decision.** `packages/extension/manifest.json` declares
`content_security_policy.extension_pages` as
`script-src 'self'; object-src 'self'` instead of inheriting Firefox's MV3
default (`script-src 'self'; upgrade-insecure-requests;`).
`scripts/check-manifest.mjs` fails when the policy is absent or contains
`upgrade-insecure-requests`.

**Why.** This is the root cause of the reported bug. The MV3 default
`upgrade-insecure-requests` rewrites every insecure request the extension makes —
including the bridge's `ws://` and its `http://` health probe — into `wss://` and
`https://`. A plain local host cannot answer either, so the socket never opens
and Firefox prints a CSP message saying the request was upgraded. The failure
looks like a backend/TLS problem, which is what made earlier hypotheses
(HTTPS-Only mode, a missing TLS listener, page CSP) plausible; the actual defect
is one manifest directive. Extensions that "just work" locally either declare
their own policy or are still MV2, whose default does not upgrade requests.

**Consequences.** The extension page CSP is now an explicit, tested part of the
manifest instead of an implicit Firefox default. `script-src 'self'` is kept (and
must not be loosened to `unsafe-eval`/remote code: MV3 rejects it and it would be
its own security bug); only the upgrade directive is dropped, because it is the
one that breaks loopback plaintext. Any future need for `upgrade-insecure-requests`
would have to explain why the bridge no longer talks to a plain local host. The
regression check lives in the manifest job, and the extension boot test pins the
resulting behaviour: with a plain address the health probe goes to `http://` and
the socket URL is `ws://`.

**Verified.** Confirmed in a real browser on 2026-11-18 — Firefox 159.0, the
extension loaded as a temporary add-on from `about:debugging`. With the explicit
policy in place the bridge reaches a plain `dsh web` over `ws://127.0.0.1:…/ext/anno`,
the token handshake completes, and the console no longer prints the "Upgrading
insecure request … to use wss" message. Both gate branches were also exercised by
hand: removing the policy and injecting `upgrade-insecure-requests` each fail
`check-manifest`, and restoring the policy passes it.

## D10 — The mark is the annotation; the comment is optional

**Decision.** An annotation may be sent with an empty comment. The composer's
send button always reads **发送** (`Send`) with a send icon, whether or not the
textarea has words; it never changes into a second send-mark-only label. What
does disable it is the bridge: while the connection is not healthy the button is
disabled and an alert under the textarea states that the host is not connected.
An empty submit produces a normal record with `comment: ''` —
the same shape the protocol already validates, with the anchor, page context, and
crop carrying the payload.

**Why.** Half the value of this bridge is "look at this, right here": a selection,
element, or region is already a complete, self-contained pointer, and a user who
has to invent a sentence before sending one will often send nothing. The comment
adds a request on top of the pointer; it is not a precondition for it. Gating
submit on text also turned the pick flow — where words are irrelevant — into a
special case inside the UI, which is a hint that the gate sat in the wrong place.

**Consequences.** Nothing downstream may assume `comment` is non-empty. The
agent-facing envelope prints `comment: (empty)` instead of a blank line, the badge
card falls back to summarising the anchor, and the popup keeps previewing the
anchor (it already renders a comment only when there is one). The completion
toast differs — **已发送标记（无评论）** versus **已发送批注** — so an empty send
is confirmed rather than silent. The future `dsh-anno:` mention label must also
degrade to `@[批注 · 那段话](…)` with no comment fragment.

## D11 — A `dsh-anno:` mention is resolved, never rewritten

**Decision.** The `agent/pre-step` handler in `packages/plugin/src/mentions.js`
leaves the user's message text untouched and only inserts one extra
`source.kind = 'annotations'` message after it. The mention keeps its canonical
spelling in the transcript.

**Why.** The obvious move is to copy `session-reference`, which rewrites its
mention into readable `@label` text before the model sees it. That is wrong here,
for two reasons found by running it. First, pre-step output is **durable**: the
rewritten text and the context message both appear as `user/message` events in
the session log, so a rewrite does not stay in the model's view — it replaces
what the Client renders. The chip rule matches the wire form `@[…](dsh-anno:…)`,
so rewriting it deletes the chip: the message went back to reading
`测试 @批注 · "Enterprise"`, and the file-reference rule claimed `@批注` instead.
Second, the reason `session-reference` rewrites at all is that its URI is a long
base64 blob; a `dsh-anno:an-20261118-ab12cd` URI is short and readable, so the
model loses nothing by seeing it.

**Consequences.** The durable transcript stays exactly as the user wrote it, and
the Client can render it again after any reload. The model sees both the mention
and the structured annotation, which is redundant on purpose: the mention marks
*where* the citation sits, the context message carries *what* it was. Anything
that later wants the readable form in the transcript would have to change what
the chip rule matches, not what pre-step returns. Recorded after confirming in a
live Web Client that a rewrite silently costs the chip and that the context
message itself does reach the model (D10's `annotations` round trip).

## D12 — A cross-Session mention waits in a durable queue, and never auto-sends

**Decision.** When an annotation carries `routing.sessionId`, the Host stores its
mention in `$DSH_HOME/annotations/pending-mentions.json`. The Web Client polls
`GET /ext/anno/queue?all=1` and appends each entry to the target Session's
composer with `requestDraftInitialization(binding, {whenDraftExists: 'append'})`,
then acknowledges with `POST /ext/anno/queue/ack`. Nothing is sent; the user
decides when the message leaves.

**Why.** Three mechanisms were possible and two are wrong. The Host cannot write
a draft (drafts live in the browser), and sending a message on the user's behalf
would start a turn they did not ask for and could not review — the whole point of
a chip is that it is visible and removable before it counts. Queueing keeps the
browser and the Host in their own lanes: the extension posts an annotation, the
Client adopts it when the Session is in front of the user.

**Consequences.** The queue is durable, capped at 50 entries, idempotent by
annotation id, and pruned of entries whose annotation was deleted. The queue
routes cannot be gated by the bridge token: the page is a different trust anchor,
and handing the GUI the extension's token would be worse than the exposure. They
are gated by `Sec-Fetch-Site: same-origin` instead, which a cross-site request
cannot forge, and both routes are `no-store`. A page that omits the header gets
an honest 403 rather than a guess. The Client poll is a 4 s interval plus
`visibilitychange`; an entry for a Session that is not retained simply waits.

## D13 — The queue's client reader cannot reach a composer through `sessions.binding`/`scope`

**Finding (2026-11-19).** `ctx.sessions.binding(id)` and `ctx.sessions.scope(id)`
both return `undefined` for a Session that is displayed in the Client, so the
first delivery path — `requestDraftInitialization(binding, {whenDraftExists:
'append'})` or `uiConversation.input.for(scope).insertReference(...)` — never
runs. Verified by tracing the reader's own branch into a DOM attribute
(`data-dsh-anno-trace`) after the module realm's console proved invisible to the
page console: the recorded reason is `wait-no-scope` with the target Session open
and its title in the header.

**Consequence.** Delivery is implemented and queued correctly host-side, but does
not land in the composer yet. The remaining seam is a Session-scope Slot
component (`conversation.composer.dock`), whose props carry `sessionId` and whose
input actions are the documented face for programmatic editing — the same
mechanism the built-in QueueDock uses. That is the next step; the polling,
queue, routes, ack, and the picker's data path are all already verified
independently of it.

**Superseded by D17.** The seam is that Slot component, and the write is not the
text append this record assumed.

## D14 — The extension targets Chromium and Gecko; WebKit is out of scope

**Decision.** The browser extension supports Chromium and Gecko. Safari is not a
target: no App Store listing, no Xcode project, no macOS runner, and no
WebKit-specific branch in the release pipeline.

**Why.** WebKit's cost is the delivery model, not the port. The extension must
ship inside a native container app built with Xcode, every release re-enters App
Store review, and outside the Mac App Store the install still requires Safari's
"allow unsigned extensions" developer toggle. That is US$99/year plus a review
calendar per release, for the smallest of the three audiences. iOS is impossible
independently: the bridge is loopback-only, so a phone cannot reach the host, and
iOS suspends the background worker that owns the socket. Porting would be days
rather than weeks (`background.scripts` works in Safari 14+), which is exactly
why the decision has to be about distribution rather than capability.

**Consequences.** "All mainstream browser engines" becomes "Chromium and Gecko"
in the README, the store listings, and the compatibility matrix; Safari becomes
a documented non-goal so nobody waits for it. The release pipeline builds two
extension targets, and the platform seam is designed for two engines instead of
being generalized for three. Revisiting requires someone to fund the Apple
account and the per-release review time, and would be its own track.

## D15 — A connection is negotiated by protocol version only

**Decision.** The bridge accepts or rejects a connection on the protocol version
alone. It never compares product versions — neither the extension's manifest
version nor the plugin's package version — in either direction. `hello` carries
`{ token, protocol }`; the host accepts
`MIN_PROTOCOL ≤ protocol ≤ PROTOCOL_VERSION`; `/ext/anno/health` advertises both
bounds plus `caps`; differences inside the window are negotiated with `caps`.

**Why.** The halves are released on different clocks: the DSH bundle updates
through npm in seconds, while the extension waits for store review, which can
take days. An exact-match check turns that delay into an outage for every
already-installed extension, which is what `bridge.js` did. Product versions
name releases; using them as a compatibility signal tied an install artifact to
a runtime contract that changes on a different schedule.

**Consequences.** `PROTOCOL_VERSION` and the new `MIN_PROTOCOL_VERSION` are
protocol constants, copied into both consumers like everything else and bumped
only when the wire changes. Keeping the previous version accepted is a standing
obligation: dropping it is an announced decision, not a release side effect.
`engines.dsh` stays, but as an install-time admission check in package metadata;
it never reaches the socket.

## D16 — Prereleases are not published to a store

**Decision.** No prerelease version goes to any store. Stores receive finals
only, `MAJOR.MINOR.PATCH` with an integer manifest version. Prereleases are
GitHub pre-releases that users install themselves: an unpacked directory for
Chromium, and for Firefox either a temporary add-on or a signed build under a
separate beta add-on ID.

**Why.** Chrome's version format is one to four dot-separated integers, so
`0.2.0-rc.1` cannot be installed at all — and a prerelease numbered `0.2.0.1`
sorts after `0.2.0`. AMO keeps a monotonic version sequence per add-on ID, so
that same prerelease would permanently outrank the final release for that ID.
Both are properties of the stores rather than of the release tooling, and both
make "just publish the rc" impossible.

**Consequences.** Two channels with two identities: the release ID, a
`…-beta@…` ID whose version sequence is independent, and an unpacked Chromium
build that has no identity at all. Beta artifacts are built from the same tag as
the final, so the difference is publication, never code. The documentation must
state that a prerelease install is manual and, on Firefox, temporary unless the
beta build is signed.

## D17 — A mention reaches the composer as a reference chip, written from that Session's own dock

**Decision.** The Web Client's half becomes one Session-scope Slot component
(`conversation.input.dock`, entry id `dsh-anno-queue`). It is mounted only for
the Session the user is looking at, it pulls `GET /ext/anno/queue?session=<id>`,
and it writes the whole document through `inputActions.setDraft({ text,
references })`. Each queued mention joins `references` as
`{ source: 'reference', ref: <mention>, clipboardText: <mention>, offset, length,
label }`, appended after the last line of whatever the draft already holds. The
`?all=1` fan-out and its `requestDraftInitialization` / `insertReference` paths
are gone.

**Why.** A composer is a Lexical editor, and a chip is a `ReferenceChipNode`
decorator — not text. Appending the mention as text (what D12 described) puts
`@[批注 · "…"](dsh-anno:…)` on screen as raw characters: the user cannot see what
they are about to send, which is the one thing a chip exists to prevent.
`setDraft` is the only plugin-facing write that rebuilds decorators, because it
is the same call the composer uses to restore a persisted draft. Its declared
type is `string`, but its implementation takes `DraftInput` — `resolveDraftInput`
routes a structured snapshot to `restoreDraft`, which constructs the chip nodes.
That is a type-level narrowing of a real capability, so it is recorded here
rather than hidden: if a future release drops it, this is the line to re-verify.

**Why that source name.** Submit serializes every chip through the codec of the
`@` source that owns it and *refuses the message* when no owner registers that
name (`serializeReference` → "no serializer for reference source"). Registering
one of our own would put a second entry in the `@` menu; using the product's
`reference` source costs nothing, because its codec is the identity: the sent
text is exactly the mention, which is what the transcript renders back into a
chip and what the Host parses at `agent/pre-step`. The chip carries no
`appearance`, so the composer draws its `@` marker instead of a file or session
icon — an annotation is neither, and the marker keeps the shipped glyph set
untouched (D9's reasoning about not inventing product chrome).

**Consequences.** Delivery happens when the Session opens, which is the moment
the mention becomes visible and removable — the queue is not a backlog, and a
Session the user is not looking at is never written. A composer that is busy
(`phase !== 'plain'`) or holding a command claim, whose chip is not part of
`references`, is left alone and retried on the next poll; a mention the draft
already carries is acknowledged rather than inserted twice, so a lost
acknowledgement repairs itself instead of duplicating. The write replaces the
document, so the caret lands at the end of it — acceptable because appending is
the only thing being asked for.

**Guarded (2026-12-19).** The dock's pulls are serialized — one queue read in
flight, and a request that arrives meanwhile (the mount and the stream's `open`
ask within the same tick) becomes one deferred read after it — and the write is
abandoned whole, nothing written and nothing acknowledged, when
`inputActions.captureInsertion().draftRev` shows the editor has moved past the
`input` snapshot the plan was composed from. Both guards answer the same
weakness: the plan is composed from the `input` React last committed, while
`setDraft` is a wholesale replacement with no compare-and-swap of its own. Two
reads answering out of order could compose the later plan from a snapshot that
predated the earlier write's chip and overwrite it with its entry already
acknowledged; a keystroke landing during a read was overwritten the same way.
`captureInsertion` is the one verb on the actions face that reads the editor
synchronously, so its `draftRev` is the guard; a `setDraft` that takes a
revision is the thing to ask DSH for. A dock unmounting mid-read writes
nothing.

**Verified** on a live `dsh web` (3099): a routed annotation produced
``@ 批注 · “chip delivery”`` in the editor as one atomic chip, sending it put the
canonical mention in the message, the transcript drew it with the region glyph,
and the model answered with the annotation's page, quote, intent, and comment —
so the chip, the wire form, and the Host context all agree.

## D18 — The Host routes an untargeted annotation to the Session the Client says it is showing

**Decision.** The Client half reports the Session it is showing with
`POST /ext/anno/focus` (body `{sessionId}`), which is what mounting
`conversation.input.dock` means: that Session's own dock. The Host keeps the
report durably in `$DSH_HOME/annotations/focus.json` with the moment it was made,
and uses it twice:

1. `GET /ext/anno/sessions` answers `defaultSessionId` with the focused Session
   while that Session is still listed, and only falls back to the most recently
   active one when it is not.
2. An annotation that arrives with no `routing.sessionId` adopts the focused
   Session at `onCreated`, the record is patched so the stored annotation says
   where it went, and the mention is queued for it.

A report older than six hours is discarded, and an annotation with
`routing.source: 'agent'` never adopts it: neither is the user pointing at their
own page.

**Why.** D12 and D17 fixed *how* a mention reaches a composer but not *which*
Session it belongs to, and that gap is what a user hits: the overlay's default
came from the catalog ordered by activity, and the most recently active Session
is frequently not the one on screen (it may belong to another profile entirely).
An annotation submitted without touching the picker was stored with
`routing: {source: 'user'}` and never queued at all — the user marked a page,
sent, and nothing appeared anywhere. Routing the untargeted case is also what
makes an annotation from an older overlay, or one whose catalog request failed,
still arrive: the decision no longer depends on the overlay having succeeded.

**Why the Client owns the fact.** Browser focus is not visible to the Host and
not visible to the extension either. The Client is the only participant that
knows which conversation is on screen, and its dock mounting *is* that knowledge —
so the report costs one `POST` per mount and needs no extra Slot.

**Consequences.** Two tabs of the same Session each hold their own draft, so a
delivery must not be consumed by a background tab: the dock skips its pull (and
its focus report) while `document.visibilityState === 'hidden'`. The report is a
hint rather than authority — a stale one loses to nothing, and a name the catalog
does not list loses to activity — so a deleted or filtered-out Session can never
become the default. `?all=1` on the queue route is gone: a Session-addressed pull
is the only reader, and a fan-out has no composer to write into.

**Verified** on a live `dsh web` (3099): with the window showing `Greeting`, a
create with `routing: {source: 'user'}` and no session id was patched to
`session-0c40e529…`, queued, and delivered into that composer as a chip;
`/ext/anno/sessions` answered `defaultSessionId` with the same id while the most
recently active Session was a different one.

## D19 — The chip's hover card reads one annotation back from the Host, and every field is the click-time snapshot

**Decision.** Hovering a cited annotation opens the product's own `HoverCard`
primitive (`require('@deepseek-ai/dsh-client-ui-primitives')`) around the chip,
in its `inline` layout, and the card's body is read on demand from
`GET /ext/anno/item?id=<id>`; the crop comes from `GET /ext/anno/image?id=<id>`,
which streams the stored attachment bytes. Both routes are same-origin only, like
the queue. The projection they serve is `describeAnnotation` in
`packages/plugin/src/presentation.js`: page title and URL, the quote or the
element (tag, text, role, name, a few styles), the comment, intent, state, time,
and the crop's size. Reads are cached per page, so a card is fetched once.

The annotation also gained `snapshot: {at, rect, viewport}`: the overlay freezes
the viewport, the scroll offset, and the crop rect at the moment of the click, and
the *record* carries them. `cropRectFor` now returns that frozen rect instead of
re-measuring the live element at submit time.

**Why the primitive.** `HoverCard` is the exact interaction an official reference
gets — 500 ms open delay with a shared "warm" group, a bridge so the pointer can
travel into the card, Escape, a `document.body` portal, and viewport-aware
placement with flip — and it is already wrapped around user text by
`UserText`'s `HoverCardGroup`, so our chip joins the same group instead of
inventing a second hover model. The `require` is guarded: a release that renames
the module leaves the chip working with the mention as its `title` tooltip, and
`data-dsh-anno-hovercard` on the document element says which case is live.

**Why a read route rather than the mention text.** A chip only knows its id and
label; the transcript may be months old and the record lives in the Host's log.
Putting the payload in the mention would rewrite what the model reads (D11) and
would still be stale the moment the comment is edited. The queue entry therefore
stays `{id, mention, label}` and the card asks for the record it needs.

**Why the snapshot.** The card, the label, and the crop all describe one instant.
Re-reading the page at submit time — the previous behaviour for the crop — let a
scroll between the click and the send move the screenshot off the anchor, so the
screenshot and the quote silently described two different moments. A frozen frame
also survives the element being replaced, which is the common case on any page
that re-renders.

**Consequences.** The composer's own chip is the product's `ReferenceChipNode`
with `title={label}` and only three accepted `appearance` values; there is no
seam for a custom glyph or a hover hook, so the card exists on the transcript
chip and the composer chip keeps the shipped marker (D17). An annotation from a
build before this one has no `snapshot`; the card then shows the record's
`createdAt` and the crop the Host stored, and nothing is invented to fill the
gap.

**Verified** on a live `dsh web` (3099): hovering the transcript chip opened the
portalled card with the stored crop (`/ext/anno/image?id=…` served the PNG), the
page title, `127.0.0.1:3099/`, the quote, the comment, and
`bug · open · 11/19 19:32 · 截图 57 KB`; the routes answered 403 without
`sec-fetch-site: same-origin`.

## D20 — Discovery is a loopback locator, not a proxy

**Status.** Implemented in M4.5a — `packages/plugin/src/locator.js` — and
consumed since M4.5b by `packages/extension/src/background/discovery.js`.
Design in [DISCOVERY.md](DISCOVERY.md).

**Decision.** When the host's bound port is not `3080` and the bind address is
IPv4 loopback, the plugin opens a second, tiny HTTP listener on
`127.0.0.1:30810–30812`. It answers exactly one request —
`GET /ext/anno/locate` — with the host's current origin, a per-process
`instanceId`, and timestamps. It carries no token, no annotation data, and no
websocket. It is not a proxy and it does not mount a second bridge.

**Why.** A fixed address is the only thing a browser extension can use to find a
host whose port moves, but the fixed address does not have to carry data. A
websocket proxy would be a second implementation of the wire protocol (close
codes, ping/pong, frame caps, backpressure) on the critical path, holding the
token itself and needing its own client check because the token can no longer
admit the client. A second bridge listener avoids the relay but duplicates
`/ext/anno/health`, the upgrade route, and every route added later under
`/ext/anno/*`. A locator moves one string and leaves the bridge as the only data
path. The asymmetry is also what the security model already assumes: the port is
visible to every local process (`netstat`, `ss`), the token is not.

**Consequences.** The repository's "no extra port" property becomes "no extra
port on the default deployment"; a non-default host reserves one of three
loopback ports. The locator is a new unauthenticated surface whose contract is
deliberately narrow and must stay that way: `GET` only, stateless, no CORS
header, a `Host` allowlist against DNS rebinding, `no-store`, IPv4 loopback
only, and no field that could ever be confused with a secret. If a future
feature needs the locator to return more, that is a new decision. The extension
needs no manifest change: `http://127.0.0.1/*` already covers every port.

## D21 — The endpoint record carries the address; the token keeps one home

**Status.** Implemented: M4.5a wrote and removed the record
(`packages/plugin/src/discovery.js`), and M4.5b added the popup's address-only
import.

**Decision.** On every start the plugin writes
`$DSH_HOME/ext-bridge-endpoint.json` — mode `0600` on POSIX, atomically renamed,
removed on clean shutdown only when it still carries this process's
`instanceId`. It holds the origin, the `instanceId`, the profile label, and
timestamps, and **never the token**. The popup can import it through a file
picker or a drop to fill the address; the token stays what it is today, pasted
once from `$DSH_HOME/ext-bridge-token`, which remains the only file on the host
that holds it. A token-bearing record, a token import, and a native-messaging
host are all out of scope.

**Why.** A browser extension cannot read files, so the port-in-a-file idea is
only half a mechanism until something reads the file; the cheapest reader that
needs no installation is the user, through a file input. That same constraint
decides the token question: a second copy of it in the record would only help
if the extension could read the file — which it cannot without a
native-messaging host installed per browser and per OS, a cost this project is
not taking on. Without that host, duplication buys nothing and costs
permanently: a second secret to rotate, audit, and accidentally share, and a
second answer to "where does the token live?". The token is stable, so the
paste is a one-time cost; the address is not, so the record and the locator
carry it instead.

**Consequences.** Desktop onboarding is unchanged from today for the token — one
paste — and the address needs no action at all after that. The record is useful
exactly when the locator is not: all three ports taken, a non-loopback bind, an
IPv6 loopback bind, and tooling or support sessions that want to know where the
host is. It is not sensitive, so it is documented as such rather than as a
secret. Two profiles share one path, so the record describes the most recently
started instance and the locator is the live view; that is why the extension
ranks instances and why the record's origin is only a fallback. Zero-paste
remains reachable through a native-messaging host, but as a new decision that
would read `ext-bridge-token` directly rather than widening this one.

## D22 — Discovery is triggered by the port, not by "is Desktop"

**Status.** Implemented in M4.5a: `shouldLocate()` in
`packages/plugin/src/discovery.js`, called from `packages/plugin/index.js`.

**Decision.** The locator starts when the bound port is a number, the bind
address is IPv4 loopback, the port is not `3080`, and the plugin config
`discovery` is not `off` — in that order of checks. There is no detection of the
Desktop application, no profile-name check, and no dependency on a launcher
environment variable.

**Why.** Desktop is one cause of a moving port, not the condition. A run with
`--port 0` produces exactly the same problem, and so does any custom `--port`;
tying the fix to the product would leave those users with the manual popup. A
Desktop marker is also outside this repository: it would be an undocumented
contract with an application whose launcher we do not own, and it would fail
silently the day it changed — while the port is a fact the plugin already has.

**Consequences.** Every non-default host exposes the locator, which is the intent;
the stock `127.0.0.1:3080` deployment stays exactly as it is today. Two cases
stay manual and are documented rather than guessed at: a host bound to a
non-loopback interface (the extension has no permission for that origin) and an
IPv6 loopback bind (the locator is IPv4). `dsh --profile <name> --port 0` doubles
as the test harness for the whole feature on any OS, so the Desktop application
does not have to be installed to verify it.

## D23 — The product is `dsh-marker`; the wire keeps its `anno` vocabulary

**Decision.** The npm package, the `cordis.patch.yml` row, the extension's
manifest name, the AMO/CWS listings, and the prose in this repository say
`dsh-marker`. The wire does not change: `/ext/anno/*` routes, the `annotate_*`
tools, the `dsh-anno:` mention scheme, the `anno.*` storage keys, and the local
`anno` development profile keep their names.

**Why.** `dsh-annotate` is not a free name: another maintainer publishes an
element-annotation plugin for DSH's own preview under it, so
`dsh plugin add dsh-annotate` installs that package and `npm publish` from this
repository is refused. A scope or a longer `dsh-*-annotate` variant keeps the
collision in the one place users type. `dsh-mark` reads as Markdown here —
`dsh-markdown`, `dsh-marktext`, and `dsh-better-markdown` already occupy that
word in this ecosystem — and `dsh-browser-pick` names the agent-initiated pick,
which is the secondary flow, overloads `pick` (the overlay's three mode labels
and the Session target picker already use it), and sits beside
`dsh-browser-use`, the `browser_*` tools, and two browser-control extensions
already listed as "dsh browser …" on AMO. `marker` is the artifact the user
actually sees: the numbered tag pinned over the anchor.

The wire keeps `anno` because `dsh-anno:` mentions are persisted in Session
logs. Renaming the scheme would strand every stored transcript and every
`@[批注 · …](dsh-anno:…)` chip; routes, tool names, and storage keys are
internal contracts with the same failure mode at smaller scale, and no user
reads `/ext/anno`.

**Consequences.** Two vocabularies coexist deliberately: the product says
marker, the wire says anno. New wire names stay in the `anno` family rather
than mixing `mark_*` with `annotate_*`. The locator's `app` value and the
endpoint record's `app` field moved to `dsh-marker` while the feature is still
unreleased, so no compatibility window is owed; after the first store upload the
gecko id `dsh-marker@modenc.top` is fixed. Corrected 2026-11-20, before any
store upload: the id had carried a fabricated `modenic.top` since the original
extension commit (85acbef); the owner's domain is `modenc.top`, and the id was
fixed while it was still free to change. The GitHub repository is still named
`dsh-annotate` and its URLs still resolve, so npm metadata points there until it
is renamed separately.

## D24 — The Host nudges the page; the queue stays the only delivery path

**Decision.** The Web Client opens one server-sent event stream per page,
`GET /ext/anno/events` (same-origin, no token). The Host publishes
`{ t: 'mention', sessionId }` after a mention is queued, and the mounted dock for
that Session answers by reading `GET /ext/anno/queue?session=…` and
acknowledging it exactly as before. The 4 s poll becomes a 30 s repair interval
plus the existing mount, visibility, and stream-reconnect pulls. Separately, the
catalog answers titles in three tiers — the Session summary's projection hints,
this module's memo, then a bounded fold for the rows a response will draw — and
the Host warms that read once at mount instead of folding every Session log per
request.

**Why.** Two seconds is not a network problem on loopback. The queue endpoint
answers in 2–5 ms and the catalog took 1.3–2.9 s for 39 rows with a 38 MB corpus,
because the one lane with a human latency budget was the only pure-pull lane:
`client.js` asked every 4 s, so a mention that was ready immediately waited
0–4 s (2 s on average) for the page to look. The Host already knows the moment
something was queued; it simply had no way to say so. SSE is the smallest
channel that fixes that: one direction, native `EventSource` reconnection, the
same `Sec-Fetch-Site: same-origin` gate the queue and focus routes already use,
and no new handshake, frame protocol, or token exposure. A page websocket would
have reimplemented all of that for an uplink the page does not need (it posts
focus and acks over HTTP).

**Why the event carries no payload.** The queue is the authority and the page
must acknowledge what it consumed; sending the mention inside the event would
create a second delivery path with its own retry and dedupe rules. A nudge that
names the Session keeps one path: the frame decides *when*, `GET /queue` decides
*what*, and a frame lost to a hidden tab, a restart, or a reconnect is repaired
by the next pull rather than lost. That is also why the repair interval stays:
it costs nothing while idle and makes a missing event cost up to 30 s instead of
a delivery.

**Why the catalog changed too.** Delivery was not the only wait: the picker
folded the title of every Session from its complete log on each request, so the
first open after the extension's 15 s cache expired blocked on the whole corpus.
The Host already folds titles into the Session projection and persists the cache
under `$DSH_HOME/storages/session_projcache`; `SessionSummary.projections.values.title`
carries it for zero I/O. Reading that first turns the hot path into a memory
read, and the bounded fold only exists for Sessions whose hint is absent. The
same reasoning covers the summary list (1 s) and the title memo (5 min): a
picker needs a snapshot, not a query engine.

**Consequences.** `EVENTS_PATH` joins the protocol constants (copied by
`scripts/sync-protocol.mjs`); no frame shape changed, so `PROTOCOL_VERSION` does
not move and an older extension keeps working — the page half is served by the
Host, so the two halves upgrade together with the bundle. The stream is capped
(32 pages) and drops a client that stops draining, because a page that will not
read its own events must not grow the Host. Focus reports now rewrite
`focus.json` on change and, for the same Session, at most every ten minutes:
the route is called on every window focus, and refreshing a hint that already
says the same thing is I/O for no reader. A page without `EventSource` (an older
embedding, a non-browser harness) keeps the pre-push behaviour through the
repair poll and records `data-dsh-anno-trace="no-eventsource"`.

**Relationship to D12 and D17.** Their "the Client poll is a 4 s interval"
sentence describes the delivery *trigger*, which is what this record replaces.
The queue, the chip write through `setDraft`, the acknowledgement, the
`Sec-Fetch-Site` gate, and the no-auto-send rule are unchanged.

## D25 — Session creation is online, token-gated, and never queued

**Decision.** The overlay's "new session" target creates its conversation
through one POST route (`/ext/anno/session-create`) gated by the bridge token,
exactly like the session catalog. Three workspace modes: `default` (no
location — the controller resolves the deployment default, the same path as
the Client's own new-session button), `existing` (`workspaceId`, the Session
joins that workspace), and `new` (an absolute path plus optional title, the
workspace registry creates the directories recursively and resolves
idempotently, then the Session joins it). Creation is deliberately not queued
offline: a session that does not exist yet has no outbox entry to replay, so
the route answers or fails while the composer is still open and the annotation
stays unsent in the browser.

**Consequences.** `SESSION_CREATE_PATH`, `SESSION_CREATE_MODES`,
`validateSessionCreateRequest`, and the workspace body limits join the
protocol constants (synced to both consumers); no websocket frame or record
shape changed, so `PROTOCOL_VERSION` does not move and an older extension
simply never sends the new message. The `/ext/anno/sessions` response gains a
`workspaces` array so the picker's two arms cost one request. The Host
publishes `{ t: 'session', sessionId }` on the event stream after a create;
the Client half follows it and switches the page to that session when the
build exposes a selection hook, and otherwise the mention chip waits in the
queue until the user opens the session by hand — the queued delivery, the
acknowledgement, and the no-auto-send rule are untouched (D24). A blank
session created but never sent into is covered by the controller's blank
reuse: nothing is leaked by an abandoned gesture.

## D26 — The new workspace's path is assembled from host-known locations, never picked in the browser

**Decision.** The 新建工作区 arm stops asking for a hand-typed absolute path,
and the replacement is deliberately not a browser file picker: no
cross-browser picker yields an absolute path (Chromium hides it from every
input and `showDirectoryPicker` returns no path; Firefox's `mozFullPath` is a
non-standard privileged leftover), and a deployment can put the Host on
another machine entirely, where the browser's filesystem is the wrong
namespace to choose from. Stage one assembles the path from what the picker
already holds: the registered workspaces' paths and their parents become
anchor rows, the user types at most the new folder's name, and the content
script joins the two with the anchor's own separator. Stage two adds one GET
route (`/ext/anno/dirs`), token-gated like the catalog, answering one
directory level — directories only, symlinks skipped, bounded — plus a roots
answer (home and drive roots); the extension treats any non-OK answer, 404
from an older Host included, as "not there" and falls back to stage one.

**Consequences.** Stage one ships as one store review: no protocol file, no
background message, no Host route, and the `anno.session.create` body is
unchanged, so an npm release is not part of its critical path. Stage two is
additive in exactly the D25 sense — constants and a shared absolute-path
validator join the protocol source and sync to the copies, but no frame or
record shape changes and `PROTOCOL_VERSION` stays 1 — so the plugin can go
out through npm first and light the browser up whenever store review clears,
with no window in which either half breaks: an old extension never calls the
route, an old Host answers 404 into the anchor fallback. The route's
disclosure stays narrower than the powers its token already grants
(`session-create` accepts any absolute path): directory names only, one
level per request, no files, no metadata, no symlink targets. The typed
absolute path survives as a demoted "advanced" input, because a remote host
and a machine before DSH's first run have no anchors to offer.

**Revision (M4.7c, before any of it shipped).** Stages one and two never
reached a release, and browser-QAing them exposed that the flow classified
what is fundamentally one thing — picking a directory — into a taxonomy
(默认/已有/新建, then anchors/browse/manual) whose intermediate states hid the
one fact the user actually cares about: the absolute path. The arm is
redesigned flat before first release, keeping both wire stages: one directory
browser, opened directly by ＋ 新建会话, starting from the locations view
(registered workspaces, home, drives — every row a jump, never a silent
confirm); the result line and the confirm button always name the exact
absolute path being acted on; registration is a property of the directory
shown as an inline badge, and confirming a registered directory sends
`existing` + id exactly as DSH's own workspace picker would, so any other
path sends `new`. The anchor mode is deleted (nothing shipped with it; an old
Host now degrades straight to the typed path), and the typed path gains
client-side validation from the same shared protocol rules the Host
enforces. The registered workspaces keep a one-click list — that part of the
M4.6 flow was right, it is client-side catalog data that works on every Host,
and one click is exactly how DSH itself targets an existing workspace — and
the panel mirrors the session picker's own shape: the ＋ 新建工作区 row pinned
first, the creation form one level deeper. No wire surface changes: both
stages' routes and bodies are exactly as stage two defined them.

## D27 — DSH Desktop host & `<webview>` surfaces ship inside `packages/plugin` with a pre-generated bundle and host-scoped privileges

**Context.** DSH Desktop (`dsh-app://app/`) embeds a sidebar `<webview>` browser
alongside its own Electron renderer. Users working inside Desktop want to
annotate both the host workspace and embedded `<webview>` pages without
installing a separate browser extension or adding a fourth npm package (D1).
At the same time, an embedded `<webview>` loads arbitrary third-party pages, so
it cannot share the trust level of the DSH host page or the browser extension's
isolated world.

**Decision.**
- **Pre-generated bundle inside `packages/plugin` (D1, D3).**
  `scripts/sync-webview-bundle.mjs` concatenates the classic content scripts in
  `packages/extension/manifest.json` load order (excluding `platform.js`) into
  `packages/plugin/src/webview-bundle.js`. `scripts/check-sync.mjs` enforces
  parity. At runtime `/ext/anno/webview/bundle.js` reads this co-located file
  directly, so `npm pack ./packages/plugin` works standalone with no sibling
  monorepo lookup.
- **Same-origin HTTP RPC + nudge-only SSE (D24).** Desktop surfaces communicate
  through page-gated `/ext/anno/webview/rpc` and subscribe to `/ext/anno/events`
  for payload-free nudges (`anno.nudge`, `pick.nudge`), pulling authoritative
  state (`anno.picks`, `anno.query`) over HTTP. Regular web browsers
  (`protocol !== 'dsh-app:'`) skip desktop mounting entirely (zero observers or
  polling). Active Desktop presence is tracked via `anno.desktop.presence`
  heartbeats rather than raw SSE client counts, preserving `annotate_pick`
  fast-fail on regular web sessions; answering a pick broadcasts `pick.cancel`
  to dismiss banners on every other surface.
- **Guest isolation and privileged host mediation.** `/ext/anno/webview/rpc`
  defaults to `surface: 'guest'` (fail-closed), restricts guests to a minimal
  allowlist (`anno.content.ready`, `anno.query`, `anno.status`, `anno.submit`,
  `anno.pick.result`), requires a non-empty `guestUrl` matching `sameDocument`,
  persists `anno.pick.result` answers through `bridge.createRecord()` with the same `guestUrl` check, and strips untrusted `routing.sessionId`. Single-record deletion from a guest
  and bulk clear from the host HUD execute on the privileged `host` path
  (`anno.mutate` with `expectedUrl` ownership verification, and host-only
  `anno.clear`). Guest injection uses an independent random `hostKey`
  (`configurable: false`) and `nonce`, refuses to install `__DSH_ANNO_BRIDGE__`
  over preexisting accessors or non-configurable properties, deletes
  `window.__DSH_ANNO_BRIDGE__` immediately after closure capture, and prefers
  the captured bridge over `window.chrome.runtime`.
- **Screenshots and context menu.** Before calling Electron's
  `webview.capturePage(rect)` on guest `anno.submit` and `anno.pick.result`, the host sends
  `anno.capture.hide`, waits two animation frames, captures, and restores via
  `anno.capture.restore`. The `dsh-app:` host renderer has no native screenshot
  API exposed by DSH's preload, so host-surface annotations submit DOM/text
  anchors without inventing a DOM rasterizer dependency (D1). Desktop surfaces
  expose a bubble-phase context menu only on non-editable, non-selected targets
  where the page did not call `preventDefault()`; browser extensions are
  unaffected.

**Consequences.** Because `<webview>` injection runs via `executeJavaScript` in
the guest page's main world (no preload / isolated world from the plugin side),
a malicious page that patches JavaScript builtins before injection remains
within the same-world threat model. The bootstrap hardening raises the bar
against casual page scripts, while the server-side guest allowlist, `guestUrl`
binding, and session-routing strip remain the authoritative security boundary.
