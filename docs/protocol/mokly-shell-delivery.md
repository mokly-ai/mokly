# Shell Delivery And Read Model Routes

Status: The Browse shell waits for Milestone 8 of the live screens plan (`plans/live-screens.md#milestone-8-viewer-and-frames`) to start frames from the live port.

## Purpose And Boundary

The browser renders Browse from a stub, an index, and detail files. The index
holds navigation and the metadata that the first paint reads. The
[entry details](./mokly-entry-details.md) hold what only the routed entry
reads: props, controls, display text, document keys, usage, comparison
evidence and workspaces. Serve and `build` deliver them. Navigation fetches
the route's details. No process renders shell HTML.

## Routes

Serve answers these routes over HTTP. `build` writes them as files under the
output directory with the same relative paths, so a static host needs no
rewrite rules.

| Route                                                                                        | Serve     | `build`                                 | Content                                                                           |
| -------------------------------------------------------------------------------------------- | --------- | --------------------------------------- | --------------------------------------------------------------------------------- |
| `/`, `/index.html`, `/view/<route>`                                                          | 200       | `index.html`, `view/<route>/index.html` | the shell stub, identical for every route                                         |
| `/404.html`, `/view/`                                                                        | 200 / 404 | `404.html`                              | the same stub; `/view/` has no entry and returns 404                              |
| `/mokly-viewer/index.json`                                                                   | live      | file                                    | the catalogue index v11                                                           |
| `/mokly-viewer/deployment.json`                                                              | absent    | file                                    | the deployment file v1                                                            |
| `/mokly-viewer/entries/<family path>.json`                                                   | live      | one file per current family             | the family file, entry detail v6                                                  |
| `/mokly-viewer/diffs/generations/<generation>/`                                              | live      | absent                                  | the generation root: 204 while Serve retains it                                   |
| `/mokly-viewer/diffs/generations/<generation>/entries/<entry path>.json`                     | live      | one file per removed entry              | the historical file, entry detail v6                                              |
| `/mokly-viewer/live.json`                                                                    | live      | absent                                  | the live descriptor v3: the render capability                                     |
| `/mokly-viewer/build.json`                                                                   | live      | absent                                  | the build state v1 under the [build state contract](./mokly-serve-build-state.md) |
| `/mokly-viewer/events`                                                                       | live      | absent                                  | the event stream: one message per publication                                     |
| `/static/**`, `/mokly-viewer/client/**`, `/mokly-viewer/shell.css`, `/mokly-viewer/fonts/**` | live      | files                                   | documents, the shell bundle, styles, and fonts                                    |

