# Viewer Frame Adapter

Status: `canvasKeys` is not implemented yet; the keyboard shortcuts change (branch `calummoore/key-commands-shortcuts-anal`) builds it in its Milestone 4. During an element highlight or an element pick, the viewer still waits for the clear of every mounted frame and ignores a failed clear, until the frame mode clears item (`plans/follow-ups/frame-mode-clears-lack-one-owner.md`) gives the clears one owner. Frame boxes still ignore `clip-path`, until the clip path item (`plans/follow-ups/frame-clip-ignores-clip-path.md`) reads it. Frame boxes still ignore clip margins and clip at overflow ancestors that do not clip the box in CSS, until the containing blocks item (`plans/follow-ups/frame-clip-edges-follow-containing-blocks.md`) follows the CSS model. A turned, mirrored, or skewed container still clips frame boxes and scrolls at a wrong client area, until the transforms item (`plans/follow-ups/frame-clip-ignores-transforms.md`) maps them. Frame boxes still miss three paint cases of CSS, such as a visible child of a hidden wrapper, until the paint rule item (`plans/follow-ups/frame-paint-rule-misses-css-cases.md`) applies them. The cover check still follows hit tests, not paint, until the cover check item (`plans/follow-ups/frame-cover-check-follows-hits-not-paint.md`) decides occlusion by paint. A hover or a click of a replaced frame whose custom adapter settles its measurement late still holds the replacement's host events, until the obsolete hover item (`plans/follow-ups/obsolete-hover-blocks-host-events.md`) ends that wait. A late box model request of a custom adapter of a replaced frame still holds the selection box and its tags of the next selection, until the box reader item (`plans/follow-ups/box-reader-waits-across-sessions.md`) ends that wait.

## Public Interface

The [frame package](./mokly-frame-package.md) defines these types and the
built-in adapters, and `@mokly/viewer` re-exports them. `CatalogueUsage` is the
generated type of the [usage records](./mokly-component-usage-records.md).

```ts
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface InstanceBoundary {
  key: string;
  ranges: readonly { id: string; boxes: readonly Box[] }[];
}
interface BoxSides {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
interface InstanceBoxModel {
  box: Box;
  border: BoxSides;
  padding: BoxSides;
}
interface FrameMount {
  url: URL;
  usage: CatalogueUsage;
  signal?: AbortSignal;
  onEvent?: (event: FrameEvent) => void;
  canvasInput?: boolean;
  canvasScroll?: boolean;
}
type NavigationTarget =
  | { kind: "self" | "top" | "parent" | "blank" }
  | { kind: "named"; name: string };
interface FrameNavigation {
  screenPath: string;
  fragment?: string;
  target: NavigationTarget;
  activation: "primary" | "modified" | "middle";
}
type FrameErrorCode =
  | "origin"
  | "timeout"
  | "unavailable"
  | "invalid-message"
  | "invalid-boundary"
  | "limit"
  | "missing-instance"
  | "disposed"
  | "version";
type FrameEvent =
  | {
      type: "hover";
      key: string | null;
      boxes: readonly Box[];
      /** The session id of the element under the pointer. */
      element?: number;
    }
  | {
      type: "click";
      key: string | null;
      boxes: readonly Box[];
      element?: number;
    }
  | { type: "layers" }
  | { type: "navigation"; navigation: FrameNavigation }
  | { type: "external-link"; url: string }
  | { type: "pick-end"; reason: "escape" }
  | { type: "geometry" }
  | CanvasInputEvent
  | { type: "error"; code: FrameErrorCode };
interface MountedFrame {
  updateUsage?(usage: CatalogueUsage): Promise<void>;
  listInstanceBoundaries(): Promise<readonly InstanceBoundary[]>;
  highlight(
    keys: readonly string[],
    mode: "off" | "highlight" | "pick",
  ): Promise<void>;
  scrollTo(key: string): Promise<void>;
  boxModel?(key: string): Promise<InstanceBoxModel | null>;
  contentBox?(): Promise<Box | null>;
  canvasScroll?(forward: boolean): Promise<void>;
  inspect?(on: boolean): Promise<void>;
  subscribe(listener: (event: FrameEvent) => void): () => void;
  dispose(): void;
}
interface FrameAdapter {
  mount(frame: HTMLIFrameElement, view: FrameMount): Promise<MountedFrame>;
}
declare function sameOriginAdapter(): FrameAdapter;
declare function postMessageAdapter(options: {
  frameOrigin: string;
}): FrameAdapter;
```

Current frames derive routes from `url` under `/static/mokly-generated/`; no prefix or route override exists.

