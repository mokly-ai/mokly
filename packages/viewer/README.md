<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://mokly.ai/brand/mokly-logo-dark.svg">
    <img src="https://mokly.ai/brand/mokly-logo-light.svg" alt="Mokly" width="360">
  </picture>
</p>

<p align="center">
  <strong>Embed a complete Mokly catalogue in any React application.</strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@mokly/viewer"><img src="https://img.shields.io/npm/v/%40mokly%2Fviewer?color=4f7864&amp;label=npm" alt="npm version"></a>
  <a href="https://github.com/mokly-ai/mokly/actions/workflows/ci.yml"><img src="https://github.com/mokly-ai/mokly/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-4f7864" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="./docs/concepts/README.md">Core concepts</a> ·
  <a href="./docs/api/README.md">API</a> ·
  <a href="./docs/deployment/README.md">Deployment</a> ·
  <a href="#development">Development</a>
</p>

Status: Some cleanup errors from removed host content can become catalogue failures. The host content cleanup item (`plans/follow-ups/host-content-cleanup-errors.md`) owns that fix. Canvas frames still forward only the earlier key set.

`@mokly/viewer` is an open-source React library that renders a Mokly catalogue
inside another product. It reads the catalogue that `mokly serve` serves or
`mokly build` writes, and it renders the same Browse shell as the standalone
catalogue: browsing, comparison, and inspection. Your application keeps control
of its navigation, branding, authentication, and collaboration UI.