`<route>` is the entry route of the [path contract](./mokly-paths.md).
`<entry path>` is the entry's path, and `<family path>`
the path of a family's parent, under the
[entry details](./mokly-entry-details.md#files); a path segment never
contains `..`, and the file for `a/b` and the directory for `a/b/c` coexist.
`<document key>` is the `documentKey` of a view in its family file.
The routes under `diffs/` belong to the
[comparison serving contract](./mokly-comparison-serving.md), those under
`components/` to the [component controls contract](./mokly-component-controls.md),
and rendering on first request to the [on-demand contract](./mokly-on-demand.md).
Every JSON route answers GET and HEAD with `application/json; charset=utf-8`,
`X-Content-Type-Options: nosniff`, and `Vary: Accept-Encoding`. When the
request's `Accept-Encoding` accepts gzip, Serve sends the body of a successful
answer with `Content-Encoding: gzip`. An error answer keeps the identity
encoding. Decision: the index carries only what navigation, search, Mokly
Cloud and the first paint read. The prop schema, the props, the controls, the
display text and the document keys travel in the detail files, because only
the routed entry reads them. Compression alone was rejected, because every
page load and every Serve refresh still parses the whole index. A publication
delta was rejected, because compression keeps every canonical byte and every
read of the viewer. Without a [host origin](./mokly-serve-host.md), Serve sends no
`Access-Control-Allow-Origin` header on any route; a host that serves the
static output to another origin applies the
[cross-origin rule](./mokly-export-delivery.md#headers-caching-and-revalidation)
to its whole catalogue origin. The static output holds only the public paths of the [viewer namespace](./mokly-viewer-namespace.md#public-paths), which never include the live descriptor or the event stream.

## The Stub

The stub continues in [Shell Stub](./mokly-shell-stub.md).

## Catalogue Index

The index is the read model of the
[catalogue contract](./mokly-catalogue.md), which owns its fields and the tree
rules: `schemaVersion`, `identity`, `deploymentId`, one integer `revision`,
the `base` ref when Changes is configured, `baseCommit` while Changes is
ready, `changesStatus`, `comparisonUrl`, `tree`, every current entry record,
and `removedEntries`. The record of a current parent, of an entry without
variants and of a removed entry carries the `detailId` of its detail file. A
current variant record carries none, because its parent's family file serves
it. Each view of a screen or component carries `viewport`, `colorScheme` and
`comparison`. A current view can also carry the
[live marker](./mokly-live-screens.md#which-views-run-live). Its `documentKey` travels in the
[entry details](./mokly-entry-details.md#entries-and-views).

No record carries `usage` or `resourceEvidence`. In Serve the index carries
`live: { generation }`, the render generation: the hash of the config, every
`documentKey`, every stylesheet bundle and its assets, and any consumer bundle
generation. It is wider than a live prop render needs, on purpose: a narrower
hash could miss an input and keep a stale descriptor. A static build has no
top-level `live` field. The index is canonical JSON.

## Document Keys

`documentKey` is the document node's key in the
[render graph](../architecture/rust-core.md#render-graph), the hash of the
document's inputs: it exists before the render and changes exactly when an
input changes. A detail file carries the key of each view, page and document
of its entries.

The folder of the checkout is not an input of `documentKey`. Two checkouts of
one commit with equal installed dependencies give equal document keys. Builds
of both checkouts with the same options and base commit give the same
`deploymentId`.

An input path in the checkout, such as a dependency directory or the resolved
path of a runtime package, enters the key relative to the checkout. A path in
the [base cache](./mokly-base-cache.md#cache-location-and-ownership) enters it
relative to the repository's cache namespace. Absolute paths were rejected for
both, because a moved checkout would then change the JavaScript document keys
and the `deploymentId`, although no render changes. A path outside the checkout
and the base cache enters the key as an absolute path.

The root `package.json` of the repository is an input of each document that
JavaScript renders, because each manifest on a closure module's directory chain
is a [render input](./mokly-watch.md#invalidation-through-the-render-graph). One
devDependency edit in it therefore changes these keys. Keys without the root
manifest were rejected, because a change of its `sideEffects` field could then
leave a stale render.

## Entry Details

The [entry details contract](./mokly-entry-details.md) defines the family file
of each current family and the historical file of each removed entry: their
heads, their record tables, their entries, and the usage lists in the head.

## Live Descriptor

The [generated `LiveDescriptorV3` type](../../packages/model/src/generated/catalogue/LiveDescriptorV3.ts)
defines the descriptor. Its `generation` equals the index's `live.generation`.

Serve supplies the component controls contract's render generation and capability
at `/mokly-viewer/live.json`. The shell fetches it when the index carries
`live`, at start and when `live.generation` changes. Serve supports edited
props for HTML entries too. With no descriptor, Props shows
`Preparing to edit props…` and read-only fields. Refetch keeps the installed
capability until its replacement installs. On failure, browsing works; Props
shows `Editing could not start.` and `Try again` to fetch again. The shell also
retries on the next publication message. Static builds have no descriptor.

While the [live port](./mokly-serve-live-port.md) of Serve is open, the
descriptor carries its number in the optional field `livePort`, an additive
field that keeps the descriptor's version. Serve's shell mounts the frames of
[live screens](./mokly-live-screens.md) from that port, and without the field
it starts no live screen.

## Fetch And Fences

The [shell fetch and fence rules](./mokly-shell-fences.md) give how the shell
fetches the index, the details, and the deployment file, when it accepts a
detail, and how it answers each failed or mismatched response.

## Updates In Serve

Serve publishes one revision for a completion that changes the index or a
detail file. This includes rebuilds, Changes status updates, bundle changes,
and on-demand renders. Serve may combine completions into one publication.
An index or detail GET starts no render or Git command. A failed candidate
leaves the last published state in place.
Each publication installs the index and any changed detail files in one step.
It raises `revision` by one. The index of each publication lists the
`detailId` of each of its files. A family whose content does not change keeps
its `detailId` and the bytes of its file, apart from the served `revision`.
A change to live markers alone replaces only the index. The event stream
writes one message per publication whose
`id` is the new revision and whose `data` is the server's `deploymentId`, and
one message with the current values on every new connection.

On a message whose `data` differs from the installed `deploymentId`, another
server process answers, and the standalone shell performs a full page load of
the current URL. On a message whose id is above the installed revision, the
shell cancels a refresh still in flight, fetches the index and the current
route's detail files under the
[route fetch rules](./mokly-shell-fences.md#fetch-and-fences),
requires one `revision` on all of them at or above the message id,
and adopts them in one store commit: the navigation, the Changes marks,
Used by, and the inspector update in place, and only the mounted frames
whose `documentKey` in the refreshed details changed reload, whether a frame
shows a screen or component view, a page, a document, or a use-case step.
Every stage frame shows the routed entry, its variant set or a use-case step,
and the route already fetches their files.
A [standby](./mokly-shell-standby.md) is not a stage frame: it loads again only
when the `detailId` of its screen's family changed.
When `live.generation` changed, the shell refetches the live descriptor and
replaces the render capability; a current entry the index no longer lists
shows the missing state under the kept URL until an index lists it again; no
other update reloads the page. When a fetch fails or the files disagree after
one more index fetch, the shell keeps its state, shows the entry as
unavailable with retry, and waits for the next message. That state waits until
each detail file of the route has arrived, failed, or been replaced. An embedded viewer with a [live source](./mokly-viewer-live.md#following-serve) adopts each revision in the same way.

## Identity

`build` computes `deploymentId` as the hash of every identity-participating output file under the
[static export browser contract](./mokly-export-browser.md). It sets only the
index's `deploymentId` to 64 zeros for this hash; detail ids are
content ids and the deployment file is excluded. Generation files carry no
deployment id, so one comparison gives the same bytes in every build. Serve
keeps one id per process. `build` writes the canonical
`mokly-viewer/deployment.json` object with `schemaVersion: 1` and that id.
A new id means another build or process.
`revision` orders the states of one Serve process from `1`; a build writes `0`.

## Embedded Viewer

`MoklyViewer` takes `index` as an object or URL and `detail` as a function from
the path of a current family's parent, or a removed entry's path and its snapshot
id, to that detail file as an object, URL, or promise of either. Hosts use their own
React. `@mokly/viewer/browser` mounts the standalone shell in the stub's mount element.
The [embeddable viewer contract](./mokly-viewer.md) owns the props.
