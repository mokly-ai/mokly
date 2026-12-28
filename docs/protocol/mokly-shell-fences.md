# Shell Fetch And Fences

Status: A preview metadata response of the host transport with no final URL still passes the final URL check, until the transport final URL item (`plans/follow-ups/transport-metadata-skips-final-url-check.md`) checks it.

This page supplements the [shell delivery contract](./mokly-shell-delivery.md)
with the rules that fetch the read model and fence each detail file.

## Fetch And Fences

At start the shell fetches the index, then the family file of the routed
entry, which holds a parent with all of its variants. A use case also
needs the family file of each step screen whose views its frames show. These
files are the route details. The navigation renders when the index arrives.
Browse's head shows what the index gives at once. Props, Used by and the text
of the head that the details carry wait for all route details, under the
[inspector design](./mokly-component-inspector-design.md#browse). The stage
does not wait for them: it draws the section from the index, and its frames
load beside the route details, under the
[canvas stage](./mokly-shell-canvas-stage.md#section).
The shell does not request the deployment file `mokly-viewer/deployment.json` on
the first load. On in-shell navigation it commits the route from the index at
once and fetches the destination's details. A static catalogue requests the file
with each detail request of that navigation, and before it opens a comparison or
a removed entry. It requests the file again on each change of the shown views or
the mode of an open comparison, once for each change and not for each row. It
also requests the file on the first in-shell navigation to a screen whose family
file arrived with another entry. During the check, the frames of that screen
show their old pages only as pictures, and they load the new pages after it.
A [standby](./mokly-shell-standby.md) requests no deployment file, and a ready
standby of that screen shows only after the check.
An embedded
viewer makes this request only when it fetched the index from a URL. Each check
uses the catalogue origin root. An unreadable or missing file changes nothing.

The separate deployment file checks old static tabs, so unchanged details keep
their bytes across deployments. The rejected record-and-detail id misses
viewer-only deployments and removed comparisons.

The shell checks each current family file of the route once, in this order:
`revision`, then `detailId`, then identity, then the file's `path` and `kind`
against its parent's index record. The `detailId` of a family is the
one on its parent's index record. Revision comes first because newer Serve
files have new ids. Decision: the fence also compares the `path` and the
`kind` of a file with its index record, and no other field. The `detailId`
already binds a file that Mokly wrote to that record, but the viewer places
the schema and the usage lists by the file's `kind`. Dropping the two checks
was rejected, because a file that another tool changed could then open under
a kind that the index does not give. Comparing more fields was rejected,
because it checks the content, which the viewer trusts. A revision
mismatch refetches the index once. If the revision still disagrees, the entry
shows its unavailable state with retry. If the revision matches but the
`detailId` differs, the detail has the replaced status in a static build and in
Serve. The standalone shell performs a full page load. An embedded host
without live delivery receives one `onError` and keeps its state. An embedded
viewer following Serve reloads the index with the same selection. The replaced
shell stops its reads, closes its stream, and reports no later failure.
An identity, `path`, or `kind` mismatch leaves the entry unavailable with retry. A route
shows that state only after each of its details has arrived, failed, or been
replaced. Until then its section stays, and an embedded host still
receives the `onError` of each failure at once. Separate delivery for Used by was
rejected because it adds delivery state without reducing the first load's data.
A failed load counts only for the file that failed. When a new index names
another file for the entry, or lists the entry again, the shell loads that
file without a retry. While each new index names the failed file, only a retry
or a [publication refresh](./mokly-shell-delivery.md#updates-in-serve) of its
route loads it again. A file that arrives ends its earlier failure.
A route that still waits for a detail has the replaced delivery status: in both
hosts its stage keeps the frames that it shows, never the unavailable state,
until the new data arrives with a page load, live reload, or `index` from the
host.
A route whose details all arrived keeps them. A historical file is accepted
only when its `identity` equals the index, its `path` selects the index's
removed record, and its `kind`, `snapshotId` and `detailId` equal that
record; it has no `revision`. Held files stay installed when a new index lists the same
`detailId`; a current family file also keeps its `revision`.

Index, detail, deployment file, and descriptor fetches use GET without custom
headers. The standalone shell sends `credentials: "same-origin"`. An
embedded viewer sends `credentials: "omit"` on reads it makes itself.
The [host transport](#host-transport) can carry the reads listed below.
Decision: the standalone shell reads only the
stub's origin, which can need its cookie, for example behind a private preview
proxy; `omit` was rejected because such a proxy then rejects every read after
the page loads.
URL sources use HTTP(S) without userinfo or fragments. Fetches stay same-origin
and reject cross-origin redirects. In Serve the index, the details, and the live descriptor use `Cache-Control: no-store`. The files of a comparison generation follow the [comparison serving contract](./mokly-comparison-serving.md#generation-and-serving).
Static hosts may cache the immutable index and details under the [static revalidation rules](./mokly-export-delivery.md#headers-caching-and-revalidation).
The shell keeps the index and the details for the page's lifetime.

## Host Transport

A React host can give the viewer one optional `transport`, which the
[viewer API](./mokly-viewer-api.md) types. A viewer without `live` uses
`ViewerTransport` and `ViewerRead`. With a transport, the viewer passes
each of these reads to it, with the read's URL, its abort signal, and its
kind:

- the documents of a comparison, kind `comparison`;
- a previous version: the preview metadata of a removed page or document and
  the historical documents, kind `previous-version`.

With a [live source](./mokly-viewer-live.md), `ViewerLiveTransport` takes
`ViewerLiveRead` and carries both the reads above and the viewer's other
reads of the source origin:

- the catalogue index and its refreshes, kind `index`;
- the current and removed entry details, kind `detail`;
- the deployment file when the index does not advertise live delivery,
  kind `deployment`;
- the live descriptor and stream, kinds `live` and `events`;
- the render request and preview expiry check, kinds `render` and `preview`;
- comparison selection and generation renewal, kind `comparison`;
- previous-version renewal, kind `previous-version`;
- the stylesheets and fonts of each pane or removed preview,
  kinds `stylesheet` and `font`.

For `render`, the transport sends the read's POST method, headers and body
unchanged. Other transport reads use GET without a body. Return the
`Response` and keep the `events` body streaming. The host chooses how to
send and renew its access, including any credentials. Without `live`, the
index, details and deployment file keep the fetch rules above.
A new `transport` is not a source
change, so it remounts nothing: the viewer passes each later read to the
transport of its latest props, and keeps what it has read. Without a
transport, an embedded viewer keeps `credentials: "omit"` on every read, and
the standalone shell, which takes no transport, keeps
`credentials: "same-origin"`.

The viewer checks a response from the transport as it checks the response of
its own fetch: the final URL, the status, the content type, and the size
limit of the read's contract. Live index, detail, deployment file, and
descriptor reads require a final URL on the source origin and accept
redirects within that origin. An absent or invalid final URL fails the read.
Events and render responses require the requested URL. A response that fails
a check fails the read.
Decision: the checks stay in the viewer, so that a transport cannot weaken
them.

Decision: one optional transport for every read in both lists, because the
host can renew access to its private comparisons, previous versions,
and live reads for the whole session. The package holds no credential.
The transport also supports a token. A credentials setting was rejected,
because the viewer cannot renew a host's access, such as a cookie that lives
300 seconds.

## Fail-Closed Rules

| Condition                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Shell behaviour                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| an index, detail, or live descriptor with another `schemaVersion` of the [format inventory](./mokly-format-versions.md)                                                                                                                                                                                                                                                                                                                                                 | the version error state of the [viewer namespace](./mokly-viewer-namespace.md) contract                                                                   |
| an index refresh with another `deploymentId`, or a current family file whose `detailId` differs from its parent's index record at the same revision                                                                                                                                                                                                                                                                                                                     | a full page load in the standalone shell; the same live reload as a stream message; one `onError` in other embedded hosts, whose stage keeps its frames   |
| an event message with another `deploymentId`                                                                                                                                                                                                                                                                                                                                                                                                                            | a full page load in the standalone shell; a new mount of the catalogue in an embedded viewer with a [live source](./mokly-viewer-live.md#following-serve) |
| a static deployment file with another `deploymentId`                                                                                                                                                                                                                                                                                                                                                                                                                    | a full page load in the standalone shell; one `onError` in an embedded host                                                                               |
| a missing or unreadable static deployment file                                                                                                                                                                                                                                                                                                                                                                                                                          | no change                                                                                                                                                 |
| a detail or a publication refresh that fails after another `deploymentId` answered                                                                                                                                                                                                                                                                                                                                                                                      | the replaced status: the stage keeps the frames that it shows, and the failure is not reported                                                            |
| a live descriptor that fails while the index carries `live`                                                                                                                                                                                                                                                                                                                                                                                                             | browsing works; live prop editing shows `Editing could not start.` with `Try again`, which fetches the descriptor again                                   |
| a current family file whose revision differs from the index after one refetch, or whose identity, `path`, or `kind` differs from the index, a historical file whose identity, `path`, `kind`, snapshot id, or `detailId` differs from the index, a detail file with a [record position that names no record](./mokly-component-usage-records.md#encoded-records) or a cycle of positions, or a JSON route that redirects outside the origin, has another type, or fails | the entry's unavailable state with retry after every route detail arrived, failed, or was replaced                                                        |
