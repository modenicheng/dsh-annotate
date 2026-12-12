/**
 * dsh-marker content script 3/4 — the annotation UI.
 *
 * Everything the user can see or touch lives in one closed shadow root on
 * `#dsh-anno-root`, with `:host { all: initial }`, so page CSS cannot deform it
 * and page scripts cannot reach the internals. The host itself is `position:
 * fixed` with `pointer-events: none`: children opt back into pointer events,
 * which keeps the page fully usable while annotation mode is idle.
 *
 * All nodes are built with `createElement`/`textContent`; no page-derived
 * string is ever parsed as HTML.
 *
 * The UI is assembled from the parts under `ui/` (manifest order is load order:
 * strings → styles → dom → overlay → hud → target → composer → badges → this
 * file). Each part publishes on the shared `ns.ui` namespace and receives the
 * one `ctx` built here, so the split keeps the single shadow root, the single
 * `state`, and the exact public object `create()` returned when the whole UI
 * was one file.
 */
;(function installUi(global) {
  const ns = (global.__DSH_ANNO__ = global.__DSH_ANNO__ || {})
  const ui = (ns.ui = ns.ui || {})
  if (ui.create) return
  if (!global.__DSH_PROTOCOL__) return

  const { strings, styles, dom, overlay, hud, target, composer, badges } = ui
  // A missing part means the manifest lost a file. Stay out of the page instead
  // of mounting half a UI.
  if (!strings || !styles || !dom || !overlay || !hud || !target || !composer || !badges) return

  const HOST_ID = ns.HOST_ID || 'dsh-anno-root'

  /**
   * @param {{
   *   onSend?: Function,
   *   onCancel?: Function,
   *   onToggleHidden?: Function,
   *   onExit?: Function,
   *   onDelete?: (id: string) => void,
   *   onClear?: (kind: 'all' | 'resolved') => void,
   * }} handlers
   */
  function create(handlers) {
    const document = global.document
    const language = strings.pickLanguage(global.navigator && global.navigator.language)
    const t = (key) => {
      const table = strings.STRINGS[language] || strings.STRINGS.en
      return Object.hasOwn(table, key) ? table[key] : strings.STRINGS.en[key] || key
    }

    // A closed shadow root cannot be read back from its host, so a host left
    // behind by a previous instance cannot be adopted: `attachShadow` on it
    // would throw, and the page would lose the overlay for good. Reloading a
    // temporary add-on re-injects these files into open pages, so the stale
    // host is replaced — removing it also detaches the old instance's nodes,
    // which is the cleanup its own listeners can no longer perform.
    let host = document.getElementById(HOST_ID)
    if (host !== null) host.remove()
    host = document.createElement('div')
    host.id = HOST_ID
    const shadow = host.attachShadow({ mode: 'closed' })

    const style = dom.createElement('style')
    style.textContent = styles.CSS
    shadow.appendChild(style)

    const state = {
      hidden: false,
      hudVisible: false,
      mode: 'auto',
      connected: '',
      composerOpen: false,
      intent: '',
      targets: [],
      targetId: '',
      targetOpen: false,
      targetQuery: '',
      targetActive: 0,
      targetNote: '',
      /** 'pick' lists Sessions; 'new' targets a session the host will create. */
      targetMode: 'pick',
      /** The directory browser that the "new session" row opens directly. */
      newPanelOpen: false,
      /** The choice confirmed from the browser: 'existing' | 'new' at send time. */
      newMode: 'default',
      newWorkspaceId: '',
      newPath: '',
      newTitle: '',
      /**
       * Browse state for the new-session directory browser: `fsReady` once
       * the host answered one listing, `fsUnsupported` after a pre-success
       * failure (the typed absolute path is the whole flow then), and
       * `fsPath === ''` meaning the locations view while `fsRoots` is an
       * array.
       */
      fsReady: false,
      fsUnsupported: false,
      fsBusy: false,
      fsPath: '',
      fsParent: '',
      fsEntries: [],
      fsRoots: null,
      fsHome: '',
      fsTruncated: false,
      fsError: '',
      /** True when the host is too far away to create a session. */
      newUnavailable: false,
      workspaces: [],
      busy: false,
      toastTimer: 0,
      hoverVisible: false,
      marqueeVisible: false,
      /** 'composer' | 'badge' | null: who owns the locked outline. */
      lockHolder: null,
      lockedRect: null,
      lockedPageRect: null,
      /** Line boxes of the marked text, in document coordinates; null for a box. */
      lockedLines: null,
      /** Line boxes of the annotations on the page, painted while annotating. */
      markLines: [],
      lockedLabel: '',
      badgeItems: [],
      badgeSignature: '',
      counts: { total: 0, resolved: 0 },
      /** '' | 'all' | 'resolved': which bulk clear is running. */
      clearing: '',
      clearArmed: '',
      clearTimer: 0,
      clearProgress: 0,
      clearTotal: 0,
      /** True while a screenshot has the whole layer stepped out of the frame. */
      captureSuppressed: false,
      contextMenuOpen: false,
    }

    /**
     * What every part is installed with: one shadow root, one `state`, one set
     * of translated strings, the handlers `main.js` passed in, and the parts
     * themselves. A part only reads what exists when it is installed (its own
     * nodes, `hud.node`, `target.row`); behaviour is always resolved through
     * this object at call time, never captured during install.
     */
    const ctx = {
      global,
      host,
      shadow,
      handlers,
      t,
      state,
      styles,
      dom,
      hud: null,
      overlay: null,
      target: null,
      composer: null,
      badges: null,
      /** Set below; `setBadges` repaints through the composition root. */
      refreshPositions: null,
    }

    // Install order is the DOM order the parts need: the markers are inserted
    // before the HUD, and the composer contains the picker's row.
    ctx.hud = hud.install(ctx)
    ctx.overlay = overlay.install(ctx)
    ctx.target = target.install(ctx)
    ctx.composer = composer.install(ctx)
    ctx.badges = badges.install(ctx)
    ctx.refreshPositions = refreshPositions

    const ctxMenu = dom.createElement('div', 'ctx-menu')
    ctxMenu.setAttribute('role', 'menu')
    dom.setVisible(ctxMenu, false)

    function closeContextMenu() {
      if (!state.contextMenuOpen) return false
      state.contextMenuOpen = false
      ctxMenu.textContent = ''
      dom.setVisible(ctxMenu, false)
      return true
    }

    function openContextMenu(options) {
      const items = Array.isArray(options && options.items) ? options.items : []
      if (items.length === 0) {
        closeContextMenu()
        return
      }
      ctxMenu.textContent = ''
      for (const item of items) {
        if (!item) continue
        if (item.separator === true) {
          ctxMenu.appendChild(dom.createElement('div', 'ctx-menu-sep'))
          continue
        }
        const btn = dom.createElement('button', 'ctx-menu-item', item.label || '')
        btn.type = 'button'
        btn.setAttribute('role', 'menuitem')
        if (item.id) btn.dataset.action = String(item.id)
        if (item.title) btn.title = String(item.title)
        if (item.disabled === true) btn.disabled = true
        btn.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          closeContextMenu()
          if (typeof item.onSelect === 'function') item.onSelect()
        })
        ctxMenu.appendChild(btn)
      }
      state.contextMenuOpen = true
      dom.setVisible(ctxMenu, true)
      const size = dom.viewportSize()
      const rect = ctxMenu.getBoundingClientRect ? ctxMenu.getBoundingClientRect() : { width: 220, height: 112 }
      const width = Number(rect.width) || 220
      const height = Number(rect.height) || 112
      const left = dom.clamp(Number(options && options.x) || 0, 8, Math.max(8, size.width - width - 8))
      const top = dom.clamp(Number(options && options.y) || 0, 8, Math.max(8, size.height - height - 8))
      ctxMenu.style.left = `${Math.round(left)}px`
      ctxMenu.style.top = `${Math.round(top)}px`
    }

    const onContextMenuGlobalPointerDown = (event) => {
      if (!state.contextMenuOpen) return
      const path = typeof event.composedPath === 'function' ? event.composedPath() : []
      if (path.includes(ctxMenu) || event.target === host) return
      closeContextMenu()
    }

    // Every argument here is an element, never a part's behaviour: `append()`
    // would otherwise stringify it into the page as text.
    shadow.append(
      ctx.hud.node,
      ctx.hud.pick,
      ctx.overlay.hoverBox,
      ctx.overlay.hoverChip,
      ctx.overlay.marquee,
      ctx.overlay.markBandLayer,
      ctx.overlay.lockedBox,
      ctx.overlay.lockedChip,
      ctx.overlay.pendingBandLayer,
      ctx.overlay.cursorRing,
      ctx.overlay.shiftDrop,
      ctx.composer.node,
      ctx.hud.toast,
      ctxMenu,
    )
    if (!host.isConnected) document.documentElement.appendChild(host)

    function refreshPositions() {
      const size = dom.viewportSize()
      ctx.badges.positionAll()
      if (state.composerOpen) ctx.composer.position(size)
      ctx.overlay.positionLocked()
      ctx.overlay.positionMarks()
    }

    const onResize = () => {
      closeContextMenu()
      refreshPositions()
    }
    global.addEventListener('resize', onResize, true)
    global.addEventListener('scroll', onResize, true)
    global.addEventListener('pointerdown', ctx.badges.onGlobalPointerDown, true)
    global.addEventListener('pointerdown', onContextMenuGlobalPointerDown, true)

    ctx.hud.syncHud()
    ctx.composer.closeComposer()
    // Initial paint: only the HUD, the pick banner and the toast are ever shown
    // by an explicit call; the transient guides start hidden here.
    ctx.hud.hide()
    ctx.overlay.hideTransient()

    /** The host's inline display before a capture suppression hid it. */
    let hostDisplayBeforeSuppression = null

    /**
     * Step the whole layer out of the frame while a screenshot reads the tab:
     * `captureVisibleTab` photographs the composited page, so the composer
     * card, the HUD, the outlines, the badges and the toasts would otherwise
     * ship in the image as if the page had drawn them. Hiding the shadow host
     * is one mutation that removes every piece at once; the caller owns the
     * depth counting, so this stays a plain idempotent switch.
     * @param {boolean} suppressed
     */
    function setCaptureSuppressed(suppressed) {
      const hide = suppressed === true
      if (hide === state.captureSuppressed) return
      state.captureSuppressed = hide
      if (hide) {
        hostDisplayBeforeSuppression = host.style.display
        host.style.display = 'none'
      } else {
        host.style.display = hostDisplayBeforeSuppression ?? ''
        hostDisplayBeforeSuppression = null
      }
    }

    return {
      mount() {
        ctx.hud.syncHud()
      },
      setHud: ctx.hud.setHud,
      setHover: ctx.overlay.setHover,
      setLocked: ctx.overlay.setLocked,
      clearLocked: ctx.overlay.clearLocked,
      setMarquee: ctx.overlay.setMarquee,
      setCursor: ctx.overlay.setCursor,
      setShiftDrop: ctx.overlay.setShiftDrop,
      setMarkBands: ctx.overlay.setMarkBands,
      setBadges: ctx.badges.setBadges,
      setBadgePending: ctx.badges.setBadgePending,
      setClearBusy: ctx.hud.setClearBusy,
      setClearProgress: ctx.hud.setClearProgress,
      setPickBanner: ctx.hud.setPickBanner,
      setExitGestures: ctx.hud.setExitGestures,
      toast: ctx.hud.showToast,
      openComposer: ctx.composer.openComposer,
      closeComposer: ctx.composer.closeComposer,
      setComposerBusy: ctx.composer.setComposerBusy,
      setComposerError: ctx.composer.setComposerError,
      setTargets: ctx.target.setTargets,
      setNewSessionAvailable: ctx.target.setNewSessionAvailable,
      newSessionChoice: ctx.target.newChoice,
      refreshPositions,
      closeBadgeCard: ctx.badges.closeBadgeCard,
      setHidden(hidden) {
        state.hidden = hidden === true
        ctx.hud.syncHud()
        if (state.hidden) {
          ctx.overlay.setHover(null)
          ctx.overlay.setMarquee(null)
          ctx.overlay.clearLocked()
          ctx.overlay.setCursor(null)
          ctx.overlay.setShiftDrop(null)
          ctx.overlay.setMarkBands([])
          ctx.badges.closeAllBadgeCards()
          ctx.hud.disarmClear()
        }
        ctx.badges.positionAll()
      },
      isComposerOpen: ctx.composer.isComposerOpen,
      composerText: ctx.composer.composerText,
      focusComposer: ctx.composer.focusComposer,
      openContextMenu,
      closeContextMenu,
      isContextMenuOpen: () => state.contextMenuOpen,
      setCaptureSuppressed,
      setTheme(tokens) {
        if (!tokens || typeof tokens !== 'object') return
        for (const [key, value] of Object.entries(tokens)) {
          if (typeof key !== 'string' || !key.startsWith('--')) continue
          if (typeof value === 'string' && value.trim() !== '') {
            host.style.setProperty(key, value.trim())
          } else {
            host.style.removeProperty(key)
          }
        }
      },
      destroy() {
        global.removeEventListener('resize', onResize, true)
        global.removeEventListener('scroll', onResize, true)
        global.removeEventListener('pointerdown', ctx.badges.onGlobalPointerDown, true)
        global.removeEventListener('pointerdown', onContextMenuGlobalPointerDown, true)
        closeContextMenu()
        if (state.toastTimer) global.clearTimeout(state.toastTimer)
        if (state.clearTimer) global.clearTimeout(state.clearTimer)
        ctx.badges.cancelBadgeTimer()
        ctx.badges.resetEntries()
        if (host.parentNode) host.parentNode.removeChild(host)
      },
    }
  }

  ui.create = create
  ui.STRINGS = strings.STRINGS
  ui.pickLanguage = strings.pickLanguage
})(globalThis)
