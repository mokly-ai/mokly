# Shell Fetch And Fences

This page supplements the [shell delivery contract](./mokly-shell-delivery.md)
with the rules that fetch the read model and fence each detail file.

## Fetch And Fences

At start the shell fetches the index, then the family file of the routed
entry, which holds a parent with all of its variants. A use case also
needs the family file of each step screen whose views its frames show. These
files are the route details. The navigation renders when the index arrives.
Inspect's head shows what the index gives at once. The stage, Props, Usage and
the text of the head that the details carry wait for all route details, under
the [inspector design](./mokly-component-inspector-design.md#inspect).
The shell does not request the deployment file on the first load. On navigation
inside the shell it commits the route from the index at once and fetches the
destination's details. A static catalogue requests
`mokly-viewer/deployment.json` with each detail request from that in-shell
navigation, and before it opens a comparison or a removed entry. It also
requests the file on the first in-shell navigation to a screen whose family
file arrived with another entry, and its stage waits for the check. An embedded
viewer makes this request only when it fetched the index from a URL. Each check
uses the catalogue origin root. An unreadable or missing deployment file
changes nothing.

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
Serve. The standalone shell performs a full page load, and an embedded host
receives one `onError` and keeps its state. From then on the shell loads no
index or detail, closes the event stream, and reports no later failure. An
identity, `path`, or `kind` mismatch leaves the entry unavailable with retry. A route
shows that state only after each of its details has arrived, failed, or been
replaced. Until then its stage keeps loading, and an embedded host still
receives the `onError` of each failure at once. Separate delivery for Usage was
rejected because it adds delivery state without reducing the first load's data.
A route that still waits for a detail has the replaced delivery status: in both
hosts its stage keeps the loading state, never the unavailable state, until the
new data arrives with the full page load or the `index` that the host supplies.
A route whose details all arrived keeps them. A historical file is accepted
only when its `identity` equals the index, its `path` selects the index's
removed record, and its `kind`, `snapshotId` and `detailId` equal that
record; it has no `revision`. Held files stay installed when a new index lists the same
`detailId`; a current family file also keeps its `revision`.

Every fetch uses ordinary GET without custom headers. The standalone shell
sends `credentials: "same-origin"` with every read, and an embedded viewer
sends `credentials: "omit"`. Decision: the standalone shell reads only the
stub's origin, which can need its cookie, for example behind a private preview
proxy; `omit` was rejected because such a proxy then rejects every read after
the page loads.
URL sources use HTTP(S) without userinfo or fragments. Fetches stay same-origin
and reject cross-origin redirects. In Serve the index, the details, and the live descriptor use `Cache-Control: no-store`. The files of a comparison generation follow the [comparison serving contract](./mokly-comparison-serving.md#generation-and-serving).
Static hosts may cache the immutable index and details under the [static revalidation rules](./mokly-export-delivery.md#headers-caching-and-revalidation).
The shell keeps the index and the details for the page's lifetime.

## Fail-Closed Rules

| Condition                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Shell behaviour                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| an index, detail, or live descriptor with another `schemaVersion` of the [format inventory](./mokly-format-versions.md)                                                                                                                                                                                                                                                                                                                                                 | the version error state of the [viewer namespace](./mokly-viewer-namespace.md) contract                                 |
| an index or an event message with another `deploymentId`, or a current family file whose `detailId` differs from its parent's index record at the same revision                                                                                                                                                                                                                                                                                                         | a full page load in the standalone shell; one `onError` and a loading stage in an embedded host                         |
| a static deployment file with another `deploymentId`                                                                                                                                                                                                                                                                                                                                                                                                                    | a full page load in the standalone shell; one `onError` in an embedded host                                             |
| a missing or unreadable static deployment file                                                                                                                                                                                                                                                                                                                                                                                                                          | no change                                                                                                               |
| a detail or a publication refresh that fails after another `deploymentId` answered                                                                                                                                                                                                                                                                                                                                                                                      | the replaced status: the stage keeps its loading state, and the failure is not reported                                 |
| a live descriptor that fails while the index carries `live`                                                                                                                                                                                                                                                                                                                                                                                                             | browsing works; live prop editing shows `Editing could not start.` with `Try again`, which fetches the descriptor again |
| a current family file whose revision differs from the index after one refetch, or whose identity, `path`, or `kind` differs from the index, a historical file whose identity, `path`, `kind`, snapshot id, or `detailId` differs from the index, a detail file with a [record position that names no record](./mokly-component-usage-records.md#encoded-records) or a cycle of positions, or a JSON route that redirects outside the origin, has another type, or fails | the entry's unavailable state with retry after every route detail arrived, failed, or was replaced                      |
