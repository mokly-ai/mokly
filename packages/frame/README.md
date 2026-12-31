# @mokly/frame

`@mokly/frame` holds Mokly's frame adapter interface, the built-in adapters,
and the frame probe that runs inside published pages. The Browse shell uses
these adapters to read and inspect catalogue previews. A host that embeds a
catalogue imports the public adapters and frame types from `@mokly/viewer`.

## Responsibilities

- The frame adapter interface and the built-in same-origin and postMessage
  adapters.
- Both ends of the frame probe wire protocol: the host transport and the
  probe inside a published page.
- The shared event runtime and the geometry rules that both adapters use.
- Frame sessions, mount ownership, and the temporary preview adapters used by
  the viewer through the internal entry.

## What This Package Does

The root entry exports the public frame types, `sameOriginAdapter`, and
`postMessageAdapter`. The one internal entry, `@mokly/frame/internal`, holds
the frame operations that only `@mokly/viewer` uses. The package builds the
frame probe script, which the viewer copies into its browser outputs.

The package depends on the exact shared version of `@mokly/model`. It never
imports the viewer, the CLI, or consumer code. The viewer depends on this
package at the same exact version and re-exports its public interface. Hosts
use those viewer exports so that mounted frames share one installed copy's
session state.

The viewer's client-rendered React shell reaches the adapters, the geometry
helpers, and the usage adoption only through these two entries. Shell
navigation, selection, comparisons, and component inspection stay in the
viewer's `src/shell`. The shell's index, detail, and live transports stay in
its `src/shell/data_*` and `src/standalone`. This package holds no second
interaction runtime.

### Same-origin frames

`sameOriginAdapter` keeps script-disabled frames and reports their geometry.
It runs the shared event core of the frame probe with the viewer's callback
environment. Both adapters draw nothing. The shell draws the masks and labels
with `@mokly/ui` components from the reported instance boundaries. Its mounts
authenticate the current document and support scroll restoration and temporary
control previews. The viewer's workspace, Browse state, and controls never
read a frame document directly.

The same-origin mount also lists the element layers of its document, and
measures, scrolls to, and picks its elements by session id, under the
[frame elements contract](../../docs/protocol/mokly-frame-elements.md).