> Need to create a catalogue? Use
> [`@mokly/mokly`](https://www.npmjs.com/package/@mokly/mokly). The viewer is a
> delivery-only package. It reads public catalogue data, and it runs no
> application source, no Git command, and no Mokly CLI.

## Why Mokly Viewer

- **A complete catalogue experience.** Browse Markdown documents, pages,
  screens, components and their variants, and use-case flows. Search, filter by
  tag, switch viewports and colour schemes, filter to Changes, inspect
  component instances, and compare versions in Overlay, Difference, and Side by
  side with a Scroll together switch.
- **Designed to be embedded.** Connect the viewer to application state through
  controlled selection, typed events, host-owned slots, host tabs in the
  right panel, and an imperative ref.
- **Collaboration on instances and elements.** Resolve saved component
  references. Pick, highlight, and scroll to exact instances and elements.
  Anchor host-owned markers such as comment controls to either.
- **Same-origin or isolated delivery.** Use the built-in same-origin adapter, or
  an explicit origin-pinned `postMessage` adapter when the catalogue files live
  on another origin.
- **One shell for every delivery.** The same React tree renders in your
  application, in `mokly serve`, and in the static output of `mokly build`.
  It renders only in the browser. It reads the catalogue index and the entry
  detail files, one for each parent entry with its variants. Each frame
  reports its own element layers for element features.
- **Typed and version-checked.** The package ships TypeScript declarations
  generated from Mokly's Rust model. It rejects an index or a detail of another
  format version with a typed error.

## Requirements

- React and React DOM 19 or newer
- An ESM-compatible application build
- A catalogue that `@mokly/mokly` serves or builds, reachable over HTTP(S)

Mokly Viewer is pre-1.0. A minor release can change the API. Read the
[changelog](./CHANGELOG.md) before you upgrade.

## Quick Start

### Install

```bash
npm install @mokly/viewer react react-dom
```

### Render a same-origin catalogue

Import the stylesheet once. Place the viewer in a container with a definite
height. Give it the URL of the catalogue index and a `detail` function that
names one detail file:

```tsx
import { useMemo } from "react";
import { MoklyViewer } from "@mokly/viewer";
import "@mokly/viewer/styles.css";

/** Names one detail file on the catalogue origin. */
export function catalogueDetail(origin: string) {
  return async (entryPath: string, snapshotId?: string) => {
    if (!snapshotId) return `${origin}/mokly-viewer/entries/${entryPath}.json`;
    // A removed entry's historical file lives in the comparison generation
    // that the index's comparisonUrl names.
    const response = await fetch(`${origin}/mokly-viewer/index.json`, {
      credentials: "omit",
    });
    const { comparisonUrl } = await response.json();
    return new URL(`entries/${entryPath}.json`, `${origin}/${comparisonUrl}`);
  };
}

export function CataloguePage({ origin }: { origin: string }) {
  const detail = useMemo(() => catalogueDetail(origin), [origin]);
  return (
    <main className="catalogue-page">
      <MoklyViewer
        index={`${origin}/mokly-viewer/index.json`}
        detail={detail}
      />
    </main>
  );
}
```

```css
.catalogue-page {
  height: 100vh;
}
```

`index` is an absolute HTTP(S) URL such as
`https://app.example.com/mokly-viewer/index.json`, or the index object with a
`baseUrl`. The viewer checks the index's format version, then calls `detail`
for each detail file it needs. A parent entry and its variants share one
family file, `mokly-viewer/entries/<parent path>.json`, so the viewer passes
the parent's path for a variant. A removed entry has its own historical file
in the comparison generation that the index's `comparisonUrl` names, and the
viewer passes the entry's path and its `snapshotId`. Every path resolves from
the catalogue's origin root, never from the embedding page. When the catalogue
files share the application's origin, the default frame adapter is all you
need.

The viewer fills its container and owns scrolling within the preview stage. It
does not grow the embedding document to match the rendered screen.

### Render a cross-origin catalogue

Use `postMessageAdapter` when the catalogue files live on a separate origin.
Memoize the adapter and the `detail` function so their identities stay stable
between renders:

```tsx
import { useMemo } from "react";
import { MoklyViewer, postMessageAdapter } from "@mokly/viewer";
import "@mokly/viewer/styles.css";

import { catalogueDetail } from "./catalogue-page";

export function IsolatedCataloguePage({ origin }: { origin: string }) {
  const detail = useMemo(() => catalogueDetail(origin), [origin]);
  const frameAdapter = useMemo(
    () => postMessageAdapter({ frameOrigin: origin }),
    [origin],
  );
  return (
    <div style={{ height: "100vh" }}>
      <MoklyViewer
        index={`${origin}/mokly-viewer/index.json`}
        detail={detail}
        frameAdapter={frameAdapter}
      />
    </div>
  );
}
```

The catalogue host must allow the embedding application's exact origin and
serve the shell bundle and the frame probe script that Mokly writes beside the
catalogue.
Read [Deployment and security](./docs/deployment/README.md) before you ship this
configuration.

### Read and set the stage

Use `onStagePointer` to read the pointer's position relative to a frame. Use
`onStageSelectionChange` to read the selected frame, instance or element,
with the element's `ElementRef`. Each view and selection report gives
`names`: the title of the frame's entry and of the selected component. Use
`onStageViewChange` to read the canvas zoom and centre. Its `reader` flag
identifies changes from reader input. Call `setStageView` on the viewer ref
to apply a view from the host. Pass `{ exactFrame: true }` to restore a view
only when its frame is visible. A reader move takes priority until its report.
Call `showMarker` with the id of one of your markers to move the stage to its
part.
The viewer clears its active reports when it unmounts.
[Viewer presence](../../docs/protocol/mokly-viewer-presence.md)

### Show other readers

Pass the other readers of the same catalogue as `remoteCursors`,
`remoteSelections` and `readers`. Each names a `ViewerPerson`: an `id` across
the person's tabs, a name, a kind, and `color`, the index from 0 to 7 of one of
the palette's eight people colours. The canvas draws each pointer at its point
of the frame that it names, in the reader's own scroll of that frame. Inspect
draws each selection outside the reader's own, and the catalogue draws each
reader on the row of their entry. The viewer sends nothing; the host carries
presence.

### Authenticate viewer reads

Embedded viewer reads omit credentials by default. Pass `transport` to choose
the credentials for comparison documents and previous-version
metadata and documents. For a publication, read a private index or detail
in your app and pass the object through `index` or `detail`. A live source
uses the transport for every viewer read of its origin. See the
[transport API](./docs/api/README.md#viewertransport).

### Follow a live catalogue

Start Serve with the origin of the embedding page, for example
`mokly serve --host-origin https://app.example`. Pass a live source and an
index URL on the same artifact origin.

```tsx
import { useMemo } from "react";
import {
  MoklyViewer,
  postMessageAdapter,
  serveLiveSource,
} from "@mokly/viewer";
import "@mokly/viewer/styles.css";

export function LiveCataloguePage({ origin }: { origin: string }) {
  const frameAdapter = useMemo(
    () => postMessageAdapter({ frameOrigin: origin }),
    [origin],
  );
  return (
    <div style={{ height: "100vh" }}>
      <MoklyViewer
        index={`${origin}/mokly-viewer/index.json`}
        frameAdapter={frameAdapter}
        live={serveLiveSource({ origin })}
      />
    </div>
  );
}
```

The live viewer reads the index and details directly. Supply a
[`transport`](./docs/api/README.md#viewertransport) when the Serve host
requires authentication.

### Add host shortcuts

Pass `hostKeys` to add commands to the Project group of the Keyboard
shortcuts sheet. Each `ViewerHostKey` gives an `id`, a `key`, a `label` and a
`run` callback. If the callback opens a host tab, set `tab` to its ID to show
the shortcut in that tab's hint and `aria-keyshortcuts`. Set `frames: true`
to let the shortcut act also while focus is in a canvas frame. A script in the
page can send such a shortcut, so set it only for a command that is safe to
run without the reader, such as one that shows a tab. The shortcut also needs
focus in that frame and a recent action of the reader. The viewer
skips invalid and colliding keys and warns about each one in development.

Pass `singleKeyShortcuts` to supply the switch's value. Use
`onSingleKeyShortcutsChange` to receive each change and store it in your app.
Without a value, the switch starts on and keeps the reader's choice for the
mount. [Viewer host keys](../../docs/protocol/mokly-viewer-api-host-keys.md)

## Guides

- [Core concepts](./docs/concepts/README.md): catalogue sources, selection,
  host integration, instance and element references, and live controls.
- [API reference](./docs/api/README.md): the `MoklyViewer` props, the
  `MoklyViewerHandle` methods, and the package entry points.
- [Theming](./docs/theming/README.md): the interface appearance, the accent
  properties, and the standalone reader preferences.
- [Deployment and security](./docs/deployment/README.md): static hosting,
  same-origin and cross-origin delivery, caching, and Content Security Policy.

## Responsibilities

`@mokly/viewer` owns the readers of the catalogue index and the entry detail
files, with their version gates, and the decoder of a detail file.
It also owns the delivery fences of each file, the shell state, and the browser
entry. It manages selection, navigation, comparison, inspection, instance and
element matching, and preview frames. `@mokly/ui` owns every element and every
style rule of the Browse shell. `@mokly/frame` owns the frame adapter types, the
built-in frame adapters and their shared event core, and the frame probe script
that runs inside published pages. The viewer re-exports the public adapters and
frame types. `@mokly/model` owns the path and link grammar, the current document
paths, the route and the id grammar of temporary renders, the directory names,
the region key form that the frame probe also checks, and the generated types
of the Rust model crate. The viewer imports them from that package, and
`@mokly/viewer/data` re-exports the ones that it lists. The viewer's containers
read the store, the contexts, and the frames, and render package components with
props and callbacks. A container never passes the store down. A lint keeps
intrinsic JSX elements out of `src/`, as the [shell README](./src/shell/README.md)
says, so the viewer renders only package components, fragments, providers, and
portals. The containers reach measured and focused elements
through package refs. A root context shares those refs across the shell.
Comparison and appearance state reach package components through props.
The viewer owns the shell's key table and listener. The standalone shell
listens on its document. An embedded viewer listens inside its root. The
registered commands use the shell's catalogue, canvas and right panel
controls. `?` and the Keyboard shortcuts button open the
[key sheet](../../docs/protocol/mokly-shell-key-sheet.md), whose Single-key
shortcuts switch turns the single-character keys off. The standalone shell
remembers the switch in the origin's storage. An embedded viewer uses no
storage for the switch. Controls with keys name them in key tooltips and
`aria-keyshortcuts`. [Shell keys](../../docs/protocol/mokly-shell-keys.md)
The viewer makes no analytics or discovery requests and reads no cookies.
Consumer code never enters the browser through the viewer.
The standalone shell sends `same-origin` on its reads. An embedded viewer
uses `omit` on reads it makes itself.
[Shell fetch rules](../../docs/protocol/mokly-shell-fences.md#fetch-and-fences)

The embedding application owns catalogue delivery, authentication, its URL and
route mapping, the surrounding product UI, slot content, markers, and
collaboration data. Use `@mokly/mokly` to author, serve, build, compare, and
publish the catalogue itself. `@mokly/mokly` depends on the exact released
version of this package and ships its browser bundle in every served and built
catalogue.

## Development

The repository is an npm workspace. The Rust core is a Cargo workspace under
`crates/`. `packages/mokly` holds the `@mokly/mokly` shim, the render sidecar,
and the authoring API. `packages/ui` holds `@mokly/ui`, every element and
every stylesheet of the shell. `packages/model` holds `@mokly/model`, the
catalogue rules and the generated TypeScript types of the Rust model crate,
which are the shared shapes of this package. `packages/frame` holds
`@mokly/frame`, the frame adapter types, the built-in frame adapters, and the
frame probe. `packages/viewer` holds this package. From the repository root:

```bash
npm ci
npm run build
npm test
npm run test:browser
cargo xtask check
```

`npm run build` builds the host native target, the UI package, the model
package, the frame package, the viewer, and then the shim and the sidecar. Each
package build starts after the builds whose outputs it reads, and the
[workspace build](../../scripts/build/README.md) skips a package build whose
inputs and outputs did not change. The viewer build bundles the standalone shell into
`dist/browser/shell.js` and copies the frame probe that `@mokly/frame` builds
into `dist/browser/frame-probe.js`. It writes `shell.css` and `styles.css`
from the `@font-face` rules of the shell fonts and the UI package's
`styles.css`, whose rules keep the cascade order that
`packages/ui/src/styles.css` lists. The shell fonts are Geist and Geist Mono,
variable faces under the SIL Open Font License, which the build copies with
their licence into `dist/assets/fonts/`. Serve and `mokly build` deliver them
under `/mokly-viewer/fonts/`. The embedded `styles.css` reads them from its
packaged assets as `Mokly Geist` and `Mokly Geist Mono`, so a host's own Geist
keeps its file.
The embedded `styles.css` needs no `@scope` rule, because no package rule
reaches the host page or host slot content. The build records every browser
output in the browser module inventory, `dist/browser.manifest.json`;
`mokly build` copies exactly those files, and Serve serves exactly them.
`npm test -- packages/viewer/tests/<file> --test-name-pattern=<regex>`
runs one viewer test. `cargo xtask check` is the complete repository gate; it
runs the viewer typecheck, the viewer's Node tests, and the Playwright Browse
and Review regressions against `mokly serve` of the example catalogue.

A viewer test that registers a happy-dom window removes it with
`unregisterDom` from [`tests/dom_teardown.ts`](tests/dom_teardown.ts), not
with `GlobalRegistrator.unregister`. React DOM can still hold a queued task
that reads `window` after the test unmounts, and `unregisterDom` removes the
window only after that task has run.

Assert that an element is absent with `assertSameElement(element, null)` from
[`tests/helpers/dom_assertions.ts`](../../tests/helpers/dom_assertions.ts), not
with `assert.equal`: a failed comparison formats the happy-dom element, which
runs out of memory.

### Key Code

- [`../ui/src`](../ui/src) — the `@mokly/ui` presentational components the
  shell composes, one directory per component with its CSS beside it
- [`../model/src`](../model/src) — the `@mokly/model` catalogue rules and
  generated types that the shell and the frame code import
- [`../frame/src`](../frame/src) — the `@mokly/frame` frame adapter types, the
  built-in adapters and their message transport, the shared event core, and
  the React-free frame probe that runs inside published pages; the viewer
  source imports them only from `@mokly/frame` and `@mokly/frame/internal`
- [`src/viewer`](./src/viewer) — the embedded `MoklyViewer`: React lifecycle,
  source loading, host integration, and instance and element operations. It
  imports the shared shell, which has no dependency on this directory
- [`src/host/types.ts`](./src/host/types.ts) — the public viewer contract,
  shared by the shell and the embedded host. It exports the instance, element
  and marker types of [`src/host/targets.ts`](./src/host/targets.ts)
- [`src/viewer/host_bridge.tsx`](./src/viewer/host_bridge.tsx) and
  [`src/viewer/host_bridge_highlight.ts`](./src/viewer/host_bridge_highlight.ts) —
  the public handle and its highlight requests, geometry, and cancellation
- [`src/shell`](./src/shell) — the Browse shell tree, shared by the embedded
  viewer and the browser entry; it holds no style rule

See [viewer modules](./code.md) for more entry points.

### Related Docs

- [Embeddable viewer contract](../../docs/protocol/mokly-viewer.md)
- [Shell delivery and read model routes](../../docs/protocol/mokly-shell-delivery.md)
- [Public catalogue read model](../../docs/protocol/mokly-catalogue.md)
- [Path-derived artifact paths](../../docs/protocol/mokly-artifact-paths.md)
- [Paths, roots, and identity](../../docs/protocol/mokly-paths.md)
- [Viewer namespace and version gates](../../docs/protocol/mokly-viewer-namespace.md)
- [Model package contract](../../docs/protocol/mokly-model-package.md)
- [Frame package contract](../../docs/protocol/mokly-frame-package.md)
- [Frame adapter protocol](../../docs/protocol/mokly-frame-adapter.md)
- [Markers and multi-instance highlights](../../docs/protocol/mokly-viewer-markers.md)
- [Element host features](../../docs/protocol/mokly-viewer-element-host-features.md)
- [Component instance identity](../../docs/protocol/mokly-instances.md)
- [Component controls](../../docs/protocol/mokly-component-controls.md)
- [Static delivery](../../docs/protocol/mokly-export-delivery.md)
- [Viewer appearance](../../docs/protocol/mokly-viewer-appearance.md)
- [Package and consumer boundary](../../docs/architecture/package-boundary.md)
- [Rust core architecture](../../docs/architecture/rust-core.md)
- [Changelog](./CHANGELOG.md)

## License

Mokly Viewer is available under the [MIT License](./LICENSE).
