# Embeddable Viewer: Live Sources And Credentials

This page supplements the [embeddable viewer contract](./mokly-viewer.md) with
the `credentials` and `live` options of `MoklyViewer`. The
[viewer API declarations](./mokly-viewer-api.md) give their types.

## Credentials

`credentials` is `"omit"` or `"include"`. Without the option, the embedded
viewer uses `"omit"`.

An embedded viewer sends every read of its artifact origin with the mode of
its `credentials` option. These reads are:

- the URL index and each refresh of it
- each detail URL
- the deployment file
- each comparison request and each renewal of a comparison generation
- each pane document, each removed-preview document and each renewal of them
- with a live source, the live descriptor, the event stream, each render call
  and each expiry check of a preview URL

The other [fetch rules](./mokly-shell-fences.md#fetch-and-fences) stay. Every
read stays on the artifact origin, and the viewer rejects a redirect outside
that origin. The standalone shell keeps `same-origin` for every read.

A server that answers credentialed reads sends the exact origin of the host
page in `Access-Control-Allow-Origin`. It also sends
`Access-Control-Allow-Credentials: true`. Without both fields, the browser
gives the viewer no answer.

Decision: one credentials mode for every read of the artifact origin, rather
than a fetch function of the host. The event stream and the frames cannot use
a function of the host. One mode also keeps one origin under one policy.

## Live Sources

`serveLiveSource({ origin })` makes the `live` value for a Serve on another
HTTP(S) origin. `origin` is a string or a `URL`. The call throws a `TypeError`
for any other value, such as a value with a path, a query, a fragment or
userinfo.

`live` needs a URL `index` on the origin of the live source. With an object
index or an index URL on another origin, the viewer shows the failed state of
the catalogue. It then reports `onError` with `code: "catalogue"`.

The Serve admits the origin of the host page as its
[host origin](./mokly-serve-host.md), so that the host page can frame and
inspect its documents and call its render route.

## Following Serve

With `live` and an index that carries `live`, the embedded viewer follows
Serve as the standalone shell does:

- It reads the [live descriptor](./mokly-shell-delivery.md#live-descriptor).
- It follows the event stream.
- It adopts each revision in place, as
  [Updates In Serve](./mokly-shell-delivery.md#updates-in-serve) says.
- It edits props through the render route of the
  [component controls contract](./mokly-component-controls.md#rendering-boundary).
  It mounts each edited preview on the origin of the live source, through the
  handshake of the [cross-origin adapter](./mokly-frame-adapter.md#cross-origin-adapter).
- It asks Serve for comparisons in live delivery, as
  [selected comparisons](./mokly-selected-comparisons.md) say.

The event stream opens again after it closes. The first new attempt starts 1
second after the close. Each later attempt waits twice as long as the attempt
before it, up to 30 seconds. After a message arrives, the next wait is 1
second again.

Decision: the stream opens again after every close, rather than once, because
a proxy, a Serve restart or a renewed credential can end it.

A message whose `data` is another `deploymentId` shows that another Serve
process answers. The viewer then reads the index again. It mounts the new
catalogue with the same selection, and it reports no error.

Decision: the viewer mounts the new process itself, rather than the host
replacing `index`, because a URL index keeps its address.

## Without A Live Source

Without `live`, an embedded viewer opens no event stream. It reads pinned
comparisons, and its Props controls stay read-only. A live source with an
index that carries no `live` changes none of this.
