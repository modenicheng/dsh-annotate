# dsh-marker

Marks made in your everyday browser, as first-class context for
[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH).

Point at a paragraph, an element, or a region in Firefox or Zen, add one line of
intent, and the mark lands in the running DSH Session with a cropped screenshot,
DOM selectors, and page context. The model can also ask you to point at
something (`annotate_pick`) when a request is ambiguous.

This package is the **host half**: the DSH bundle that serves the bridge, stores
marks, and registers the `annotate_*` tools. The browser half is the `dsh-marker`
extension in the same repository — without it the tools have nothing to read.

## Install

```sh
dsh plugin add dsh-marker
```

Add `--profile <name>` to install into a profile other than the one `dsh` boots.
The bundle's one runtime dependency (`ws`) is installed with it, so the machine
needs the npm registry reachable once. If the plugin row is inactive, enable
`dsh-marker` on the **Plugins** page of the DSH Web UI.

Requirements: DSH 0.2 or newer (declared as `engines.dsh`, checked before
install; Web profile verified against 0.2.2-rc.5, 0.3.0-rc.4, and 0.4.0-alpha.1,
including requests that carry the extension's Origin) and the Node.js that DSH
release requires — its own `engines.node`: `>=24.9.0` for 0.2.2,
`^24.22.3 || >=26.13.1` for 0.3.0 and 0.4.0 alpha. This package's
`engines.node >= 22` states what its own code needs and what CI tests (Node 22,
24, and 26); it never lowers the DSH requirement. The bridge binds to loopback
only; there is no extra daemon and no extra port beyond the DSH webserver it
attaches to.

## The browser half

The extension has no build step; for development it is loaded from
`packages/extension` in the repository, then paired with the host through the
bridge token in `$DSH_HOME/ext-bridge-token`. For everyday use it is signed and
distributed through the stores — the
[Mozilla Add-ons listing](https://addons.mozilla.org/firefox/addon/dsh-marker/)
for Firefox and Zen and the
[Edge Add-ons listing](https://microsoftedge.microsoft.com/addons/detail/bibpceooggdfoelohhjegicfpilafnec)
for Edge are live, the Chrome Web Store listing is still in review — or as the
CI-built zip from the
[latest release](https://github.com/modenicheng/dsh-annotate/releases/latest).
The step-by-step install is
[docs/AGENT-INSTALL.md](https://github.com/modenicheng/dsh-annotate/blob/main/docs/AGENT-INSTALL.md).

## Links

- Source, docs, and the extension: <https://github.com/modenicheng/dsh-annotate>
- Design decisions, including why the wire keeps its `anno` vocabulary:
  [docs/DECISIONS.md](https://github.com/modenicheng/dsh-annotate/blob/main/docs/DECISIONS.md)

## License

MIT
