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

The same-origin mount also checks, measures, scrolls to, and picks numbered
elements. The [frame elements contract](../../docs/protocol/mokly-frame-elements.md)
defines the methods and their events.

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

Version 6 sessions offer the five element methods and `inspect`. In them, a
list whose reply passes the message cap comes in parts under the
[list parts rules](../../docs/protocol/mokly-frame-probe-wire-v6.md#list-parts).
Versions 5 and 4 keep component inspection and one reply for each list, under
the [earlier probe rules](../../docs/protocol/mokly-frame-probe-wire.md#earlier-probes).

`postMessageAdapter` sends the changes of the instance highlight, the element
pick, the subscription, and the Inspect state through its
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
pinches, presses, canvas keys and document focus while it has a listener. Both
adapters do this while instance usage is pending or unavailable. The canvas
keys are the zoom keys of the canvas, and Escape and the search keys of the
shell. With `canvasScroll: true`, or after `canvasScroll(true)` on the
mounted frame, the mount also forwards the plain wheel as `canvas-scroll` in
place of the document's own scroll. A page that an earlier Mokly built with
wire version 4 keeps its own scroll. The
[canvas input contract](../../docs/protocol/mokly-frame-canvas-input.md)
defines the reports and the keys that qualify.

### Inspect state

`inspect(on)` turns a frame's Inspect state on and off. Every same-origin
mount and each version 6 cross-origin mount has it. While the state is on, the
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
  `temporaryPreviewAdapter`, `temporaryPostMessageAdapter`, `clipNode`, the rectangle helpers, and the
  `LinkActivation` type. `measureContentBox` measures a document without a
  frame adapter.
- `canvasKey` in [`src/internal.ts`](./src/internal.ts) maps a keydown in a
  frame's document to its `canvas-key` value: a zoom key, or, with its
  `shell` argument, Escape or a search key. Only `probeRuntime` calls it.
- `listenForCanvasInput` in [`src/internal.ts`](./src/internal.ts) runs the
  shared runtime on a same-origin document without an adapter. It takes a
  document, a canvas event listener and an optional callback environment. It
  returns a `CanvasInputForwarding`: `scroll(forward)` chooses whether the
  plain wheel goes to the canvas, and `dispose` removes the listeners and
  cancels pending work.
- [`src/frame_adapter.ts`](./src/frame_adapter.ts) — the public
  `FrameAdapter`, `FrameMount`, `MountedFrame`, and `FrameEvent` types, which
  the built-in adapters implement and `@mokly/viewer` re-exports
- [`src/adapters/same_origin_adapter.ts`](./src/adapters/same_origin_adapter.ts)
  — `sameOriginAdapter`, the default adapter for script-disabled frames,
  `temporaryPreviewAdapter` for control previews, and `localFramePath` for
  preview expiration checks. Both adapters measure instance box models and
  document content boxes, and both give a mount's Inspect state to each
  runtime that the mount starts.
- [`src/adapters/same_origin_mount.ts`](./src/adapters/same_origin_mount.ts) —
  `mountLocalDocument`, which owns the load and the session of one same-origin
  mount. Before acceptance, an unaccepted load waits while `src` names the
  assignment. After acceptance, an unaccepted load disposes the mount without
  an event. Later calls reject with `disposed`, even after the assigned
  resource returns. An accepted reload keeps the mount and its Inspect state.
- [`src/adapters/same_origin_identity.ts`](./src/adapters/same_origin_identity.ts)
  — `createMountAuthentication`, the single document-authentication boundary
  for same-origin mounts
- [`src/adapters/same_origin_load.ts`](./src/adapters/same_origin_load.ts) —
  `initialFrameLoad`, which decides whether a mount adopts, waits for, or
  replaces the visible document
- [`src/adapters/same_origin_access.ts`](./src/adapters/same_origin_access.ts)
  — `localFrameAccess`, the only same-origin adapter code that reads a frame's
  document or window
- [`src/adapters/same_origin_navigation.ts`](./src/adapters/same_origin_navigation.ts)
  — classifies served logical links and owns their activation until the
  shared core starts
- [`src/adapters/post_message_adapter.ts`](./src/adapters/post_message_adapter.ts)
  — `postMessageAdapter`, the opt-in adapter for documents on a separate
  origin. It runs the handshake and the session of a mount, and it joins the
  inspection methods, the element methods, `inspect`, and the state channel.
- [`src/adapters/temporary_post_message_adapter.ts`](./src/adapters/temporary_post_message_adapter.ts)
  — `temporaryPostMessageAdapter`, the same mount for render previews on a
  separate origin
- [`src/adapters/message_inspection.ts`](./src/adapters/message_inspection.ts)
  — `messageInspection`, the instance methods of a cross-origin mount: the
  boundary list, the highlight, the scroll, the box model, and the content
  box. The highlight changes through the state channel.
- [`src/adapters/message_state_channel.ts`](./src/adapters/message_state_channel.ts)
  — `messageStateChannel`, which sends at most one request of each state
  kind, resolves a replaced call with no request, keeps the place of a
  replaced call of a usage update, and gives a waiting state the next free
  request slot
- [`src/adapters/earlier_probe.ts`](./src/adapters/earlier_probe.ts) — the
  version 5, 4, and 3 handshakes and the check of their replies. Through them
  `postMessageAdapter` runs a version 5 or 4 session without element
  inspection and external links, runs a version 4 session also without the plain-wheel
  forwarding, and rejects a version 3 page with `version`.
- [`src/adapters/message_elements.ts`](./src/adapters/message_elements.ts) —
  the element methods of a version 6 mount and the check that a boundary
  reply matches its request. The element pick changes through the state
  channel.
- [`src/adapters/probe_events.ts`](./src/adapters/probe_events.ts) —
  `probeFrameEvent`, which turns a validated probe event message into its
  frame event, and `deliveredFrameEvent`, which decides what a ready
  cross-origin session gives its listeners for one message
- [`src/adapters/message_transport.ts`](./src/adapters/message_transport.ts)
  — `messageTransport`, the bounded request and reply state of one
  cross-origin session. A list request stays pending until its last part. It
  tells the state channel when a request settles and when a slot is free.
- [`src/adapters/list_reply_parts.ts`](./src/adapters/list_reply_parts.ts) —
  `listReplyParts`, which joins the parts of a version 6 list reply and stops
  at the first part that breaks the order or a bound of the list
- [`src/adapters/frame_usage.ts`](./src/adapters/frame_usage.ts) —
  `frameUsage`, `frameEvents` and `wireEvents`, which turn validated usage
  into frame probe metadata and the allowed events of a wire version
- [`src/adapters/frame_mount.ts`](./src/adapters/frame_mount.ts) — `ownFrame`,
  which keeps one owner for each frame across adapter kinds, and
  `cancelFrameMount`. `watchSameOriginRemount` installs a session's load watch
  only when a built-in mount owns the frame at registration. It reports the
  first later load that ends that built-in mount, then reports a later load
  whose readable document matches the assigned resource. It reads through
  `localFrameAccess` and compares the URL with `sameFrameResource`. Custom
  mounts get no watch. Inaccessible documents trigger no return callback. The
  effect's abort signal removes the listener after recovery.
- [`src/adapters/frame_session.ts`](./src/adapters/frame_session.ts) — the
  frame session registry, which shares private shell metadata with the
  same-origin adapter outside the public adapter contract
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
- [Frame Inspect state contract](../../docs/protocol/mokly-frame-inspect-state.md)
- [Frame probe contract](../../docs/protocol/mokly-frame-probe.md)
- [Frame probe wire protocol](../../docs/protocol/mokly-frame-probe-wire.md)
- [Frame probe wire protocol v6](../../docs/protocol/mokly-frame-probe-wire-v6.md)
- [Frame link navigation](../../docs/protocol/mokly-frame-link-navigation.md)
- [Logical navigation](../../docs/protocol/mokly-navigation.md)
- [Selection and events](../../docs/protocol/mokly-viewer-selection.md#selection-events-and-imperative-use)
- [Static delivery](../../docs/protocol/mokly-export-delivery.md)
- [Shell delivery contract](../../docs/protocol/mokly-shell-delivery.md)
- [Model package](../model/README.md)
- [Viewer package](../viewer/README.md)
- [Package and consumer boundary](../../docs/architecture/package-boundary.md)
