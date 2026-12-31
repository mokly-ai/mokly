# Static Delivery

Status: In a build with a comparable or removed entry, writing fewer before files that no reader opens waits for the unread snapshots item (`plans/follow-ups/unread-comparison-snapshots.md`). The deployment fence does not catch a replacement that lands after its check yet. Comparison panes can then show files of the newer deployment, as the pane deployment item (`plans/follow-ups/static-pane-deployment-mix.md`) records. The frames of the Current stage can too, as the stage frame deployment item (`plans/follow-ups/static-stage-frame-deployment-mix.md`) records. The viewer's live opening waits for Milestone 8 of the live screens plan (`plans/live-screens.md#milestone-8-viewer-and-frames`).

## Hosting Contract

Deploy the output directory's contents as the HTTP(S) origin's document root.
The host must serve ordinary files with their correct MIME types, `index.html`
directory indexes, query-insensitive file lookup, and normal missing-file
responses. Serve `mokly-viewer/` and `static/` under the
[portable-name rules](./mokly-viewer-namespace.md#deployed-names). No
SPA fallback, URL rewriting, or server-side rendering is required;
no process renders shell HTML, so the host runs nothing. Every local request
of the output resolves inside the output. No request reaches the consumer
project, `.git`, `node_modules`, or a Mokly process.

The output includes a `404.html` stub. Hosts may configure it as their error
document; producing the HTTP 404 status for arbitrary unknown URLs is host
configuration, not something static HTML can guarantee. The consumer publishes
atomically or as an immutable host deployment to avoid serving a mix of
builds; the shell's deployment fence turns a mixed read into a full page load.
`build` adds no host configuration file such as `_headers` or `_redirects`; a
deployment step may add one beside the output, and correctness never depends
on a generic static server interpreting it. Generic deployments document the
header requirements below.

The default iframe sandbox stays `allow-same-origin`. Cross-origin hosts must
explicitly use the [postMessage adapter](./mokly-frame-probe-wire.md#cross-origin-mount-and-handshake), a distinct
real `frameOrigin`, and `sandbox="allow-same-origin allow-scripts"`. Opaque
`null` origins are rejected. Query-insensitive hosting preserves the adapter's
`mokly-host` parameter. This exception enables document scripts on the isolated
origin; it adds no script permission locally, nor popups, downloads, or
top-navigation permission. The frame of a
[live view](./mokly-live-screens.md#where-a-live-screen-runs) in the Browse
tab also gets `allow-forms`, and its document carries `form-action 'none'`, so
no form request leaves it. Every other frame gets no forms permission. A
standalone shell that shares its origin with its documents mounts them with
the default sandbox, so its frames stay static. The adapter policy applies to
current documents; removed previews and comparison panes use viewer-owned,
script-disabled `srcdoc` frames under their linked contracts.

## Routes

Paths are relative to the output directory and match the Serve routes of the
[shell delivery contract](./mokly-shell-delivery.md#routes), so a static host
needs no rewrite rules. Every rendered file name derives from its entry's path
under the [artifact path contract](./mokly-artifact-paths.md) and keeps the
authored case of each segment when written into URLs.

| Path                                                                        | Content                                                                                        |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `index.html`                                                                | the shell stub                                                                                 |
| `view/<path>/index.html`                                                    | the same stub, one per current and removed entry                                               |
| `404.html`                                                                  | the same stub                                                                                  |
| `mokly-viewer/index.json`                                                   | the catalogue index                                                                            |
| `mokly-viewer/deployment.json`                                              | the deployment file v1                                                                         |
| `mokly-viewer/entries/<family path>.json`                                   | one family file per current family                                                             |
| `mokly-viewer/diffs/generations/<generation>/**`                            | the comparison generation                                                                      |
| `static/mokly-generated/<route>`                                            | rendered views and documents                                                                   |
| `static/mokly-generated/mokly.live/**`                                      | the [browser output and link tables](./mokly-live-screens-build.md#the-output) of live screens |
| `static/<closure path>`                                                     | referenced authored resources                                                                  |
| `mokly-viewer/client/**`, `mokly-viewer/shell.css`, `mokly-viewer/fonts/**` | the shell bundle, the frame probe, styles, and fonts                                           |
| `.mokly-export-artifact`                                                    | the [ownership marker](./mokly-export-ownership.md)                                            |

The [format inventory](./mokly-format-versions.md) gives the version of each
JSON file.

Shell documents are `index.html` files, so `/view/<path>/` needs no rewrite.
A host serving `view/<path>/index.html` for `/view/<path>`, `/view/<path>/`,
or `/view/<path>/index.html` needs no adapter: `parseViewHref` accepts all
three forms and `providerNormalizedHtmlPath` names the form a host serves.
`static/` views and documents keep their `.html` suffixes, and public `.htm`
documents keep their filenames. Rendered resource references address actual
written files. Hosts that normalize HTML URLs stay compatible when their
redirects preserve the query and resolve to the same page.

Folders are not routed pages; an index entry is its folder's page. Use cases,
whole-document pages, and Markdown documents are included. An empty catalogue
fails the build and preserves the earlier output. Missing views stay explicit
in added and removed comparison data; nothing is synthesized. The shell keeps
Added entries in Current without comparison modes. Removed screens show a
Removed badge without comparison modes and open the packaged base views under
[removed previews](./mokly-removed-previews.md). Removed component variants
stay eligible for comparison.

Every rendered, copied, and Mokly-written path enters one collision-checked
inventory, including file and directory prefix collisions, compared after case
folding. Duplicate, colliding, and reserved paths are rejected before
installation, and any earlier output is preserved. Byte-identical resources
may be deduplicated. A current and a removed entry never share a path within a
kind under the Changes contract.

## Headers, Caching, And Revalidation

Every JSON file is served as `application/json; charset=utf-8`, and every
`mokly-viewer/` and `static/` response carries `X-Content-Type-Options: nosniff`.

A new deployment replaces the stubs, the index, the deployment file, the details, the documents,
the resources, the bundle, the styles, and the fonts at the same paths.
Serve those paths with revalidation, `Cache-Control: no-cache` or an
equivalent validator policy, so the next navigation sees the new deployment.
The deployment file, index, and details of one deployment never change, so a
validator answers `304` until the next deployment. The shell keeps the index
and details for the page's lifetime and requests the deployment file at each
check, with the credentials of the
[shell fetch rules](./mokly-shell-fences.md#fetch-and-fences). A comparison generation
is immutable at its content-addressed path: a host may cache its files for the
deployment's lifetime or serve them with `Cache-Control: no-store`, and it
must not rewrite one generation's URL to another generation.
When a detail file keeps its `detailId`, its bytes stay unchanged across deployments.

A static host that serves the catalogue to another origin, for an embedded
viewer or another catalogue consumer, serves it from a dedicated catalogue
origin. On every response of that origin, GET, HEAD, and error responses
included, it sends correct MIME types,
`Access-Control-Allow-Origin: <exact app origin>`, `Vary: Origin`, and
`X-Content-Type-Options: nosniff`. The rule names no list of paths, so a later
public file needs no host change. No wildcard CORS, cookies, authorization
headers, or credentials are used; clients fetch with `credentials: "omit"`.
A [host transport](./mokly-shell-fences.md#host-transport) makes its reads
with the credentials that its host chooses, and that host serves the CORS
headers that its credentials need. CORS is unnecessary for same-origin reads.
Decision: one rule for the whole dedicated catalogue origin, because the static
output holds no file that the rule must protect. A list of public paths was
rejected, because a host that follows an older list blocks each read that a
later format adds. The [shell fences](./mokly-shell-fences.md#fetch-and-fences)
own the client side. The viewer fetches and validates each removed-preview and
comparison pane document, under the
[pane roots](./mokly-comparison-panes.md#pane-roots), rather than loading it as
a frame URL, and that document needs a `text/html` MIME type.

## Static Navigation

The stub is identical for every route; the shell reads the route from
`location`, fetches `mokly-viewer/index.json`, resolves the route against the
index, and fetches the route's details and requests the deployment file under
the [fetch rules](./mokly-shell-fences.md#fetch-and-fences). A current component
variant reads its parent's Used by and Affected lists from its family file. The
shell fetches no other shell page for evidence. Static mode with a missing, malformed, or
other-version index or detail fails closed instead of requesting a development
endpoint. A static build never falls back to a live endpoint for any request.

In-shell navigation commits the destination from the index at once and fetches
its family files. A deployment file with another `deploymentId`, or a family
file whose `detailId` differs from its index record, means another deployment
replaced the files, so
the shell performs a full page load of the requested URL rather than mixing
deployments. An open tab keeps its loaded deployment
for the page's lifetime; reload the page to adopt a newer one. In-shell
navigation, reload, Back/Forward, new tabs, and browser-normalized response
URLs keep the same entry identity, scroll, and disclosure behaviour. Unknown
paths are unavailable: the shell renders only entries present in its index
and never invents a catch-all route.

A removed entry resolves from the index's `removedEntries`; it needs no query
when its path is unique, and a present `snapshot` must match the published
record. Its historical file is fetched from the generation that `comparisonUrl` names
and accepted only under the removed-entry fence. Unknown, stale, and
mismatched identities stay unavailable.

Static frame-link enhancement uses the same canonical path and activation
rules as [Browse navigation](./mokly-navigation-presentation.md#browse-presentation).
Canonical `/view/<path>/` pages need no alias or redirect. The
[navigation contract](./mokly-navigation.md) applies unchanged: trusted
ownership-checked link markers only, immediate-frame parent enhancement,
portable fallback hrefs, sandbox restrictions, latest-wins cancellation, focus,
announcements, active-tree visibility, search and filter state, and the
fragment grammar. The static fragment handler applies a single validated
`fragment` query to all current light and dark sources; a use case applies it
only to its first step. Invalid or duplicate fragment values are not injected,
and a direct URL with a syntactically valid missing anchor keeps the static
fallback.

## Static Comparisons

Each build with Changes packages one complete comparison. Its generation
holds the documents and resources that the
[before side rule](./mokly-comparison-serving.md#before-side-of-a-build)
keeps, the removed entries' historical files, and the removed previews under
one generation root:

```text
mokly-viewer/diffs/generations/<generation>/
```

Under the [generation rule](./mokly-comparison-serving.md#generation-and-serving),
the after side reads the current documents under `static/mokly-generated/`.
The generation keeps the before snapshot bytes and their relative paths
unchanged. It holds no review file.

The index's `comparisonUrl` names this immutable root directly. A selected
diff loads only the documents that it shows, under the
[pane rules](./mokly-comparison-panes.md#pane-roots). A before snapshot
resolves against the generation root. The after pane and a before pane
marked with `sameDocument: true` read the current document from the source
origin root. The comparison's view states and evidence come from the selected
entry's detail. An opened removed entry loads its historical file and its
historical documents from the generation root. A static build needs no
selection endpoint and requests no generation root. Serve keeps its selection
endpoint.

Current is the default after navigation and reload. Browsing, Changes
filtering, and scheme or viewport switches request no snapshot file. A build
with Changes carries the same per-view states as Serve, so its shell marks
the Frames toggles that hide changed views. Added entries keep their current
preview without comparison modes. Removed screens and pages have no comparison modes;
selecting one requests the packaged historical version under removed previews.
Every compare mode other than Current keeps the UI and the missing-current
state for removed component variants. Refresh and retry reload
the same generation; only another build and deployment produce new comparison
content. Hosts may keep prior generations for old tabs; if they remove them,
the comparison failure state applies until the page reloads.
Cancellation and failure keep the catalogue usable and cannot replace a
different screen.

The output excludes the watcher, the event stream, the live descriptor, the
control routes, and every server module; on a static host
`/mokly-viewer/events` and `/mokly-viewer/live.json` are ordinary missing
files. All product data, counts, and comparison results come from the real
catalogue and Git inputs. No publishing, sandbox, or environment label is added
to product screens. The light and dark, mobile and desktop shell design
applies unchanged.

A current-only build has no generation and `comparisonUrl: null`. A base whose
sources fail the current validation leaves `comparisonUrl: null` and
`changesStatus: "unavailable"` while the build completes, under the
[publication contract](./mokly-publication.md).

## Browser Runtime And Deployment Identity

The browser module inventory and the deployment identity algorithm follow the
separate [static build browser contract](./mokly-export-browser.md).
