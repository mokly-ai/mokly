# Embeddable Viewer Live Sources

Status: Inspect does not show the [Props section](./mokly-component-inspector-sections.md#props-section) for now, so no reader can edit props. The Props section item (`plans/follow-ups/show-props-section-in-inspect.md`) shows it again.

`serveLiveSource({ origin })` makes a `ViewerLiveSource` for a Serve. Supply
an HTTP(S) origin as a string or `URL`. The call throws `TypeError` for a
path, query, fragment, userinfo, or other scheme.

Pass `live` with an absolute `index` URL on that origin. The viewer reads
its own details. For a removed entry, it uses the `comparisonUrl` of the
index it checks the detail against. The [viewer API](./mokly-viewer-api.md)
requires `detail` for other sources and excludes it for live sources. If
the viewer receives an object index or an index URL on another origin with
`live`, it shows the failed catalogue state and reports `onError` with
`code: "catalogue"`.

Serve admits the embedding page's origin as its
[host origin](./mokly-serve-host.md). This allows the host to frame and
inspect documents and call the render route.

## Host Transport

The optional `ViewerLiveTransport` takes a `ViewerLiveRead` for each viewer
read of the live origin. The embedded viewer uses `credentials: "omit"`
when it makes its own requests. Frames navigate to their documents using the
browser and their frame adapter.
[Host transport rules](./mokly-shell-fences.md#host-transport)

## Following Serve

When the index advertises live delivery, the embedded viewer reads the
[live descriptor](./mokly-shell-delivery.md#live-descriptor). It follows
Serve's event stream and adopts each revision in place. It edits props
through the [render route](./mokly-component-controls.md#rendering-boundary)
and mounts the edited frame on Serve's origin. It requests comparisons
through [live delivery](./mokly-selected-comparisons.md).

The viewer reads the event stream with streaming fetch and parses
`text/event-stream`. It schedules a new attempt after a request error or a
normal close. The delay begins at 1 second and doubles up to 30 seconds.
When a stream opens, the next delay resets to 1 second.

Decision: reconnect after every close. Opening the stream only once would
stop updates after a proxy close, a Serve restart, or a credential renewal.

A stream message, index refresh, or detail fence can show that another
Serve deployment answers. The viewer then reads the index again and mounts
the new catalogue with the same bound record and route fragment or instance.
It restores a comparison mode when the entry still supports it. It reports
no catalogue error for the replacement.
[Selection rules](./mokly-viewer-selection.md#selection-events-and-imperative-use)

Decision: the viewer mounts the replacement deployment itself. Requiring the
host to replace `index` was rejected because the URL keeps its address.

## Without Live Delivery

An embedded viewer opens the stream only when it has a live source and the
index advertises live delivery. Otherwise it reads pinned comparisons and
shows read-only Props controls.

## Live Transport Types

```ts
import type { ViewerRead } from "@mokly/viewer";

/** An opaque Serve on another origin; only `serveLiveSource` makes one. */
type ViewerLiveSource = import("@mokly/viewer").ViewerLiveSource;
declare function serveLiveSource(options: {
  origin: string | URL;
}): ViewerLiveSource;
interface ViewerLiveRead extends Omit<ViewerRead, "kind"> {
  kind:
    | ViewerRead["kind"]
    | "index"
    | "detail"
    | "deployment"
    | "live"
    | "events"
    | "render"
    | "preview"
    | "stylesheet"
    | "font";
  method?: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
}
type ViewerLiveTransport = (read: ViewerLiveRead) => Promise<Response>;
```
