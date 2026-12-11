# Component Control Requests

Status: Serve without `--host-origin` still keeps the element map bytes of a document after it leaves the map out of the bundle and the budget, until [the preview store item](../../plans/follow-ups/preview-store-keeps-uncharged-bytes.md) frees them. A preview bundle still holds the element map of its document and leaves the map out when the map passes the budget, until [Milestone 5 of the element data plan](../../plans/element-data-from-the-page.md#milestone-5-core-stops-writing-maps) removes the map.

This continues the
[component controls contract](./mokly-component-controls.md#rendering-boundary).
It defines the request, security, queue, memory, and revision rules of the
control render route.

## Request And Lifecycle Rules

The route exists only in local Serve; the static output has no route and
makes no background request. Serve accepts JSON POST only, caps request
bodies at 64 KiB, rejects unknown fields and an invalid entry, view, or
override combination, and validates `unset` against optional controlled props.
Structured error codes for invalid input, an unknown entry, a stale revision,
a render failure, and a temporary capacity limit map to 400, 404, 409, 422,
and 429; oversized bodies return 413, unsupported methods 405, and an expired
render id 410. A render failure's typed diagnostic is written to stderr through
the reporter; the response carries a generic failure message without resource
paths or other internal detail.

When controls are active, every Serve request requires `Host` to be exactly
`localhost:<port>` or `127.0.0.1:<port>`, where `<port>` contains only decimal
digits, has no leading zero, and is between 1 and 65535 inclusive. An explicit
port is required; other hostnames, IP spellings, IPv6, whitespace, suffixes,
and userinfo are rejected. A non-loopback `Host` returns 403 for the whole
catalogue, including ordinary pages and static assets. The `Host` port need
not equal the listening port, so forwarded local ports work. Serve binds only
`127.0.0.1`; IPv6 is out of scope. Forwarded headers (`x-forwarded-*`) grant
nothing and never repair `Host`, `Origin`, or authorization.

On a render POST, `Origin` must equal `http://` plus the accepted `Host`
exactly, including its explicit port, or the
[host origin](./mokly-serve-host.md#render-calls), and `X-Mokly-Render-Token` must equal the
render token. No case folding, default-port removal, trailing slash, or scheme
substitution is allowed. Preview GET and HEAD require `Host` validation and the
authenticated render id, without `Origin` or the token. The token is a random
value chosen once per server process, delivered only in the render capability of
the live descriptor v3 as `render: { url: "/mokly-viewer/components/render",
token }`, and never present in the index, a detail, a document, or consumer
frames; a new server process means a new token. Without a
[host origin](./mokly-serve-host.md), Serve sends no CORS header on any route, so a foreign page
cannot read the descriptor or call the route, and missing or invalid
authorization returns 403. Loading a foreign web page cannot cause consumer
render code to execute through this route.

Text and number edits are debounced by 150 ms; boolean and select edits
submit immediately. The shell creates one random 32-hex `pageId` per mounted
edit owner and viewport and scheme context and keeps it until navigation or
reload, so repeated edits for one visible context coalesce while
simultaneous contexts cannot supersede each other; it is a queue key, not
authority. Each edit owner has one active request and at most one latest
queued replacement; sequence and revision checks discard stale responses.
Obsolete requests are cancelled on a newer edit, navigation, reset, entry or
context change, or disconnect, and cancellation never leaves a loading state.

A control render does not block Serve from answering other requests. Serve
runs one active job per page and at most eight queued jobs server-wide. It
coalesces superseded jobs from one page. A job that passes ten seconds
fails with a render failure; a sidecar render that passes its own deadline
follows the [sidecar contract](./mokly-sidecar.md#cancellation-and-timeouts),
so a hanging consumer render cannot hang Browse or shutdown.

Preview document bundles, with usage, props, and resource bytes,
live in a process-local memory store behind opaque render ids; nothing is
spilled to disk, not to the cache directory, the OS temporary directory, or any
root. Temporary documents never enter the saved document cache, saved
comparison inputs, the watch set, or a publication. Content-addressed fragments
may use the bounded fragment cache. Reading public assets is allowed; generated
asset bytes stay in the same memory bundle as their document and are served
through its render id. At most sixteen bundles and 32 MiB of encoded document,
metadata, and resource bytes are kept. Serve rejects a result if its bundle
exceeds the budget. A bundle
expires after five minutes. A valid but expired id returns 410 without an
unbounded expired-id table. A malformed or foreign id returns 404. Eviction
never reuses an id, and a page may re-render its current validated props after
expiry. Every memory response uses `Cache-Control: no-store`,
`X-Content-Type-Options: nosniff`, and a fixed validated MIME type.

A publication with a new revision invalidates the old revision's requests: a
request that carries an older revision returns 409, and queued work of the old
state is discarded. On a 409 the shell keeps the preview pending, refreshes the
index once unless a refresh is loading, and retries with the installed revision
after it adopts the new state, also while the event stream is down; it shows the
failure only when that retry fails. The shell checks each field and the props as
a whole before it renders, so a 400 after those checks pass shows `These values
are not valid together.` Shutdown stops admission, rejects queued work, cancels
active renders, and releases the memory store. Controls cannot delay a watched
rebuild, a publication, or a comparison generation.

## Related Docs

- [Component controls](./mokly-component-controls.md)
- [Render sidecar](./mokly-sidecar.md)
- [Shell delivery and read model routes](./mokly-shell-delivery.md)
