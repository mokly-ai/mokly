# Frame Mount Lifecycle

Status: In Firefox, some changes of the viewer can wait after a return from the browser's cache until a later change shows them, until the stopped render item (`plans/follow-ups/firefox-stops-viewer-renders-after-a-cached-return.md`) removes the cause. The live opening waits for Milestone 5 of the live screens plan (`plans/live-screens.md#milestone-5-frame-probe-and-adapter`).

This continues the [viewer frame adapter contract](./mokly-frame-adapter.md#mount-lifecycle).
It defines how a mount loads its document, how a host opens a frame for its
mount, how a new session replaces an old one, which later loads end a mount,
how a host mounts the frame again, and what happens when the host page returns
from the browser's cache.

## Loading

A mount has no time limit while the frame's document loads. Until it settles,
each load gives it 5,000 ms to accept a document or get a reply, or it rejects
with `timeout`. A request without a reply in 5,000 ms rejects with `timeout`
and disposes the mount, so every later request rejects with `disposed`.
A mount rejects with `version` when its document's frame probe speaks an
earlier wire version that the adapter recognises but does not run, so no mount
of it can succeed.
Decision: Serve renders pages on demand, so no fixed load limit fits.
Mount navigates with iframe history replacement semantics.

## Opening

The `load` event of a frame on a separate origin does not say which document
loaded. So such a frame loads nothing before its mount: its first navigation
is the navigation of the mount.

```ts
interface FrameOpening {
  sandbox:
    | "allow-same-origin allow-scripts"
    | "allow-same-origin allow-scripts allow-forms";
  src: string;
}
```

`postMessageAdapter` has `opening(url, hostOrigin, options?)`, which gives the
`sandbox` and the `src` of the mount of `url` on a page of `hostOrigin`. The
`live` option gives the sandbox of a
[live view](./mokly-live-screens-frame.md#the-adapter). The `src` holds
the `mokly-host` parameter of the
[handshake](./mokly-frame-probe-wire.md#cross-origin-mount-and-handshake). A
host sets both attributes before the `<iframe>` enters the document. It then
calls `mount` with the same `url` before the frame can load, such as in the
same task. `opening` returns `undefined` for a `url` or a `hostOrigin` that the
mount rejects.

A `postMessageAdapter` mount starts no navigation while its frame still loads
the mount's own address, from the opening or from an earlier mount. It
navigates every other frame. The attributes of the opening stay on the
`<iframe>` until a mount of another adapter changes them.

The React shell opens each new `<iframe>` with the `opening` of its adapter.
For an adapter without `opening`, such as `sameOriginAdapter`, the shell sets
the portable `src`, and the `<iframe>` keeps it after the adapter takes
ownership. A host that wraps an adapter passes its `opening` on.

Decision by Cal on 2026-12-21: the host opens the frame at the address of its
mount, because no earlier `load` then exists that the mount can take as its
own. These options were rejected:

- A frame probe that names its document, because a frame without scripts has
  no probe that answers.
- A new handshake at each load before the mount settles, because a frame can
  load only the document without scripts.
- A mount that waits for the first load, because each frame then loads its
  page twice.
- A second navigation after a timeout, because the frame is then ready five
  seconds late.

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
A frame mounts its [standby](./mokly-shell-standby.md) at the intent, before
the switch. The React shell takes the session of that mount only at the
switch, and it acts on no event of that mount before then.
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
loading state, because its page stays visible. This holds also when the load
comes before the shell has applied a usage change that came during the mount.
Its page stays usable in the Browse tab. In Inspect, the
[hold](./mokly-viewer-selection-canvas.md#clicks-by-tab) keeps it from input
until the shell mounts the frame again. At a later load, the
shell mounts a frame again only when a built-in adapter made the frame's mount,
that mount has ended, and the frame's same-origin document is its assigned
resource, such as after the reader goes back. The shell mounts nothing at a
load of another resource. It also mounts nothing at a load of a document that
it cannot read, such as a page on a separate origin. A frame of a custom
adapter gets no fresh mount at a later load. The one exception is a mount that
ended at the return of a [kept host page](#kept-host-pages).

Decision: apart from that exception, the shell mounts a frame again only at a
load of its assigned resource, because a fresh mount navigates the frame to that resource and would
undo the reader's own navigation. A fresh mount at each later load was
rejected for that reason. A fresh mount after a request rejects with
`disposed` was rejected for the same reason, and because the shell makes no
request while nothing changes. A fresh mount of a custom adapter's frame was
rejected, because the shell cannot tell whether a custom mount ended, and a
custom mount that resolves before the load of its own navigation would mount
again without end.

## Kept Host Pages

A browser can keep the host page in its back/forward cache when the reader
leaves it, and show the same page again at Back or Forward. The host page and
the pages of its frames stop and continue together. So each ready mount of a
built-in adapter continues, with its frame probe, its pick, its highlights, its
Inspect state, and the markers that use it. This holds at each leave and
return. A `pagehide` with `persisted` false says that the browser drops the
page. It ends each mount and the work of each frame probe.

At a return, the adapters repair what the browser stopped or lost:

- A `postMessageAdapter` mount that is ready sends `hello` again in its
  session. A frame probe answers with `ready`. The mount ends when no `ready`
  comes in 5,000 ms, when a request times out before the `ready`, or when a
  request from before the return still has no reply at the `ready`, because the
  browser lost its message. The frame probe of an earlier Mokly gives no answer,
  because it ended its work when the page left.
- A mount that has not settled greets a document that has loaded again, with a
  new limit of 5,000 ms. It navigates the frame again when the document has not
  loaded, or when `sameOriginAdapter` has not accepted it, because a browser can
  stop a load when it keeps the page.

A mount that ends at a return sends no event. A request that times out rejects
with `timeout`, and each other request rejects with `disposed`. The React shell
then empties only that frame and mounts it again. The new document has a frame
probe that no earlier session reached, also when the address has a fragment.
The frame loses its scroll position, and a page that the reader opened in it
during the check and that has not loaded yet. A host highlight in the frame
goes, a host pick that waits for the reader ends with `navigation`, and the
markers of the frame are `unavailable` until the new mount is ready.

Decision: the mount follows the life of its page, because then no second path
must repair a page that works. These options were rejected:

- A new mount of every frame at each return, because a frame on a separate
  origin then loads again and loses its scroll position each time.
- A reload of the host page at its return, because the reader then loses the
  place that the browser kept.
- A host page that the browser cannot keep, because each Back then loads the
  whole viewer again.

## Related Docs

- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Same-origin frame documents](./mokly-frame-adapter-same-origin.md)
- [Cross-origin frame adapter](./mokly-frame-adapter-cross-origin.md)
- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame Inspect state](./mokly-frame-inspect-state.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
