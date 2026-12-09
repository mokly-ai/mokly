# Frame Mount Lifecycle

Status: When a later load ends a `postMessageAdapter` mount before the React shell has applied a usage change that came while the frame mounted, the frame still shows an error with Try again, although its page stays usable. The [follow-up item on mount ends](../../plans/follow-ups/shell-learns-of-mount-ends-only-at-loads.md) keeps such a frame ready.

This continues the [viewer frame adapter contract](./mokly-frame-adapter.md#mount-lifecycle).
It defines how a mount loads its document, how a new session replaces an old
one, which later loads end a mount, and how a host mounts the frame again.

## Loading

A mount has no time limit while the frame's document loads. Until it settles,
each load gives it 5,000 ms to accept a document or get a reply, or it rejects
with `timeout`. A request without a reply in 5,000 ms rejects with `timeout`
and disposes the mount, so every later request rejects with `disposed`.
A mount rejects with `version` when its document's frame probe speaks an
earlier wire version that the adapter recognises but does not run, so no mount
of it can succeed.
Decision: Serve renders pages on demand, so no fixed load limit fits.
Mount navigates with iframe history replacement semantics; the
React shell retains its initial portable `src` after an adapter takes ownership.

## Sessions

A ready same-origin document may be reused only after mount-scoped authentication
accepts it. A superseded same-origin load may arrive during that handoff; it
cannot fail or be adopted by the current mount, which remains pending for the
exact assigned resource. A view or scheme swap, disposal, or a load that ends
the mount under the [later load rules](#later-loads) invalidates the old
session and its pending work; responses from it never update a new mount.
The React shell supplies `onEvent` before calling `mount`. A conforming adapter
records that receiver before it starts replacing an already-visible document.
Passing the same callback to `MountedFrame.subscribe` adopts this mount-time
subscription rather than installing a duplicate; the returned cleanup restores
ordinary subscription semantics. This closes the interval between React session
ownership and mount readiness without treating a loading frame as unenhanced.
Callers that omit `onEvent` retain the explicit post-mount `subscribe` interface.
An optional mount signal cancels both pending initialization and an active
session. Built-in adapters remove cancellation listeners on disposal. Viewer
cleanup also fences late custom-adapter results and disposes them immediately.

## Later Loads

After a mount settles, a later load of its frame ends the mount unless the
mount accepts the new document:

- `sameOriginAdapter` accepts a document of the frame's assigned resource,
  such as a reload, under its
  [document authentication](./mokly-frame-adapter-same-origin.md#document-authentication).
  It ends the mount at a load of any other document, also while the frame's
  `src` still names the assignment.
- `postMessageAdapter` accepts no later document, so each later load ends the
  mount.

A load ends the mount as [disposal](./mokly-frame-adapter.md#public-interface)
does. The mount sends no event for the end, and each later request rejects
with `disposed`. A host that needs the frame again, such as after the reader
goes back to the assigned page, mounts the frame again.

Decision by Cal on 2026-12-05: in both built-in adapters, a load that a
settled mount does not accept ends the mount, because a mount must not report
success through a document that the frame no longer shows. These options were
rejected:

- An event that tells the host of the end, because it needs a new public
  event, or an error code that the viewer does not count as a failed frame.
- A runtime that a reloaded page of the assigned resource gets when it
  commits, before its `load` event, because it changes the readiness rule of
  same-origin documents.
- An Inspect hold that starts again at each load, with a new `inspect` call,
  because the [hold](./mokly-viewer-selection-canvas.md#clicks-by-tab) already
  covers a frame whose mount a load ended: such a frame has no ready mount.

The React shell does not count a mount that a load ended as a failed frame.
When a load ends the mount of a built-in adapter, the shell ends its session of
the frame at that load, so no inspection, marker, or usage update uses the
ended mount. The frame keeps its page and its status. It shows no error and no
loading state, because its page stays visible. Its page stays usable in the
Browse tab and in Changes. In Inspect, the
[hold](./mokly-viewer-selection-canvas.md#clicks-by-tab) keeps it from input
until the shell mounts the frame again. At a later load, the
shell mounts a frame again only when a built-in adapter made the frame's mount,
that mount has ended, and the frame's same-origin document is its assigned
resource, such as after the reader goes back. The shell mounts nothing at a
load of another resource. It also mounts nothing at a load of a document that
it cannot read, such as a page on a separate origin. A frame of a custom
adapter gets no fresh mount at a later load.

Decision: the shell mounts a frame again only at a load of its assigned
resource, because a fresh mount navigates the frame to that resource and would
undo the reader's own navigation. A fresh mount at each later load was
rejected for that reason. A fresh mount after a request rejects with
`disposed` was rejected for the same reason, and because the shell makes no
request while nothing changes. A fresh mount of a custom adapter's frame was
rejected, because the shell cannot tell whether a custom mount ended, and a
custom mount that resolves before the load of its own navigation would mount
again without end.

## Related Docs

- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Same-origin frame documents](./mokly-frame-adapter-same-origin.md)
- [Cross-origin frame adapter](./mokly-frame-adapter-cross-origin.md)
- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame Inspect state](./mokly-frame-inspect-state.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
