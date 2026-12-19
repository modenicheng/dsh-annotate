/**
 * dsh-marker — Web Client half.
 *
 * Turns the canonical `@[批注 · 那段话](dsh-anno:an-20261118-ab12cd)` mention into
 * one atomic chip inside a user message, the same way `@session` renders. The
 * chip is display only: it never invents navigation, and the annotation body
 * stays out of the transcript — the Host attaches that at `agent/pre-step`.
 * Hovering the chip opens the product's own `HoverCard` with what the user
 * marked and the crop the browser took, read back from the Host on demand.
 *
 * It also answers the reverse question: which Session is this page showing. The
 * Host needs that to default an annotation's target to the conversation the user
 * is actually looking at.
 *
 * This file is a classic script, not a module: it registers a lazy factory with
 * the page's module table, which is the only supported shape for a Client half.
 */

window.__ModuleLoader__.load({
  id: 'dsh-marker',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Sticky matcher for one canonical mention; shared shape with the Host parser. */
    const WIRE = /@\[((?:\\.|[^\\\]\n])*)\]\(dsh-anno:([A-Za-z0-9_-]+)\)/uy

    /** The Host's push channel: one stream per page, however many Sessions it shows. */
    const EVENTS_PATH = '/ext/anno/events'

    /**
     * The repair interval, not the delivery path.
     *
     * A nudge from {@link EVENTS_PATH} is what makes a queued mention arrive
     * immediately; this poll only exists for the case a nudge cannot cover — a
     * stream that was down (or absent) while something was queued. It is slow on
     * purpose: it is a safety net, so a missed event costs a wait instead of a
     * lost delivery.
     */
    const REPAIR_POLL_MS = 30_000

    /** Queue, focus, and annotation reads the Host serves to the page it serves. */
    const QUEUE_PATH = '/ext/anno/queue'
    const QUEUE_ACK_PATH = '/ext/anno/queue/ack'
    const FOCUS_PATH = '/ext/anno/focus'
    const ITEM_PATH = '/ext/anno/item'
    const WEBVIEW_BUNDLE_PATH = '/ext/anno/webview/bundle.js'
    const WEBVIEW_RPC_PATH = '/ext/anno/webview/rpc'
    const WEBVIEW_POLL_ACTIVE_MS = 120
    const WEBVIEW_POLL_IDLE_MS = 400
    const WEBVIEW_POLL_MAX_MS = 1000
    const CAPTURE_TIMEOUT_MS = 2000
    const GUEST_ALLOWED_RPC = new Set([
      'anno.content.ready',
      'anno.query',
      'anno.status',
      'anno.submit',
      'anno.pick.result',
    ])
    const DSH_CHARCOAL_FALLBACK = Object.freeze({
      '--text-dim': '#a1a1aa',
      '--chrome': 'rgba(24, 24, 27, 0.96)',
      '--chrome-solid': '#18181b',
      '--panel': '#121214',
      '--ink': '#e4e4e7',
      '--ink-hi': '#fafafa',
      '--ink-soft': '#d4d4d8',
      '--ink-faint': '#a1a1aa',
      '--ink-sep': '#52525b',
      '--mute': '#71717a',
    })

    /**
     * The reference chip's own declarations, copied from the product's
     * `ReferenceChip` stylesheet (`refChip` / `refIcon`): an inline run in the
     * business colour with a one-em glyph. Kept as literal declarations rather
     * than `var()` aliases because those class names are hashed per build.
     *
     * The card's frame belongs to the product's `HoverCard`; only what goes
     * inside it is styled here.
     */
    const CSS = `
.dsh-anno-chip {
  display: inline;
  max-width: 100%;
  margin: 0 2px;
  color: var(--dsw-alias-state-business-primary);
  font-weight: 500;
  white-space: inherit;
  overflow-wrap: anywhere;
  text-align: inherit;
}
.dsh-anno-chip-glyph {
  width: 1em;
  height: 1em;
  margin-right: 4px;
  vertical-align: -0.125em;
}
.dsh-anno-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  line-height: 1.5;
  text-align: left;
  white-space: normal;
}
.dsh-anno-card-shot {
  display: block;
  width: 100%;
  max-height: 132px;
  object-fit: cover;
  object-position: top left;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, currentColor 14%, transparent);
}
.dsh-anno-card-page {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.dsh-anno-card-title {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-anno-card-url {
  color: var(--dsw-alias-label-secondary);
  /* The whole URL, wrapped rather than ellipsised: a truncated address is what
     makes two different pages read as the same one. */
  white-space: normal;
  overflow-wrap: anywhere;
  user-select: text;
}
.dsh-anno-card-mark {
  margin: 0;
  padding-left: 8px;
  border-left: 2px solid color-mix(in srgb, currentColor 22%, transparent);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.dsh-anno-card-mark[data-kind="element"] {
  font-family: var(--dsw-font-markdown-code-block, ui-monospace, monospace);
  font-size: 11px;
}
.dsh-anno-card-comment {
  color: var(--dsw-alias-label-primary);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.dsh-anno-card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
}
.dsh-anno-card-tag {
  padding: 0 5px;
  border-radius: 4px;
  background: color-mix(in srgb, currentColor 12%, transparent);
}
`

    /**
     * The product's primitives, when this build exposes them.
     *
     * `HoverCard` is the exact interaction an official reference gets — open
     * delay, hover bridge, Escape, body portal, viewport-aware placement — so the
     * chip uses it rather than a lookalike. A build that renamed the module
     * leaves the chip working, with its mention as the fallback tooltip.
     */
    const primitives = (() => {
      try {
        return require('@deepseek-ai/dsh-client-ui-primitives')
      } catch {
        return undefined
      }
    })()
    const HoverCard = typeof primitives?.HoverCard === 'function' ? primitives.HoverCard : undefined

    /**
     * The dictionary namespace this plugin owns on the Client locale registry.
     *
     * The chip's seat is registered under it, so the renderer hands the chip
     * the active locale's `t` (and re-renders it on a locale switch). The
     * `locale/*.json` files beside `package.json` are a different mechanism —
     * the Host reads their `meta` for the plugin page — and are not reachable
     * from this script, so the card's own words live here.
     */
    const NS = 'dsh-marker'

    /**
     * The card's own words, in both baseline locales the registry requires
     * (a namespace registers `zh` and `en` together; every other locale falls
     * back along its chain to `en`). `{name}` placeholders are the
     * registry's own template form.
     */
    const STRINGS = {
      zh: {
        'card.loading': '读取批注…',
        'card.failed': '这条批注读不出来了（{reason}）',
        'card.shotAlt': '批注 {id} 的截图',
        'card.shot': '截图 {size}',
        'card.mark.region': '区域 {width}×{height}',
      },
      en: {
        'card.loading': 'Reading annotation…',
        'card.failed': 'This annotation can no longer be read ({reason})',
        'card.shotAlt': 'Screenshot of annotation {id}',
        'card.shot': 'Screenshot {size}',
        'card.mark.region': 'Region {width}×{height}',
      },
    }

    /**
     * Fill a dictionary template. The same replacement the registry applies,
     * so a card rendered before `apply` bound the registry (or by a renderer
     * that handed the seat no `t`) still reads in English rather than in keys.
     * @param {string} template
     * @param {Record<string, unknown>} [params]
     */
    function fill(template, params) {
      if (params === undefined) return template
      return template.replace(/\{(\w+)\}/gu, (match, name) => (name in params ? String(params[name]) : match))
    }

    /**
     * The registry's bound translate function, once `apply` has one. Stable
     * identity per namespace, reads the active locale at call time — the form
     * for callers outside React; a rendered chip takes the `t` prop instead,
     * which is what re-renders it on a switch.
     * @type {(key: string, params?: Record<string, unknown>) => string}
     */
    let translate = (key, params) => fill(STRINGS.en[key] ?? key, params)

    /** @param {string} label */
    function unescapeLabel(label) {
      return label.replace(/\\(.)/gu, '$1')
    }

    /** Record one line of state on the document element, for support and tests. */
    function mark(attribute, value) {
      try {
        document.documentElement.setAttribute(attribute, value)
      } catch {
        // A document without a root element is not a page we can serve.
      }
    }

    /**
     * Record the last delivery decision on the document element.
     *
     * This module's realm has no console of its own (its output never reaches
     * the page), so the only place a diagnostic can land where a human — or an
     * automation — can read it is the page's own DOM.
     * @param {string} reason
     */
    function trace(reason) {
      mark('data-dsh-anno-trace', reason)
    }

    /**
     * One event stream per page, shared by every mounted Session dock.
     *
     * The stream carries an event *name*, never the queue's contents: a `mention`
     * frame says "this Session has something waiting", and the reader still
     * fetches `GET /ext/anno/queue?session=…` and acknowledges it. That keeps one
     * delivery path — the pushed frame only decides *when* it runs — so a lost
     * frame degrades to the repair poll instead of a lost mention.
     *
     * @type {Set<(event: any) => void>}
     */
    const STREAM_LISTENERS = new Set()
    /** @type {any} */
    let stream = null

    /** @param {any} payload */
    function emitStreamEvent(payload) {
      for (const listener of [...STREAM_LISTENERS]) {
        try {
          listener(payload)
        } catch {
          // One listener's failure must not silence the others.
        }
      }
    }

    /** Open the stream if it is not open yet. */
    function openStream() {
      if (stream !== null) return
      const Source = window.EventSource
      if (typeof Source !== 'function') {
        trace('no-eventsource')
        return
      }
      const opened = new Source(EVENTS_PATH)
      stream = opened
      opened.onmessage = (message) => {
        let payload
        try {
          payload = JSON.parse(message.data)
        } catch {
          return
        }
        if (payload === null || typeof payload !== 'object') return
        emitStreamEvent(payload)
      }
      // A reconnection is a first-class moment, not a retry: it is exactly when
      // events may have been missed, so listeners catch up on `open`.
      opened.onopen = () => {
        trace('events-open')
        emitStreamEvent({ t: 'open' })
      }
      // `EventSource` retries on its own; recording it is all this needs to do.
      opened.onerror = () => {
        trace('events-error')
      }
    }

    /**
     * Listen for the Host's nudges, opening the stream on first use.
     * @param {(event: any) => void} listener
     * @returns {() => void} unsubscribe
     */
    function listenForEvents(listener) {
      STREAM_LISTENERS.add(listener)
      openStream()
      return () => {
        STREAM_LISTENERS.delete(listener)
      }
    }

    /** Close the page's stream (plugin disposal). */
    function closeStream() {
      STREAM_LISTENERS.clear()
      const opened = stream
      stream = null
      try {
        opened?.close()
      } catch {
        // A stream that already failed has nothing left to close.
      }
    }

    /**
     * Find the nearest annotation mention at or after `from`. Mentions carry
     * their own label, so no Host read is needed to draw one.
     */
    const annoRule = {
      id: 'anno',
      order: 20,
      match(text, from) {
        for (let start = text.indexOf('@', from); start >= 0; start = text.indexOf('@', start + 1)) {
          WIRE.lastIndex = start
          const found = WIRE.exec(text)
          if (found === null) continue
          return {
            id: 'anno',
            start,
            end: start + found[0].length,
            data: { id: found[2], label: unescapeLabel(found[1]) },
          }
        }
        return undefined
      },
    }

    /**
     * The region glyph: a selection frame with corner handles and a centred
     * bar, drawn at the product's regular one-pixel stroke once scaled to 1em.
     * Decorative, so it inherits the chip's colour and stays out of the tree.
     */
    function RegionGlyph() {
      return h(
        'svg',
        {
          class: 'dsh-anno-chip-glyph',
          width: 16,
          height: 16,
          viewBox: '0 0 24 24',
          fill: 'none',
          xmlns: 'http://www.w3.org/2000/svg',
          'aria-hidden': 'true',
        },
        h(
          'g',
          {
            fill: 'none',
            stroke: 'currentColor',
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            strokeWidth: 1.5,
          },
          h('path', { d: 'M7.5 4.5h9m-9 15h9m-12-12v9m15-9v9' }),
          h('rect', { width: 3.5, height: 3.5, x: 2.75, y: 2.75, rx: 1 }),
          h('rect', { width: 3.5, height: 3.5, x: 17.75, y: 2.75, rx: 1 }),
          h('rect', { width: 3.5, height: 3.5, x: 2.75, y: 17.75, rx: 1 }),
          h('rect', { width: 3.5, height: 3.5, x: 17.75, y: 17.75, rx: 1 }),
          h('rect', { width: 7.5, height: 3.5, x: 8.25, y: 10.25, rx: 1.25 }),
        ),
      )
    }

    /**
     * Annotation reads, cached per page: a card is asked for once and then
     * answered from memory, because the record never changes underneath a
     * transcript.
     *
     * @type {Map<string, { status: 'loading' | 'ready' | 'failed', item?: any, error?: string, at?: number }>}
     */
    const ITEMS = new Map()
    /** In-flight reads, so a hover and a prefetch share one request. @type {Map<string, Promise<any>>} */
    const READING = new Map()

    /**
     * How long a failed read stays cached.
     *
     * A ready record is a fact and is kept for the page's life. A failure is
     * not: the Host may simply have been restarting. It is kept only long
     * enough that a hover does not retry on every frame, and the next hover
     * after this long asks again.
     */
    const FAILED_READ_TTL_MS = 30_000

    /** @param {string} id */
    function readAnnotation(id) {
      const known = ITEMS.get(id)
      if (known !== undefined && known.status !== 'loading') {
        if (known.status === 'failed' && Date.now() - (known.at ?? 0) >= FAILED_READ_TTL_MS) ITEMS.delete(id)
        else return Promise.resolve(known)
      }
      const pending = READING.get(id)
      if (pending !== undefined) return pending
      const request = fetch(`${window.location.origin}${ITEM_PATH}?id=${encodeURIComponent(id)}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      })
        .then(async (response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const body = await response.json()
          if (body?.ok !== true || body.item === undefined) throw new Error('unreadable')
          const entry = { status: 'ready', item: body.item }
          ITEMS.set(id, entry)
          return entry
        })
        .catch((error) => {
          const entry = { status: 'failed', error: String(error).slice(0, 80), at: Date.now() }
          ITEMS.set(id, entry)
          return entry
        })
        .finally(() => READING.delete(id))
      ITEMS.set(id, { status: 'loading' })
      READING.set(id, request)
      return request
    }

    /** @param {number} bytes */
    function readableBytes(bytes) {
      if (!Number.isFinite(bytes) || bytes <= 0) return ''
      if (bytes < 1_024) return `${bytes} B`
      if (bytes < 1_024 * 1_024) return `${Math.round(bytes / 1_024)} KB`
      return `${(bytes / (1_024 * 1_024)).toFixed(1)} MB`
    }

    /** @param {string} iso */
    function clockOf(iso) {
      const at = new Date(iso)
      if (Number.isNaN(at.getTime())) return ''
      return at.toLocaleString(undefined, {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    }

    /**
     * The page an annotation came from, as the card names it: host + path for
     * the compact label, and the full URL — scheme, port, query string, hash —
     * for anything that has to be unambiguous or copyable. The query and the
     * hash are what tell two pages of the same SPA (or two paginated views)
     * apart, so dropping them would make two different pages look the same.
     * @param {string} url
     */
    function pageParts(url) {
      const absolute = String(url ?? '')
      try {
        const parsed = new URL(absolute)
        // Opaque schemes (`about:blank`, `mailto:`) have no host; their own
        // string is the most useful thing to show.
        if (parsed.host === '') return { label: absolute, full: absolute }
        return { label: `${parsed.host}${parsed.pathname}`, full: parsed.href }
      } catch {
        return { label: absolute, full: absolute }
      }
    }

    /**
     * The line that says what was marked: the quote, the element, or the box.
     * @param {any} item
     * @param {(key: string, params?: Record<string, unknown>) => string} t
     */
    function markOf(item, t) {
      const anchor = item.anchor ?? {}
      if (anchor.kind === 'selection') return { kind: 'selection', text: `“${anchor.quote ?? ''}”` }
      if (anchor.kind === 'element') {
        const head = `<${anchor.tag ?? 'element'}>`
        const body = anchor.name ?? anchor.text ?? anchor.selector ?? ''
        return { kind: 'element', text: body === '' ? head : `${head} ${body}` }
      }
      const rect = anchor.rect ?? {}
      return {
        kind: 'region',
        text: t('card.mark.region', { width: Math.round(rect.w ?? 0), height: Math.round(rect.h ?? 0) }),
      }
    }

    /**
     * One annotation, as the chip's hover card: the crop the browser took, the
     * page it came from, what was marked, and what the user said about it.
     * @param {{ id: string, t?: (key: string, params?: Record<string, unknown>) => string }} props
     */
    function AnnotationCard({ id, t = translate }) {
      const [entry, setEntry] = React.useState(() => ITEMS.get(id) ?? { status: 'loading' })
      React.useEffect(() => {
        if (entry.status !== 'loading') return undefined
        let live = true
        void readAnnotation(id).then((next) => {
          if (live) setEntry(next)
        })
        return () => {
          live = false
        }
      }, [id, entry.status])

      if (entry.status === 'loading') return h('div', { class: 'dsh-anno-card' }, t('card.loading'))
      if (entry.status === 'failed') {
        return h('div', { class: 'dsh-anno-card' }, t('card.failed', { reason: entry.error }))
      }

      const item = entry.item
      const mark = markOf(item, t)
      const page = pageParts(item.url)
      const bytes = readableBytes(item.image?.bytes ?? 0)
      return h(
        'div',
        { class: 'dsh-anno-card' },
        item.image === undefined
          ? null
          : h('img', {
              class: 'dsh-anno-card-shot',
              src: `${window.location.origin}${item.image.href}`,
              alt: t('card.shotAlt', { id }),
              decoding: 'async',
            }),
        h(
          'div',
          { class: 'dsh-anno-card-page' },
          h('div', { class: 'dsh-anno-card-title' }, item.title === '' ? page.label : item.title),
          // The full URL, not a truncated one: the query string and the hash
          // are what tell two pages of the same site apart, and a card that
          // hides them points the reader at the wrong page. It is a `title`
          // and copyable text rather than a link, because a hover card should
          // not be able to navigate the GUI elsewhere on a stray click.
          h('div', { class: 'dsh-anno-card-url', title: page.full }, page.full),
        ),
        h('p', { class: 'dsh-anno-card-mark', 'data-kind': mark.kind }, mark.text),
        item.comment === '' ? null : h('div', { class: 'dsh-anno-card-comment' }, item.comment),
        h(
          'div',
          { class: 'dsh-anno-card-meta' },
          item.intent === undefined ? null : h('span', { class: 'dsh-anno-card-tag' }, item.intent),
          h('span', null, item.state),
          h('span', null, clockOf(item.snapshot?.at ?? item.createdAt)),
          item.image === undefined ? null : h('span', null, t('card.shot', { size: bytes })),
        ),
      )
    }

    /**
     * One annotation citation, marked up exactly like the product's
     * `ReferenceChip` in its non-interactive form: an inline `span` whose
     * `title` is the whole mention, a leading decorative glyph, then the label.
     * With `HoverCard` available it becomes the same hover target an official
     * reference is, showing what the user marked instead of just its name.
     *
     * `t` is the renderer's locale seat: the chip's seat is registered under
     * {@link NS}, so a locale switch hands the chip a new `t` and re-renders it;
     * the card is passed the same function, never a look-up of its own.
     * @param {{ node: any, raw: string, t?: (key: string, params?: Record<string, unknown>) => string }} props
     */
    function AnnoReference({ node, raw, t = translate }) {
      const { id, label } = node.data
      const chip = h(
        'span',
        {
          class: 'dsh-anno-chip',
          'data-ref-chip': 'anno',
          'data-anno-id': id,
          ...(HoverCard === undefined ? { title: raw } : {}),
        },
        h(RegionGlyph, null),
        label === '' ? id : label,
      )
      if (HoverCard === undefined) return chip
      return h(HoverCard, {
        anchor: chip,
        content: h(AnnotationCard, { id, t }),
        inline: true,
        grouped: true,
        openDelayMs: 200,
      })
    }

    /**
     * The `@` source that owns our chip.
     *
     * A chip is only sendable while some source claims it: submit serializes
     * every occurrence through its owner's codec and refuses the message when
     * that owner is missing. This is the product's own reference source, and its
     * codec is the identity, so the sent text is exactly the mention — which is
     * what the transcript renders and what the Host parses at `agent/pre-step`.
     */
    const REFERENCE_SOURCE = 'reference'

    /**
     * Fold queued mentions into the draft the composer already holds.
     *
     * Everything stays in clipboard coordinates: `draft` is the whole document
     * with chips expanded, and each reference is a span inside it. Mentions go
     * after the last line, so a question the user already drafted survives, and
     * a mention the draft already carries is never added twice.
     *
     * @param {any} state live input snapshot (`draft`, `occurrences`, `phase`, `claim`)
     * @param {readonly any[]} items queue entries for one Session
     * @returns {{ text?: string, references?: readonly any[], ack: readonly string[] } | undefined}
     *   the document to write and the entries it accounts for, or undefined
     *   when the composer cannot take an edit right now
     */
    function composeDraft(state, items) {
      // A busy composer owns the draft: adjudication and submission (and a
      // pending command claim, whose chip is not part of `references`) would be
      // lost by a wholesale write. The next poll retries.
      if (state === undefined || state === null || state.phase !== 'plain' || state.claim !== undefined) {
        return undefined
      }
      const known = new Set(state.occurrences.map((occurrence) => occurrence.ref))
      const ack = []
      const fresh = []
      for (const item of items) {
        if (typeof item?.id !== 'string' || typeof item?.mention !== 'string' || item.mention === '') continue
        // Accounted for either way: an entry whose mention is already in the
        // draft describes a delivery that happened, so acknowledging is the
        // whole repair.
        ack.push(item.id)
        if (known.has(item.mention)) continue
        known.add(item.mention)
        fresh.push(item)
      }
      if (fresh.length === 0) return { ack }
      let text = state.draft
      const references = [...state.occurrences]
      for (const item of fresh) {
        if (text !== '' && !text.endsWith('\n')) text += '\n'
        references.push({
          source: REFERENCE_SOURCE,
          ref: item.mention,
          offset: text.length,
          length: item.mention.length,
          label: typeof item.label === 'string' && item.label !== '' ? item.label : item.mention,
          clipboardText: item.mention,
        })
        text += item.mention
      }
      return { text, references, ack }
    }

    /**
     * Tell the Host that these entries are in a composer now.
     * @param {readonly string[]} ids
     * @param {typeof fetch} [fetchImpl]
     */
    async function acknowledge(ids, fetchImpl = (...args) => fetch(...args)) {
      await fetchImpl(`${window.location.origin}${QUEUE_ACK_PATH}`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids }),
      })
    }

    /**
     * Tell the Host which Session this page is showing.
     *
     * The overlay's default target is the conversation the user is looking at,
     * and the Host cannot see browser focus — this is the only half that can.
     * @param {string} sessionId
     */
    async function reportFocus(sessionId) {
      const response = await fetch(`${window.location.origin}${FOCUS_PATH}`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
    }

    /**
     * Whether the snapshot a plan was composed from still describes the editor.
     *
     * `input` reaches the dock through React, so it is the composer as of the
     * last commit, not as of now: a keystroke that landed while this pull's
     * read was in flight, or the write a previous pull just made, has already
     * moved the editor before React renders it here. `setDraft` is a wholesale
     * replacement with no compare-and-swap of its own, so a plan built on a
     * stale snapshot would silently drop whatever moved — and the entry would
     * be acknowledged on top of the loss. `captureInsertion` is the one verb on
     * the actions face that reads the editor synchronously; its `draftRev` is
     * the live revision the product's own span guards compare against.
     *
     * @param {any} state the snapshot the plan was composed from
     * @param {any} actions the same Session's live input actions
     * @returns {boolean} whether a wholesale write is safe now
     */
    function draftIsCurrent(state, actions) {
      // A face without the verb, or a state without a revision, is a build
      // this guard cannot help; delivering beats never delivering.
      if (typeof actions?.captureInsertion !== 'function') return true
      if (typeof state?.draftRev !== 'number') return true
      try {
        const live = actions.captureInsertion().draftRev
        return typeof live !== 'number' || live === state.draftRev
      } catch {
        return false
      }
    }

    /**
     * One Session's queue reader, and the only writer of its queued chips.
     *
     * The mount, the stream's `open`, every `mention` nudge, the visibility
     * listeners, and the repair poll all ask it to pull, so it owns what makes
     * those asks safe to overlap:
     *
     * - Pulls are serialized. One read in flight; a request that arrives
     *   meanwhile becomes exactly one deferred read after it. Two reads racing
     *   answer in arbitrary order, and the later plan — composed from a
     *   snapshot that predates the earlier write — would overwrite the chip
     *   that write had just placed while its entry was already acknowledged.
     * - The write is revision-guarded ({@link draftIsCurrent}). A stale round
     *   is abandoned whole — nothing written, nothing acknowledged — so the
     *   entry stays the queue's to deliver on the next nudge.
     *
     * @param {{
     *   sessionId: string,
     *   snapshot: () => { input?: any, inputActions?: any },
     *   hidden: () => boolean,
     *   fetch?: typeof fetch,
     * }} deps
     */
    function createQueueDelivery({ sessionId, snapshot, hidden, fetch: fetchImpl = (...args) => fetch(...args) }) {
      /** @type {Promise<void> | null} */
      let inFlight = null
      let rerun = false
      let stopped = false

      async function run() {
        // A background tab must not take a delivery meant for the one the
        // user is looking at: two tabs of the same Session each hold their own
        // draft, and the queue is a single hand-off.
        if (hidden()) return trace('hidden')
        try {
          const url = `${window.location.origin}${QUEUE_PATH}?session=${encodeURIComponent(sessionId)}`
          const response = await fetchImpl(url, { credentials: 'same-origin', cache: 'no-store' })
          if (!response.ok) return trace(`http-${response.status}`)
          const body = await response.json()
          const items = Array.isArray(body?.items) ? body.items : []
          trace(`queue-${items.length}`)
          if (stopped || items.length === 0) return
          const { input, inputActions } = snapshot()
          const plan = composeDraft(input, items)
          if (plan === undefined) return trace('busy')
          if (plan.text !== undefined) {
            if (!draftIsCurrent(input, inputActions)) return trace('stale')
            // A structured document, not text: this is what makes the editor
            // build a chip node instead of a run of mention characters.
            inputActions.setDraft({ text: plan.text, references: plan.references })
            trace(`appended-${plan.ack.length}`)
          }
          if (plan.ack.length > 0) await acknowledge(plan.ack, fetchImpl)
        } catch (error) {
          trace(`throw-${String(error).slice(0, 48)}`)
        }
      }

      function pull() {
        if (inFlight !== null) {
          rerun = true
          return inFlight
        }
        inFlight = run().finally(() => {
          inFlight = null
          if (rerun && !stopped) {
            rerun = false
            void pull()
          }
        })
        return inFlight
      }

      return {
        pull,
        /** The dock unmounted: a read still in flight must neither write nor be repeated. */
        stop() {
          stopped = true
        },
      }
    }

    /**
     * The dock seat that delivers queued mentions into its own Session.
     *
     * It is the only place holding both halves of the problem: the Session id
     * and that Session's live input actions. Being mounted is what "the user is
     * looking at this Session" means, so that is exactly when a delivery
     * happens — a chip appears in the composer, visible and removable before it
     * counts, and nothing is sent. A Session the user is not looking at is never
     * touched, and its entries simply wait in the queue.
     *
     * Delivery is event-driven: the Host's stream says *when* to read, and the
     * queue says *what*. A slow repair poll plus the mount and visibility pulls
     * cover the case where no event arrives at all.
     *
     * Being mounted is also what the Host needs to know, so the same effect
     * reports the focus.
     */
    function QueuedMentions({ sessionId, input, inputActions }) {
      // The pull is asynchronous but must not restart on every keystroke, so it
      // reads the newest state through a ref instead of a dependency.
      const latest = React.useRef({ input, inputActions })
      React.useEffect(() => {
        latest.current = { input, inputActions }
      })

      React.useEffect(() => {
        if (typeof sessionId !== 'string' || sessionId === '') return undefined
        const delivery = createQueueDelivery({
          sessionId,
          snapshot: () => latest.current,
          hidden: () => document.visibilityState === 'hidden',
        })
        const announce = () => {
          if (document.visibilityState === 'hidden') return
          void reportFocus(sessionId).catch((error) => trace(`focus-${String(error).slice(0, 40)}`))
        }
        const onStreamEvent = (event) => {
          if (event?.t === 'open') {
            // A (re)connected stream is the one moment events may have been
            // missed, so it re-announces the focus and catches up.
            announce()
            void delivery.pull()
            return
          }
          if (event?.t === 'mention' && event.sessionId === sessionId) void delivery.pull()
        }
        const stopListening = listenForEvents(onStreamEvent)
        announce()
        void delivery.pull()
        const timer = setInterval(() => void delivery.pull(), REPAIR_POLL_MS)
        // A hidden tab has its timers frozen, so the moment the user comes back
        // is also the moment to look.
        const onVisible = () => {
          if (document.visibilityState !== 'visible') return
          announce()
          void delivery.pull()
        }
        document.addEventListener('visibilitychange', onVisible)
        window.addEventListener('focus', onVisible)
        return () => {
          delivery.stop()
          stopListening()
          clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisible)
          window.removeEventListener('focus', onVisible)
        }
      }, [sessionId])

      return null
    }

    /**
     * Follow the Host's "a session was created" nudge by switching the page to
     * that session, when the build exposes a way to do it.
     *
     * The overlay's "new session" target creates a conversation the user is not
     * looking at; without this the mention chip waits in the queue until they
     * find it in the sidebar. Navigation is best-effort: the `uiWorkspace`
     * service is what the workspace browser itself calls, read per event so a
     * service that arrives after `apply` is still found; a build without it
     * keeps the queued delivery — the chip lands the moment the user opens the
     * session by hand. The context is read from the closure, never parked on
     * `window`: the page has no business holding a Cordis context.
     * @param {any} ctx
     * @param {string} sessionId
     */
    function navigateToSession(ctx, sessionId) {
      if (typeof sessionId === 'string' && sessionId !== '') {
        try {
          const navigation = ctx.get?.('uiWorkspace')
          if (navigation && typeof navigation.openSession === 'function') {
            navigation.openSession(sessionId)
            trace('session-nav')
            return
          }
        } catch {
          // A closed-over service that threw is the same as none.
        }
      }
      trace('session-nav-unavailable')
    }

    /**
     * The page-level listener for created sessions. It is deliberately outside
     * {@link QueuedMentions}: that component only exists for a session the page
     * is already showing, and this event is about one it is not.
     * @param {any} ctx
     * @returns {() => void} unsubscribe
     */
    function followCreatedSessions(ctx) {
      return listenForEvents((event) => {
        if (event?.t === 'session') navigateToSession(ctx, String(event.sessionId ?? ''))
      })
    }

    // ── embedded <webview> bridge (DSH Desktop sidebar browser) ──────────────

    /** @type {Promise<string> | null} */
    let cachedWebviewBundlePromise = null

    function randomNonce() {
      try {
        if (typeof globalThis.crypto?.randomUUID === 'function') {
          return globalThis.crypto.randomUUID().replace(/-/g, '')
        }
        if (typeof globalThis.crypto?.getRandomValues === 'function') {
          const bytes = new Uint8Array(16)
          globalThis.crypto.getRandomValues(bytes)
          return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
        }
      } catch {
        // Fallback for stripped test sandboxes.
      }
      return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`.slice(
        0,
        32,
      )
    }

    /**
     * Build the per-surface guest bridge bootstrap wrapped around the static content
     * bundle. Host handle lives under a random non-enumerable key guarded by `nonce`;
     * `content/main.js` captures and deletes `__DSH_ANNO_BRIDGE__` on boot.
     */
    function createGuestBootstrapScript(nonce, hostKey, timeoutMs = 15_000) {
      const safeTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? Math.trunc(timeoutMs) : 15_000
      return `;(function installGuestBridge(global) {
  const HOST_KEY = ${JSON.stringify(hostKey)}
  const NONCE = ${JSON.stringify(nonce)}
  if (Object.prototype.hasOwnProperty.call(global, HOST_KEY)) return
  let nextId = 1
  const outbox = []
  const pending = new Map()
  const listeners = new Set()

  function send(message) {
    const id = nextId++
    return new Promise((resolve) => {
      const timer = global.setTimeout(() => {
        pending.delete(id)
        resolve(undefined)
      }, ${safeTimeout})
      pending.set(id, { resolve, timer })
      outbox.push({ id, message })
    })
  }
  const onMessage = (fn) => { if (typeof fn === 'function') listeners.add(fn) }
  const drain = (token) => (token === NONCE && outbox.length > 0 ? outbox.splice(0, outbox.length) : [])
  function resolve(token, id, reply) {
    if (token !== NONCE) return false
    const entry = pending.get(id)
    if (!entry) return false
    pending.delete(id)
    global.clearTimeout(entry.timer)
    entry.resolve(reply)
    return true
  }
  function receive(token, message) {
    if (token !== NONCE) return undefined
    const ns = global.__DSH_ANNO__
    if (ns && typeof ns.receive === 'function') {
      try { return ns.receive(message) } catch { return undefined }
    }
    for (const fn of listeners) {
      try { fn(message) } catch {}
    }
    return undefined
  }

  const existing = Object.getOwnPropertyDescriptor(global, '__DSH_ANNO_BRIDGE__')
  if (existing && (existing.configurable === false || typeof existing.get === 'function' || typeof existing.set === 'function')) {
    throw new Error('Refusing to install desktop bridge over preexisting accessor or non-configurable property')
  }
  Object.defineProperty(global, HOST_KEY, {
    value: Object.freeze({ drain, resolve, receive }),
    enumerable: false,
    configurable: false,
    writable: false,
  })
  Object.defineProperty(global, '__DSH_ANNO_BRIDGE__', {
    value: Object.freeze({ surface: 'guest', send, onMessage }),
    enumerable: false,
    configurable: true,
    writable: false,
  })
})(globalThis);\n`
    }

    /** Capture a cropped PNG screenshot of an embedded `<webview>` target via `webview.capturePage`. */
    async function captureWebviewTargetImage(webview, cropRect) {
      if (!webview || typeof webview.capturePage !== 'function') return null
      const rect =
        cropRect &&
        typeof cropRect === 'object' &&
        Number.isFinite(cropRect.w) &&
        Number.isFinite(cropRect.h) &&
        cropRect.w > 0 &&
        cropRect.h > 0
          ? {
              x: Math.max(0, Math.round(Number(cropRect.x) || 0)),
              y: Math.max(0, Math.round(Number(cropRect.y) || 0)),
              width: Math.max(1, Math.round(cropRect.w)),
              height: Math.max(1, Math.round(cropRect.h)),
            }
          : undefined
      let timer = 0
      try {
        const image = await Promise.race([
          Promise.resolve(rect ? webview.capturePage(rect) : webview.capturePage()),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('capture timeout')), CAPTURE_TIMEOUT_MS)
          }),
        ])
        if (!image || (typeof image.isEmpty === 'function' && image.isEmpty())) return null
        if (typeof image.toDataURL === 'function') {
          const dataUrl = String(image.toDataURL() || '')
          const b64 = dataUrl.startsWith('data:image/png;base64,') ? dataUrl.slice(22) : dataUrl.split(',')[1] || ''
          if (b64 !== '') return { targetImageB64: b64, targetImageMime: 'image/png' }
        }
        if (typeof image.toPNG === 'function') {
          const buf = image.toPNG()
          if (buf && buf.length > 0) {
            const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
            if (typeof globalThis.btoa === 'function') {
              let binary = ''
              for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
              return { targetImageB64: globalThis.btoa(binary), targetImageMime: 'image/png' }
            }
            if (typeof Buffer !== 'undefined') {
              return { targetImageB64: Buffer.from(bytes).toString('base64'), targetImageMime: 'image/png' }
            }
          }
        }
        return null
      } catch {
        return null
      } finally {
        if (timer) clearTimeout(timer)
      }
    }

    function fetchWebviewBundle() {
      if (cachedWebviewBundlePromise === null) {
        cachedWebviewBundlePromise = fetch(`${window.location.origin}${WEBVIEW_BUNDLE_PATH}`, {
          credentials: 'same-origin',
          cache: 'no-store',
        })
          .then(async (res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`)
            return res.text()
          })
          .catch((error) => {
            cachedWebviewBundlePromise = null
            throw error
          })
      }
      return cachedWebviewBundlePromise
    }

    async function sendWebviewRpc(message, meta = {}) {
      try {
        const payload = {
          ...(message && typeof message === 'object' ? message : {}),
          surface: meta.surface === 'host' ? 'host' : 'guest',
          guestUrl: typeof meta.guestUrl === 'string' ? meta.guestUrl : '',
        }
        const response = await fetch(`${window.location.origin}${WEBVIEW_RPC_PATH}`, {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const data = await response.json().catch(() => null)
        if (!response.ok)
          return { ok: false, error: (data && (data.error || data.message)) || `HTTP ${response.status}` }
        return data && typeof data === 'object' ? data : { ok: true }
      } catch (error) {
        return { ok: false, error: String(error?.message || error) }
      }
    }

    /** Direct `--dsw-*` to HUD token mappings for `readHostThemeTokens`. */
    const HOST_THEME_MAP = [
      [['--dsw-alias-label-primary'], ['--ink', '--ink-hi']],
      [['--dsw-alias-label-secondary'], ['--ink-soft', '--text-dim']],
      [
        ['--dsw-alias-label-tertiary', '--dsw-alias-label-caption'],
        ['--ink-faint', '--mute'],
      ],
      [['--dsw-alias-label-primary-foreground'], ['--white']],
      [
        ['--dsw-alias-button-primary-fill', '--dsw-alias-state-business-primary', '--dsw-alias-brand-primary'],
        ['--accent'],
      ],
      [['--dsw-alias-button-primary-hover'], ['--accent-hover']],
      [['--dsw-alias-state-business-primary', '--dsw-alias-brand-primary'], ['--accent-line']],
      [['--dsw-alias-state-error-primary'], ['--danger']],
      [['--dsw-alias-state-warn-primary'], ['--warn']],
      [['--dsw-elevation-panel'], ['--shadow-panel', '--shadow-card']],
      [['--dsw-font-family'], ['--font-ui']],
    ]

    /** Read DSH's active `--dsw-*` theme tokens and map them to the HUD's Shadow DOM properties. */
    function readHostThemeTokens() {
      if (typeof window.getComputedStyle !== 'function' || !document.documentElement) {
        return isDshDesktopHost() ? { ...DSH_CHARCOAL_FALLBACK } : {}
      }
      // DSH defines its `--dsw-alias-*` palette on <body>, not <html>: reading
      // the root only finds inherited font tokens and forces the dark fallback
      // in the Desktop host regardless of the active theme.
      const style = window.getComputedStyle(document.body ?? document.documentElement)
      const pick = (...names) => {
        for (const name of names) {
          const val = style.getPropertyValue(name)?.trim()
          if (val) return val
        }
        return ''
      }

      const bgLayer1 = pick('--dsw-alias-bg-layer-1')
      const bgModule = pick('--dsw-alias-bg-module-platform', '--dsw-specific-input-major', '--dsw-alias-bg-layer-2')
      const inputMajor = pick('--dsw-specific-input-major')
      const borderL2 = pick('--dsw-alias-border-l2')
      const hoverBg = pick('--dsw-alias-interactive-bg-hover')

      /** @type {Record<string, string>} */
      const tokens = {}
      for (const [sources, targets] of HOST_THEME_MAP) {
        const val = pick(...sources)
        if (val) for (const target of targets) tokens[target] = val
      }
      if (!bgLayer1 && !tokens['--ink'] && !tokens['--accent']) {
        return isDshDesktopHost() ? { ...DSH_CHARCOAL_FALLBACK } : {}
      }

      const isDark = document.body ? document.body.hasAttribute('data-ds-dark-theme') : true
      const shade = (darkA, lightA) => (isDark ? `rgba(255, 255, 255, ${darkA})` : `rgba(0, 0, 0, ${lightA})`)

      if (bgLayer1) {
        tokens['--chrome-solid'] = bgLayer1
        tokens['--chrome'] = `color-mix(in srgb, ${bgLayer1} 96%, transparent)`
      }
      if (bgModule || bgLayer1) tokens['--panel'] = bgModule || bgLayer1
      tokens['--field'] = inputMajor || shade(0.05, 0.04)
      tokens['--fill'] = hoverBg || shade(0.06, 0.05)
      tokens['--fill-quiet'] = shade(0.04, 0.03)
      tokens['--wash'] = hoverBg || shade(0.1, 0.08)
      tokens['--wash-strong'] = shade(0.12, 0.12)

      if (borderL2) {
        tokens['--line-faint'] = tokens['--line-soft'] = tokens['--line'] = tokens['--line-strong'] = borderL2
      } else if (!isDark) {
        tokens['--line-faint'] = 'rgba(0, 0, 0, 0.08)'
        tokens['--line-soft'] = 'rgba(0, 0, 0, 0.12)'
        tokens['--line'] = 'rgba(0, 0, 0, 0.14)'
        tokens['--line-strong'] = 'rgba(0, 0, 0, 0.18)'
      }
      return tokens
    }

    /** True only inside DSH Desktop's `dsh-app://` renderer. */
    function isDshDesktopHost() {
      try {
        return String(window.location?.protocol || '') === 'dsh-app:'
      } catch {
        return false
      }
    }

    function isWebviewElement(node) {
      return Boolean(
        node &&
          typeof node === 'object' &&
          node.nodeType === 1 &&
          String(node.tagName || '').toUpperCase() === 'WEBVIEW',
      )
    }

    /** Compute HUD vertical offset below Electron's draggable titlebar on DSH Desktop host. */
    function readHostHudOffsetTokens() {
      let hudTop = 44
      try {
        if (typeof document.elementsFromPoint === 'function' && typeof window.getComputedStyle === 'function') {
          const midX = Math.max(120, Math.floor((Number(window.innerWidth) || 800) / 2))
          for (const el of document.elementsFromPoint(midX, 8) || []) {
            if (!el || el.nodeType !== 1) continue
            const cs = window.getComputedStyle(el)
            const region = cs.getPropertyValue('-webkit-app-region') || cs.getPropertyValue('app-region') || ''
            if (String(region).trim() === 'drag') {
              const rect = el.getBoundingClientRect?.()
              if (rect && rect.bottom >= 24 && rect.bottom <= 72) hudTop = Math.round(rect.bottom) + 8
              break
            }
          }
        }
      } catch {
        // Fall back to default Electron titlebar clearance.
      }
      return { '--hud-top': `${hudTop}px`, '--pick-top': `${hudTop + 46}px` }
    }

    function normalizeRecordsSummary(list) {
      if (!Array.isArray(list)) return []
      return list
        .filter((item) => item && typeof item.id === 'string' && item.id !== '')
        .map((item) => ({ id: item.id, createdAt: String(item.createdAt || '') }))
    }

    function addListener(target, event, fn) {
      if (!target || typeof target.addEventListener !== 'function') return () => {}
      target.addEventListener(event, fn)
      return () => target.removeEventListener?.(event, fn)
    }

    /**
     * Pure multi-surface coordinator unifying the DSH Desktop host window and
     * all embedded `<webview>` guests behind `{ id, isHost, receive(message), dispose?() }`.
     */
    function createSurfaceCoordinator({ sendRpc, readThemeTokens = () => ({}), readHostHudOffset = () => ({}) }) {
      const surfaces = new Map()
      const recordsBySurface = new Map()
      const answeredPicks = new Map()
      let active = false
      let hidden = false
      let lastIndexJson = ''
      let lastThemeJson = ''
      /** @type {Record<string, number>} */
      let indexMap = {}

      const hasHostSurface = () => [...surfaces.values()].some((s) => s.isHost)

      function deliver(surface, message) {
        try {
          return Promise.resolve(surface.receive(message)).catch(() => undefined)
        } catch {
          return Promise.resolve(undefined)
        }
      }

      function broadcast(message, exceptId) {
        for (const [id, surface] of [...surfaces.entries()]) {
          if (id !== exceptId) void deliver(surface, message)
        }
      }

      function syncCountsAndNumbers(forceBroadcast = false) {
        let extraTotal = 0
        let extraResolved = 0
        const merged = new Map()
        for (const [id, entry] of recordsBySurface.entries()) {
          if (!surfaces.get(id)?.isHost) {
            extraTotal += entry.total
            extraResolved += entry.resolved
          }
          for (const rec of entry.records) {
            if (!merged.has(rec.id)) merged.set(rec.id, rec)
          }
        }
        const ordered = [...merged.values()].sort((left, right) => {
          const a = Date.parse(left.createdAt) || 0
          const b = Date.parse(right.createdAt) || 0
          return a !== b ? a - b : left.id < right.id ? -1 : 1
        })
        /** @type {Record<string, number>} */
        const nextMap = {}
        ordered.forEach((rec, idx) => {
          nextMap[rec.id] = idx + 1
        })
        indexMap = nextMap
        const serialized = JSON.stringify(indexMap)
        const changed = forceBroadcast || serialized !== lastIndexJson
        lastIndexJson = serialized

        for (const surface of [...surfaces.values()]) {
          if (surface.isHost) {
            void deliver(surface, {
              type: 'anno.surface',
              extraCounts: { total: extraTotal, resolved: extraResolved },
              indexMap,
            })
          } else if (changed) {
            void deliver(surface, { type: 'anno.surface', indexMap })
          }
        }
      }

      function pushThemeToSurface(surface, baseTokens) {
        const tokens = surface.isHost ? Object.assign({}, baseTokens, readHostHudOffset()) : baseTokens
        if (Object.keys(tokens).length > 0) void deliver(surface, { type: 'anno.theme', tokens })
      }

      function syncSurfaceState(surface) {
        pushThemeToSurface(surface, readThemeTokens())
        if (surface.isHost) {
          for (const other of [...surfaces.values()]) {
            if (!other.isHost) void deliver(other, { type: 'anno.surface', suppressHud: true, indexMap })
          }
          syncCountsAndNumbers(true)
        } else if (hasHostSurface()) {
          void deliver(surface, { type: 'anno.surface', suppressHud: true, indexMap })
        }
        if (hidden) void deliver(surface, { type: 'anno.hidden', hidden: true })
        if (active) void deliver(surface, { type: 'anno.activate', mode: 'enter', source: 'sync' })
      }

      function registerSurface(surface) {
        surfaces.set(surface.id, surface)
        syncSurfaceState(surface)
      }

      function unregisterSurface(surfaceId) {
        surfaces.delete(surfaceId)
        if (recordsBySurface.delete(surfaceId)) syncCountsAndNumbers()
      }

      function handleOutbound(surfaceId, message, meta = {}) {
        const type = message && typeof message === 'object' ? message.type : ''
        const isHost = surfaces.get(surfaceId)?.isHost === true
        const rpcMeta = { surface: isHost ? 'host' : 'guest', guestUrl: meta.guestUrl }
        switch (type) {
          case 'anno.mode.changed':
            active = message.active === true
            broadcast(
              active
                ? { type: 'anno.activate', mode: 'enter', source: 'sync' }
                : { type: 'anno.deactivate', source: 'sync' },
              surfaceId,
            )
            return Promise.resolve({ ok: true })
          case 'anno.hidden.changed':
            hidden = message.hidden === true
            broadcast({ type: 'anno.hidden', hidden }, surfaceId)
            return Promise.resolve({ ok: true })
          case 'anno.clear.request': {
            if (!isHost) return Promise.resolve({ ok: false, error: 'Forbidden for guest surface' })
            const kind = message.kind === 'resolved' ? 'resolved' : 'all'
            const guests = [...surfaces.values()].filter((s) => s.id !== surfaceId && !s.isHost)
            const urls = guests
              .map((s) => (typeof s.getUrl === 'function' ? String(s.getUrl() || '') : ''))
              .filter(Boolean)
            if (urls.length === 0) return Promise.resolve({ ok: true, deleted: 0, failed: 0 })
            return Promise.resolve(sendRpc({ type: 'anno.clear', kind, urls }, { surface: 'host' })).then((reply) => {
              for (const guest of guests) void deliver(guest, { type: 'anno.refresh' })
              return reply
            })
          }
          case 'anno.counts.changed':
            recordsBySurface.set(surfaceId, {
              total: Math.max(0, Number(message.total) || 0),
              resolved: Math.max(0, Number(message.resolved) || 0),
              records: normalizeRecordsSummary(message.records),
            })
            syncCountsAndNumbers()
            return Promise.resolve({ ok: true })
          case 'anno.composer.opened':
            broadcast({ type: 'anno.composer.close' }, surfaceId)
            return Promise.resolve({ ok: true })
          case 'anno.content.ready':
            if (recordsBySurface.delete(surfaceId)) syncCountsAndNumbers()
            return sendRpc(message, rpcMeta)
          case 'anno.pick.result': {
            const pickId = typeof message.pickId === 'string' ? message.pickId : ''
            if (pickId !== '') {
              answeredPicks.set(pickId, surfaceId)
              if (answeredPicks.size > 32) answeredPicks.delete(answeredPicks.keys().next().value)
            }
            return sendRpc(message, rpcMeta)
          }
          default: {
            if (!isHost && type === 'anno.mutate' && message.action === 'delete') {
              const targetUrl = typeof meta.guestUrl === 'string' ? meta.guestUrl : ''
              if (targetUrl === '') return Promise.resolve({ ok: false, error: 'Missing guest document URL' })
              return sendRpc(
                { type: 'anno.mutate', id: message.id, action: 'delete', expectedUrl: targetUrl },
                { surface: 'host' },
              )
            }
            if (!isHost && !GUEST_ALLOWED_RPC.has(type)) {
              return Promise.resolve({ ok: false, error: `Forbidden for guest surface: ${String(type)}` })
            }
            return sendRpc(message, rpcMeta)
          }
        }
      }

      /** Forward D24 host SSE nudges by pulling authoritative state over same-origin HTTP. */
      function forwardHostEvent(event) {
        if (!event || typeof event !== 'object') return
        if (event.t === 'anno.nudge') {
          broadcast({ type: 'anno.refresh' })
          return
        }
        if (event.t !== 'pick.nudge') return
        if (event.cancelled === true) {
          const pickId = typeof event.pickId === 'string' ? event.pickId : ''
          const answeredBy = pickId !== '' ? answeredPicks.get(pickId) : undefined
          if (pickId !== '') answeredPicks.delete(pickId)
          broadcast(
            {
              type: 'anno.pick.cancel',
              pickId: event.pickId,
              reason: answeredBy !== undefined ? 'answered' : 'cancelled',
            },
            answeredBy,
          )
          return
        }
        void Promise.resolve(sendRpc({ type: 'anno.picks' }, { surface: 'host' }))
          .then((reply) => {
            const picks = Array.isArray(reply?.picks) ? reply.picks : []
            const match = event.pickId ? picks.find((p) => p && p.pickId === event.pickId) : picks[0]
            if (match) {
              broadcast({
                type: 'anno.pick.request',
                pickId: match.pickId,
                prompt: match.prompt,
                mode: match.mode,
                timeoutMs: match.timeoutMs,
              })
            }
          })
          .catch(() => {})
      }

      function syncTheme() {
        const tokens = readThemeTokens()
        if (Object.keys(tokens).length === 0) return
        const serialized = JSON.stringify(tokens)
        if (serialized === lastThemeJson) return
        lastThemeJson = serialized
        for (const surface of [...surfaces.values()]) pushThemeToSurface(surface, tokens)
      }

      function dispose() {
        for (const surface of [...surfaces.values()]) {
          if (surface.isHost) void deliver(surface, { type: 'anno.deactivate', source: 'sync' })
          surface.dispose?.()
        }
        surfaces.clear()
        recordsBySurface.clear()
      }

      return {
        registerSurface,
        unregisterSurface,
        syncSurfaceState,
        handleOutbound,
        forwardHostEvent,
        syncTheme,
        dispose,
        getState: () => ({ active, hidden, indexMap: { ...indexMap }, surfaceCount: surfaces.size }),
      }
    }

    /** Mount DSH Desktop's unified host + `<webview>` annotation layer. */
    function mountDesktopAnnotation() {
      if (!isDshDesktopHost()) return () => {}

      const coordinator = createSurfaceCoordinator({
        sendRpc: sendWebviewRpc,
        readThemeTokens: readHostThemeTokens,
        readHostHudOffset: readHostHudOffsetTokens,
      })
      const webviewDisposers = new Map()
      let disposed = false
      /** @type {HTMLScriptElement | null} */
      let selfBundleScript = null

      function mountHostSurface() {
        const hostSurface = {
          id: 'host',
          isHost: true,
          receive: (message) => window.__DSH_ANNO_HOST__?.receive?.(message),
        }
        if (window.__DSH_ANNO__?.booted) {
          if (window.__DSH_ANNO_HOST__ && typeof window.__DSH_ANNO_HOST__.receive === 'function' && !disposed) {
            window.__DSH_ANNO_HOST__.send = (message) => coordinator.handleOutbound('host', message)
            coordinator.registerSurface(hostSurface)
            trace('host-self-injected')
          }
          return
        }
        if (!document.head || typeof document.createElement !== 'function') return

        const hostListeners = new Set()
        window.__DSH_ANNO_HOST__ = {
          send: (message) => coordinator.handleOutbound('host', message),
          receive(message) {
            const ns = window.__DSH_ANNO__
            if (ns && typeof ns.receive === 'function') {
              try {
                return ns.receive(message)
              } catch {
                return undefined
              }
            }
            for (const fn of hostListeners) {
              try {
                fn(message)
              } catch {}
            }
            return undefined
          },
        }
        window.__DSH_ANNO_BRIDGE__ = {
          surface: 'host',
          send: (message) => window.__DSH_ANNO_HOST__?.send?.(message),
          onMessage: (fn) => {
            if (typeof fn === 'function') hostListeners.add(fn)
          },
        }
        // Register before appending the bundle so synchronous `anno.content.ready`
        // during script evaluation is already classified as the trusted `host` surface.
        coordinator.registerSurface(hostSurface)
        if (document.head.querySelector?.('script[data-dsh-anno="self-bundle"]')) {
          trace('host-self-injected')
          return
        }
        const script = document.createElement('script')
        script.dataset.dshAnno = 'self-bundle'
        script.src = `${window.location.origin}${WEBVIEW_BUNDLE_PATH}`
        script.onload = () => {
          if (disposed) return
          coordinator.syncSurfaceState(hostSurface)
          trace('host-self-injected')
        }
        script.onerror = () => {
          coordinator.unregisterSurface('host')
          script.remove?.()
          if (selfBundleScript === script) selfBundleScript = null
          try {
            delete window.__DSH_ANNO_BRIDGE__
          } catch {}
          console.warn('dsh-marker: failed to load host annotation bundle from', WEBVIEW_BUNDLE_PATH)
          trace('host-self-failed')
        }
        selfBundleScript = script
        document.head.appendChild(script)
      }

      function attachWebview(webview) {
        if (disposed || !isWebviewElement(webview) || webviewDisposers.has(webview)) return
        if (typeof webview.executeJavaScript !== 'function') return

        const nonce = randomNonce()
        const hostKey = `__dsh_anno_h_${randomNonce()}`
        const callGuest = (method, ...args) =>
          webview.executeJavaScript(
            `globalThis[${JSON.stringify(hostKey)}]?.${method}(${[nonce, ...args].map((v) => JSON.stringify(v)).join(',')})`,
          )

        let localDisposed = false
        let draining = false
        let pollTimer = 0
        let idleTicks = 0

        const nextPollDelay = () =>
          coordinator.getState().active || idleTicks === 0
            ? WEBVIEW_POLL_ACTIVE_MS
            : idleTicks < 4
              ? WEBVIEW_POLL_IDLE_MS
              : WEBVIEW_POLL_MAX_MS

        function schedulePoll() {
          if (disposed || localDisposed || pollTimer || (typeof document !== 'undefined' && document.hidden === true))
            return
          pollTimer = setTimeout(() => {
            pollTimer = 0
            void drainOnce().finally(() => schedulePoll())
          }, nextPollDelay())
        }

        function wakePoll() {
          idleTicks = 0
          if (pollTimer) {
            clearTimeout(pollTimer)
            pollTimer = 0
          }
          schedulePoll()
        }

        async function captureGuestScreenshot(outbound) {
          let hidLayer = false
          let hideTimer = 0
          try {
            await Promise.race([
              Promise.resolve()
                .then(() => callGuest('receive', { type: 'anno.capture.hide' }))
                .catch(() => {}),
              new Promise((resolve) => {
                hideTimer = setTimeout(resolve, 500)
              }),
            ])
            hidLayer = true
            return await captureWebviewTargetImage(webview, outbound.cropRect)
          } catch {
            return null
          } finally {
            if (hideTimer) clearTimeout(hideTimer)
            if (hidLayer) {
              await Promise.resolve()
                .then(() => callGuest('receive', { type: 'anno.capture.restore' }))
                .catch(() => {})
            }
          }
        }

        async function drainOnce() {
          if (disposed || localDisposed || draining || (typeof document !== 'undefined' && document.hidden === true))
            return
          draining = true
          try {
            const items = await callGuest('drain')
            if (!Array.isArray(items) || items.length === 0) {
              idleTicks = Math.min(idleTicks + 1, 10)
              return
            }
            idleTicks = 0
            const guestUrl = typeof webview.getURL === 'function' ? String(webview.getURL() || '') : ''
            for (const item of items) {
              if (disposed || localDisposed) return
              if (!item || typeof item !== 'object') continue
              let outbound = item.message
              if (
                outbound &&
                typeof outbound === 'object' &&
                (outbound.type === 'anno.submit' || (outbound.type === 'anno.pick.result' && outbound.ok === true))
              ) {
                const shot = await captureGuestScreenshot(outbound)
                if (shot) outbound = { ...outbound, ...shot }
              }
              const reply = await coordinator.handleOutbound(webview, outbound, { guestUrl })
              if (disposed || localDisposed) return
              await callGuest('resolve', item.id, reply ?? null)
            }
          } catch {
            idleTicks = Math.min(idleTicks + 2, 10)
          } finally {
            draining = false
          }
        }

        async function receive(message) {
          if (disposed || localDisposed) return
          try {
            await callGuest('receive', message)
            idleTicks = 0
            await drainOnce()
            wakePoll()
          } catch {
            // Guest may be mid-navigation.
          }
        }

        const surface = {
          id: webview,
          isHost: false,
          getUrl: () => (typeof webview.getURL === 'function' ? String(webview.getURL() || '') : ''),
          receive,
          dispose: disposeOne,
        }

        async function inject() {
          if (disposed || localDisposed) return
          let bundle
          try {
            bundle = await fetchWebviewBundle()
          } catch (error) {
            console.warn('dsh-marker: failed to fetch webview bundle:', error)
            trace('webview-bundle-failed')
            return
          }
          if (disposed || localDisposed) return
          try {
            await webview.executeJavaScript(`${createGuestBootstrapScript(nonce, hostKey)}${bundle}`)
            coordinator.syncSurfaceState(surface)
            idleTicks = 0
            await drainOnce()
            wakePoll()
            trace('webview-injected')
          } catch {
            // Guest not ready yet; dom-ready / did-finish-load will retry.
          }
        }

        const unsubs = [
          addListener(webview, 'dom-ready', () => void inject()),
          addListener(webview, 'did-finish-load', () => void inject()),
          addListener(webview, 'destroyed', () => disposeOne()),
          addListener(typeof document !== 'undefined' ? document : null, 'visibilitychange', () => {
            if (document.hidden !== true) wakePoll()
          }),
        ]

        function disposeOne() {
          if (localDisposed) return
          localDisposed = true
          webviewDisposers.delete(webview)
          coordinator.unregisterSurface(webview)
          if (pollTimer) {
            clearTimeout(pollTimer)
            pollTimer = 0
          }
          for (const unsub of unsubs) unsub()
        }

        schedulePoll()
        webviewDisposers.set(webview, disposeOne)
        coordinator.registerSurface(surface)
        void inject()
      }

      function scanRoot(root) {
        if (!root) return
        if (isWebviewElement(root)) attachWebview(root)
        if (typeof root.querySelectorAll === 'function') {
          for (const node of root.querySelectorAll('webview')) attachWebview(node)
        }
      }

      mountHostSurface()
      scanRoot(document)

      /** @type {MutationObserver | null} */
      let domObserver = null
      if (typeof window.MutationObserver === 'function' && document.documentElement) {
        domObserver = new window.MutationObserver((mutations) => {
          let sawRemovals = false
          for (const m of mutations) {
            for (const added of m.addedNodes || []) scanRoot(added)
            if (m.removedNodes?.length > 0) sawRemovals = true
          }
          if (sawRemovals) {
            for (const [wv, disposeOne] of [...webviewDisposers.entries()]) {
              if (wv.isConnected === false) disposeOne()
            }
          }
        })
        domObserver.observe(document.documentElement, { childList: true, subtree: true })
      }

      const presenceClientId = randomNonce()
      const sendPresence = (isActive) => {
        void sendWebviewRpc(
          { type: 'anno.desktop.presence', clientId: presenceClientId, active: isActive },
          { surface: 'host' },
        ).catch(() => {})
      }
      const stopEvents = listenForEvents((event) => {
        if (event?.t === 'open' && !disposed) sendPresence(true)
        coordinator.forwardHostEvent(event)
      })
      const onPresenceWake = () => {
        if (!disposed && document.hidden !== true) sendPresence(true)
      }
      const unsubPresence = [
        addListener(typeof document !== 'undefined' ? document : null, 'visibilitychange', onPresenceWake),
        addListener(typeof window !== 'undefined' ? window : null, 'focus', onPresenceWake),
      ]
      sendPresence(true)
      const presenceTimer = setInterval(() => {
        if (!disposed) sendPresence(true)
      }, 20_000)

      let themeSyncTimer = 0
      const scheduleThemeSync = () => {
        if (disposed || themeSyncTimer) return
        themeSyncTimer = setTimeout(() => {
          themeSyncTimer = 0
          if (!disposed) coordinator.syncTheme()
        }, 50)
      }
      /** @type {MutationObserver | null} */
      let themeObserver = null
      if (typeof window.MutationObserver === 'function' && document.documentElement) {
        themeObserver = new window.MutationObserver(scheduleThemeSync)
        const attrOpts = { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-ds-dark-theme'] }
        themeObserver.observe(document.documentElement, attrOpts)
        if (document.body) themeObserver.observe(document.body, attrOpts)
        if (document.head) themeObserver.observe(document.head, { childList: true, subtree: true })
      }

      return () => {
        disposed = true
        clearInterval(presenceTimer)
        for (const unsub of unsubPresence) unsub()
        sendPresence(false)
        selfBundleScript?.remove?.()
        selfBundleScript = null
        if (themeSyncTimer) clearTimeout(themeSyncTimer)
        themeObserver?.disconnect()
        domObserver?.disconnect()
        stopEvents()
        coordinator.dispose()
      }
    }

    return {
      // `locale` provides the card's words: the dictionary is registered on it
      // and the chip's seat is bound to it.
      inject: ['slots', 'uiConversation', 'locale'],
      /** The draft composition this plugin owns; exported for its unit test. */
      composeDraft,
      /** One Session's serialized, revision-guarded queue reader; exported for its unit test. */
      createQueueDelivery,
      /** Host + path label and full URL of one annotation's page; exported for its unit test. */
      pageParts,
      /** The hover card's cached annotation read; exported for its unit test. */
      readAnnotation,
      /** Host `--dsw-*` theme reader; exported for its unit test. */
      readHostThemeTokens,
      /** DSH Desktop renderer detector; exported for its unit test. */
      isDshDesktopHost,
      /** Pure multi-surface desktop coordinator; exported for its unit test. */
      createSurfaceCoordinator,
      /** Per-surface nonce guest bootstrap builder; exported for its unit test. */
      createGuestBootstrapScript,
      /** Electron `<webview>` screenshot capture helper; exported for its unit test. */
      captureWebviewTargetImage,
      /** Host/guest RPC sender; exported for its unit test. */
      sendWebviewRpc,
      apply(ctx) {
        mark('data-dsh-anno-hovercard', HoverCard === undefined ? 'unavailable' : 'primitives')
        // One stylesheet for the whole page, removed when the plugin disposes.
        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.dshAnno = 'chip'
          style.textContent = CSS
          document.head.appendChild(style)
          return () => {
            style.remove()
          }
        }, 'dsh-marker: chip styles')

        ctx.effect(() => ctx.uiConversation.userText.register(annoRule), 'dsh-marker: user-text rule')
        // The card's dictionary, in the registry the renderer's `t` reads.
        ctx.effect(() => ctx.locale.register(NS, STRINGS), 'dsh-marker: dictionaries')
        translate = ctx.locale.bind(NS)
        // The page's stream outlives any one Session: it is opened on the first
        // mounted dock and closed here, with the plugin.
        ctx.effect(
          () => () => {
            closeStream()
          },
          'dsh-marker: event stream',
        )
        // "A session was created for something you marked" — switch to it when
        // the build allows, so the chip is in the composer the user lands on.
        ctx.effect(() => followCreatedSessions(ctx), 'dsh-marker: created-session follow')
        // Discover and bridge embedded <webview> panels in DSH Desktop.
        ctx.effect(() => mountDesktopAnnotation(), 'dsh-marker: desktop annotation')
        ctx.slots.inject('conversation.user.text.node', function* () {
          yield ctx.slots.register(
            { name: 'conversation.user.text.node', key: 'anno', priority: 100, locale: NS },
            AnnoReference,
          )
        })

        // The composer zone, not the composer dock: it is rendered for the
        // session body's hero and composer alike, and it carries the live input
        // state and actions the delivery needs.
        ctx.slots.inject('conversation.input.dock', function* () {
          yield ctx.slots.register({ name: 'conversation.input.dock', id: 'dsh-anno-queue', order: 90 }, QueuedMentions)
        })
      },
    }
  },
})