Mount validation follows the [artifact path contract](./mokly-artifact-paths.md#frames-and-reverse-mapping).
Caller-approved query parameters are retained; no selectors or comparison paths
are accepted.
An inspection request applies only to the frames that it names. A sibling
frame's missing evidence cannot fail a scoped request, and the viewer does not
await pending unrelated mounts. The viewer clears an unrelated mounted frame
with `highlight([], "off")`, which requires no available usage.
`listInstanceBoundaries()` supplies the masks, the labels, and marker
placement. A failed highlight removes its partially applied masks and labels.
After a replacement, obsolete caller promises reject with `disposed`, including
when a custom adapter settles late. Obsolete refreshes and errors cannot change the
replacement's picking, labels or host events. A geometry event that arrives
while host presentation activates or a measurement runs causes one trailing
refresh of the current session. It starts no competing boundary list and is
not lost behind a stale result.

Boxes are finite CSS pixels relative to the frame's visible content viewport,
after internal scrolling, clipping ancestors and occlusion, before host scaling.
Widths/heights are nonnegative. Multi-root/text instances can have several
boxes per range; hidden/null ranges have empty arrays. Report all authenticated
instance boundaries, including empty ones, without invented geometry. Parent
code translates/clips boxes to the outer frame and host viewport. Geometry
changes invalidate measurements on scroll, resize, mutation and font/image load.
Both built-in adapters run one event runtime and one set of clipping rules,
under the [frame package contract](./mokly-frame-package.md#built-in-adapters).
`scrollTo` scrolls the first rendered range into nearest view, including inner
scroll containers; null output is a successful no-op, an absent key is an error.

An adapter draws nothing in the host document or in the preview. Its
`highlight` sets the keys and the mode of its pick listeners. In
`postMessageAdapter`, a `highlight` call settles under the rules of its
[state channel](./mokly-frame-adapter-cross-origin.md#state-channel). The shell
draws the mask and the labels of the
[highlight visuals](./mokly-component-explorer.md#highlight-components) with
components of the [shared UI package](./mokly-ui-package.md), from the boxes
of `listInstanceBoundaries()`. A cross-origin mask redraws after one message
round trip, as its labels do. Decision: the shell draws every mask, not an
adapter or the frame probe, because each of those drawings is a second
implementation outside the shell's React tree.

Highlighting preserves consumer pixels/layout/styles, and `off` restores
normal link activation unless the [Inspect state](#inspect-state) is on. Pick
intercepts instance selection before product links, under the frame's [input listeners](./mokly-frame-canvas-input.md#input-listeners); Escape emits `pick-end`.
Every adapter follows the hover rule of the
[selection contract](./mokly-viewer-selection.md#selection-events-and-imperative-use):
`hover` names the instance that a `click` at the same point would report.
While the latest `highlight` call holds mode `highlight` or `pick`, hover and
click report only its keys; in mode `off`, they report any instance. Of nested
reportable instances under the pointer, the innermost wins. A click without a
pointer position, such as Enter or Space on a focused control, reports its
target, not the point at the frame's top-left corner. A right-button
`auxclick` is not a click. Subscriptions share one installation and return
idempotent cleanup. Disposal removes listeners, observers and scheduled work,
rejects pending operations, and is idempotent. Host-side errors use the codes
above; diagnostics are not extracted from consumer text.

## Mount Lifecycle

After a mount settles, a later load of its frame ends the mount unless the
mount accepts the new document. The mount then sends no event, and each later
request rejects with `disposed`. The
[frame mount lifecycle](./mokly-frame-mount-lifecycle.md) defines the time
limits of a mount, how a new session replaces an old one, which later loads
each built-in adapter accepts, and when a host and the React shell mount the
frame again.

## Usage

Inspection needs the ready usage of the mount's document. The
[frame usage contract](./mokly-frame-usage.md) defines when a mount inspects,
the optional `updateUsage`, and how the viewer coordinates a usage change.

## Elements

The optional element methods list the element layers of the mount's
document, and measure, scroll to, and pick its elements by session id. `hover`
and `click` can name the element under the pointer in `element`, and the
`layers` event says that the layers changed. The
[frame elements contract](./mokly-frame-elements.md) defines them, and a click
whose `key` is null.

## Box Model

`boxModel(key)` measures the box model of one instance. The
[frame box model contract](./mokly-frame-box-model.md) defines it.

## Content Box

`contentBox()` measures the rendered content of the mount's document, so
that the viewer can size a component's frame to it. The
[frame content box contract](./mokly-frame-content-box.md) defines it.

## Canvas Input

Set `canvasInput` to forward canvas input and focus from the frame's document.
`canvasScroll` chooses whether its plain wheel scrolls it or reaches the canvas.
The [frame canvas input contract](./mokly-frame-canvas-input.md#events-and-adapters)
defines `CanvasInputEvent`, that choice, the subscription, and `canvasKeys`,
the [key list](./mokly-frame-canvas-input.md#keys) that adds to these types.

## Inspect State

The optional `inspect(on)` turns the frame's Inspect state on and off. While
the state is on, the frame stops the default action and the propagation of
each unmodified primary press and click, and it still reports the click. The
[frame Inspect state contract](./mokly-frame-inspect-state.md) defines it.

## Same-Origin Documents

`sameOriginAdapter` mounts documents on the viewer's origin. The
[same-origin frame documents](./mokly-frame-adapter-same-origin.md) contract
defines how it authenticates, reuses and replaces them, and which viewer-owned
documents bypass it.

## Cross-Origin Adapter

`postMessageAdapter` mounts a frame on a separate origin. The
[cross-origin frame adapter](./mokly-frame-adapter-cross-origin.md) contract
defines its state channel and links the contracts of its mount and its wire.

`postMessageAdapter` mounts only current documents. An embedded viewer that
follows a Serve on another origin, as
[live sources](./mokly-viewer-live.md#following-serve) say, mounts each edited
preview of the render route with the same handshake. That mount accepts only
a document of one render bundle on Serve's origin. The viewer reads the
render response and checks preview expiry under the
[host transport rules](./mokly-shell-fences.md#host-transport).

## Related Docs

- [Frame package](./mokly-frame-package.md)
- [Frame mount lifecycle](./mokly-frame-mount-lifecycle.md)
- [Frame usage](./mokly-frame-usage.md)
- [Frame elements](./mokly-frame-elements.md)
- [Frame box model](./mokly-frame-box-model.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
- [Frame Inspect state](./mokly-frame-inspect-state.md)
- [Frame content box](./mokly-frame-content-box.md)
- [Same-origin frame documents](./mokly-frame-adapter-same-origin.md)
- [Cross-origin frame adapter](./mokly-frame-adapter-cross-origin.md)
- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame probe](./mokly-frame-probe.md)
- [Frame link navigation](./mokly-frame-link-navigation.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