`normalizedHtmlPath` in `same_origin_identity.ts` treats a page's `index.html`
and its directory, with or without a trailing slash, as one resource. It also
accepts the extensionless form of a `.html` file. Origins and queries must
match exactly. Readiness checks and document authentication use this same
normalization. `same_origin_identity.ts` keeps authenticated documents and the
last assigned resource of each frame in weak collections, so this provenance
never extends the lifetime of a document or a frame. The Same-Origin Documents
section of the
[frame adapter contract](../../docs/protocol/mokly-frame-adapter.md#same-origin-documents)
defines which document a mount adopts, waits for, or replaces.

### Cross-origin frames

Serve and the static build use the same-origin adapter. Only an embedding host
selects `postMessageAdapter` for current documents. For a temporary preview
on another origin, the viewer uses `temporaryPostMessageAdapter` from
`@mokly/frame/internal`. It confines the URL to one render bundle and waits
for the same probe handshake. The
[frame probe handshake and wire protocol](../../docs/protocol/mokly-frame-probe-wire.md)
define the cross-origin session, and the
[frame link navigation contract](../../docs/protocol/mokly-frame-link-navigation.md)
defines the navigation and external link events that the host resolves.

For a live screen, open the frame with `opening(url, hostOrigin, { live: true })`.
After the mount, call `startLive()` and listen for the `live` event.
The [live screen frame contract](../../docs/protocol/mokly-live-screens-frame.md)
defines the opening, the start limit, and the inspection available after a start.

Versions 7 and 8 offer the element methods and `inspect`. Version 6
offers `inspect` and component inspection, because its element requests use
build numbers. In these sessions, a list whose reply passes the message cap comes in
parts under the
[list parts rules](../../docs/protocol/mokly-frame-probe-wire-v6.md#list-parts).
Versions 5 and 4 keep component inspection and one reply for each list, under
the [earlier probe rules](../../docs/protocol/mokly-frame-probe-wire.md#earlier-probes).

`postMessageAdapter` sends the changes of the instance highlight, the element
pick, the subscription, the key list, and the Inspect state through its
[state channel](../../docs/protocol/mokly-frame-adapter-cross-origin.md#state-channel).
The channel sends at most one request of each kind at a time. A state change
waits for a free request slot, so it never rejects with `limit`.

### Usage updates

The viewer's [`stage_sources.ts`](../viewer/src/shell/stage_sources.ts)
normalizes the omitted usage of a view whose entry detail is not held yet to
the same pending frame state as a view awaiting evidence before it reaches an
adapter, so it shows the existing waiting copy rather than empty or
unavailable inspection. The
[frame adapter contract](../../docs/protocol/mokly-frame-adapter.md) defines
`updateUsage`, the usage rules, and the inspection ownership.

### Canvas input

A mount with `canvasInput: true` forwards modified wheel input, WebKit
pinches, presses, canvas keys and document focus while it has a listener.
It also reports the mouse or pen pointer in document coordinates and the
document's scroll position as `canvas-pointer`. Both adapters do this while
instance usage is pending or unavailable. A cross-origin mount needs a
probe of version 8 or later for `canvas-pointer`. The canvas keys are the keys that the
mount's `canvasKeys` lists, under the
[shell keys](../../docs/protocol/mokly-shell-keys.md). A cross-origin mount
needs a version 10 or later session to apply that list in the frame. Call
`MountedFrame.canvasKeys(keys)` to replace it. The current runtime forwards
the typed key, key position, modifiers and repeat flag. The probe also
answers a version 10, 9 or 8 `hello`. Versions 9 and 8 keep fixed values
for zoom, Escape and search and have no `canvas-keys`. A version 8 session also
has no `scroll-by`. With
`canvasScroll: true`, or after `canvasScroll(true)` on the
mounted frame, the mount also forwards the plain wheel as `canvas-scroll` in
place of the document's own scroll. A page that an earlier Mokly built with
wire version 4 keeps its own scroll. `scrollBy(deltaY)` on the mounted frame
scrolls the document by a distance in CSS pixels, such as for a wheel beside
the frame. A cross-origin mount has it from a version 9 probe on. The
[canvas input contract](../../docs/protocol/mokly-frame-canvas-input.md)
defines the reports and the keys that qualify. The
[pointer and focus rules](../../docs/protocol/mokly-frame-canvas-pointer-focus.md)
define the reports of the document's state.

### Inspect state

`inspect(on)` turns a frame's Inspect state on and off. Every same-origin
mount and each cross-origin mount on version 6 or later has it. While the state is on, the
shared runtime stops the default action and the propagation of each unmodified
primary press and click, and it still reports the click. A same-origin mount
applies the state at once, also to each runtime that it starts later, and a
cross-origin mount sends it through its state channel. The
[frame Inspect state contract](../../docs/protocol/mokly-frame-inspect-state.md)
defines the state.

### Frames without an adapter

Frames that hold a previous version and comparison pane frames do not use a
frame adapter. The viewer's
[preview controller](../viewer/src/previews/README.md) and the comparison pane
modules in [the shell](../viewer/src/shell/README.md) own them, under the
[removed previews](../../docs/protocol/mokly-removed-previews.md),
[comparison panes](../../docs/protocol/mokly-comparison-panes.md), and
[comparison scrolling](../../docs/protocol/mokly-comparison-scrolling.md)
contracts.

### Frame probe

The frame probe is the dependency-free browser IIFE of the cross-origin
adapter. Serve and the static build deliver it at
`/mokly-viewer/client/frame-probe.js`, the script of the
[frame probe contract](../../docs/protocol/mokly-frame-probe.md), and the
static build injects it into the current documents that it writes. The
[frame probe README](./src/probe/README.md) describes its bundle, its
validation, the published map and markers, and its geometry.

## Quick Start

Build the package from the repository root:

```bash
npm run build --workspace @mokly/frame
```

Use the [viewer package](../viewer/README.md#quick-start) to embed a catalogue
and select a frame adapter.

## Development

```bash
npm run build
cargo xtask check --suite viewer
```

`npm run build` builds this package after `@mokly/model` and before
`@mokly/viewer`. The package build compiles `src` into `dist`, then bundles
the frame probe into `dist/browser/frame-probe.js`. The viewer build copies
that script into `packages/viewer/dist/browser` and lists it in the viewer's
browser module inventory.

`npm run typecheck` includes its source and tests. The root
test runner discovers package tests under `tests/`. Run one with
`npm test -- packages/frame/tests/{file}`. `npm test --workspace @mokly/frame`
runs the package tests and accepts an empty test directory. The browser specs
of both adapters stay in `tests/browser`, because they need the whole viewer.

File names are snake_case, as `AGENTS.md` says for every package except
`@mokly/ui`. The build sets `rootDir` to `src`, so it rejects relative imports
from outside the package. Import directory names from `@mokly/model` instead
of spelling them in source.

### Key Code

- [`src/index.ts`](./src/index.ts) — the public package entry, which exports
  the frame adapter types, `sameOriginAdapter`, and `postMessageAdapter`
- [`src/internal.ts`](./src/internal.ts) — the entry for the frame operations
  that only the viewer uses: the frame session registry, `FrameError`,
  `frameUsage`, `cancelFrameMount`, `watchSameOriginRemount`, `localFramePath`,
  `temporaryPreviewAdapter`, `temporaryPostMessageAdapter`, `clipNode`, `propertyOf`, the rectangle helpers, and the
  `LinkActivation` type. `measureContentBox` measures a document without a
  frame adapter.
- [`src/keyboard.ts`](./src/keyboard.ts) defines key names, matching, text
  fields, and activation controls. The probe and the viewer use these rules.
  The viewer imports them through `@mokly/frame/internal`.
- `listenForCanvasInput` in [`src/internal.ts`](./src/internal.ts) runs the
  shared runtime on a same-origin document without an adapter. It takes a
  document, a canvas event listener and an optional callback environment. It
  returns a `CanvasInputForwarding`. Its `scroll(forward)` method sets wheel
  forwarding, and `keys(names)` sets the key list. Its `dispose` method
  removes the listeners and cancels pending work.
- [`src/frame_adapter.ts`](./src/frame_adapter.ts) — the public
  `FrameAdapter`, `FrameMount`, `MountedFrame`, and `FrameEvent` types, which
  the built-in adapters implement and `@mokly/viewer` re-exports, and the
  `ElementLayers` that the element methods return
- [`src/adapters`](./src/adapters/README.md) — the built-in adapters,
  their mounts, and the cross-origin session: the handshake, the transport,
  the state channel, and the instance and element methods
- [`src/probe`](./src/probe/README.md) — the frame probe IIFE and
  `probeRuntime`, the shared core for inspection, geometry, picks, the Inspect
  state, Escape, navigation, external links and canvas input
- [`src/navigation`](./src/navigation) — the link rules that only the frame
  code uses: `frameLinkActivation` in `activation.ts`,
  `linkEvent`, `externalLinkActivation` and `externalUrl` in `external.ts`,
  `parseLogicalMarker` and `logicalMarker` in `logical.ts`, and
  `parseBrowsingTarget` in `target.ts`
- [`scripts/build.mjs`](./scripts/build.mjs) — removes `dist`, compiles the
  package with `tsconfig.build.json`, and bundles the frame probe
- [`scripts/probe-bundle.mjs`](./scripts/probe-bundle.mjs) — `bundleProbe`,
  which runs esbuild, the string pool of `probe-pool.mjs`, and Terser

### Related Docs

- [Frame package contract](../../docs/protocol/mokly-frame-package.md)
- [Frame adapter contract](../../docs/protocol/mokly-frame-adapter.md)
- [Cross-origin frame adapter](../../docs/protocol/mokly-frame-adapter-cross-origin.md)
- [Frame elements contract](../../docs/protocol/mokly-frame-elements.md)
- [Frame content box contract](../../docs/protocol/mokly-frame-content-box.md)
- [Frame canvas input contract](../../docs/protocol/mokly-frame-canvas-input.md)
- [Frame canvas pointer and focus](../../docs/protocol/mokly-frame-canvas-pointer-focus.md)
- [Frame Inspect state contract](../../docs/protocol/mokly-frame-inspect-state.md)
- [Frame probe contract](../../docs/protocol/mokly-frame-probe.md)
- [Frame probe wire protocol](../../docs/protocol/mokly-frame-probe-wire.md)
- [Frame probe wire protocol v6](../../docs/protocol/mokly-frame-probe-wire-v6.md)
- [Frame probe wire protocol v7](../../docs/protocol/mokly-frame-probe-wire-v7.md)
- [Frame probe wire protocol v8](../../docs/protocol/mokly-frame-probe-wire-v8.md)
- [Frame probe wire protocol v9](../../docs/protocol/mokly-frame-probe-wire-v9.md)
- [Frame link navigation](../../docs/protocol/mokly-frame-link-navigation.md)
- [Logical navigation](../../docs/protocol/mokly-navigation.md)
- [Selection and events](../../docs/protocol/mokly-viewer-selection.md#selection-events-and-imperative-use)
- [Static delivery](../../docs/protocol/mokly-export-delivery.md)
- [Shell delivery contract](../../docs/protocol/mokly-shell-delivery.md)
- [Model package](../model/README.md)
- [Viewer package](../viewer/README.md)
- [Package and consumer boundary](../../docs/architecture/package-boundary.md)
