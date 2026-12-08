# Comparison Generation And Serving

Status: Limiting static before snapshots to comparable and removed entries and their embedded documents, and retaining only their resources, waits for [Milestone 9](../../plans/smaller-catalogue-json.md#milestone-9-snapshots-only-where-a-reader-opens-them). A build without Changes, and a build whose base preparation makes Changes unavailable, still capture the head before they write, and the output reads that capture. The [head-only builds item](../../plans/follow-ups/head-only-builds-view-pass.md) moves them into the view pass with no base side.

## Generation And Serving

A comparison generation is an immutable set of files under
`mokly-viewer/diffs/generations/<generation>/`. A generation of `build` holds
the [historical file](./mokly-entry-details.md#files) of each removed entry
at `entries/<entry path>.json`, the removed
previews of the [removed previews contract](./mokly-removed-previews.md), and
its [before side](#before-side-of-a-build) at the paths of the
[artifact path contract](./mokly-artifact-paths.md). It holds no after
snapshot. The after pane of its comparison reads the current document. A
selected generation of Serve holds the before and after snapshots with their
transitive resources.
Decision: `build` writes no after snapshot and no repeated before snapshot,
because each one repeats a current document of the same build. Serve keeps
both sides, because it holds them only in memory, and its current documents
can change while a comparison is open. Keeping these snapshots, compressing
the upload as one stream, and assembling pages in the cloud's edge worker were
rejected, because the build output still repeats each page.
No generation holds a review file. The index and the entry details carry the
comparison's public facts under the
[comparison contract](./mokly-comparison.md#review-result-v8-and-snapshot-v4).
Generation files carry no deployment id and no revision. A removed entry's
historical file carries its `detailId` and `snapshotId`, so one comparison gives
the same bytes in every build and in every Serve process. The
[deployment identity rule](./mokly-export-browser.md#deployment-identity) names
a generation of `build`, and [Serve](#serve) names a selected generation
`selected-<uuid>`. Every generation route answers GET and HEAD with
`X-Content-Type-Options: nosniff`; snapshot documents are `text/html`. In Serve
the generation root, the URL that ends with `<generation>/`, answers GET and
HEAD with 204 and no body while the generation is retained. Serve sends
generation files with `Cache-Control: private, max-age=31536000, immutable`.
The root's 204 answer stays `no-store`. A static build writes no file for the
root, and its shell never requests it.

The [catalogue index](./mokly-shell-delivery.md#catalogue-index) names the
generation. `comparisonUrl` is the artifact-root-relative path of its root,
or `null` while Changes is not ready, is unavailable, or is disabled. A
selected-only generation of the [on-demand contract](./mokly-on-demand.md)
leaves it `null`. A superseded completion cannot set it. Serve keeps the
advertised classification's JSON files while the current index names it.
These files hold removed entries' historical files and previews. Snapshot files
expire after 60 idle seconds. Reading a generation renews its idle retention.
After replacement, cached JSON and snapshots follow the same idle rule.
Cached files keep no old base capture. A missing snapshot can be restored
only while the current index's publication, an in-flight request, or a capture
owns the classification. Otherwise the snapshot route returns 404 and starts
no work, even while the generation's cached JSON remains available.
Delivery files count against the 128 MiB comparison store. Each classification
can also retain a separate base capture of up to 256 MiB, beside the 256 MiB
render cache. Serve keeps at most one base capture between classifications,
under the [base lifetime rule](./mokly-base-preparation.md#serve-base-lifetime).
An old capture held by in-flight work can overlap a new
classification's capture. These bounds are separate, not a process memory limit.
A route whose generation is gone returns 404
and never redirects or starts work. The shell derives every pane and preview
URL from the entry's path and from the generation root, or from the source
origin root for a [pinned pane](./mokly-comparison-panes.md#presentation) that
presents a current document. No descriptor or second pointer exists.

### Before Side Of A Build

A generation of `build` holds no before snapshot of a document in two cases. In
both cases, its before bytes equal its current document without the
[frame probe](./mokly-frame-probe.md#publication-boundary) script, template, and
link attributes. One case is the document of a view with `sameDocument: true`
under the [entry detail rule](./mokly-entry-details.md#same-document). The other
is a current page or Markdown document whose entry has the same path on both
sides. A before snapshot stays when the preview of a removed entry reads it. It
also stays when a before document or a copied public file loads it in a nested
frame at any depth, as a browser reads that file. An HTML `iframe` loads its
`srcdoc` document, or else its `src`. A `frame` or an `embed` loads its `src`,
and an `object` its `data`. The build resolves each embed address and each
`<base href>` as a browser and a static host do, `index.html` directory indexes
included. An address with a URL scheme, such as `about:blank`, is not local.
When the build cannot resolve a local address or `<base href>`, or a local
address under `mokly-generated/` names no before document or resource, the
generation keeps every before snapshot. Decision: an embedded document keeps its
before snapshot, because a nested frame of a before pane loads it as a frame URL
on the before side, where the current document would show the current resources.
An address that the build cannot read costs extra copies, never a broken pane.

A moved or case-renamed entry keeps every before snapshot, because both cases
need the same path on both sides. Decision: the rule does not pair the two
paths of a move, because moves are rare, so their snapshots cost little.

The generation holds every stylesheet, asset, and public file that a before
document reaches, also without a snapshot of that document, and the viewer's
two faces under `snapshots/mokly-viewer/fonts/`. Decision: the build skips no
equal before resource, because no viewer or host can redirect the `url()` and
`@import` requests that a before stylesheet resolves on the before side.

## Serve

Serve classifies Changes in the background after HTTP is ready and publishes
each status move as one state under
[updates in Serve](./mokly-shell-delivery.md#updates-in-serve). The classification's
generation holds the removed entries' historical files and previews and no
snapshot.
No shell request waits for a comparison, and no comparison data or snapshot
is requested until a reviewer selects a diff mode or opens a removed entry.

The development shell requests a comparison on demand at
`/mokly-viewer/diffs/selection?path=<entry path>` under the
[selected comparison contract](./mokly-selected-comparisons.md), and a
removed entry's preview under the
[removed previews contract](./mokly-removed-previews.md). Removed component
parents and variants use the index's advertised generation in every host.
In Serve, they renew its root before loading another view or mode. A static
shell checks `mokly-viewer/deployment.json` before it opens a comparison,
changes its view or mode, or opens a removed entry. Serve has no deployment
file and performs no such request.
The selection endpoint redirects to the root of an immutable generation named
`selected-<uuid>`. Its snapshots hold the base and head bytes of the
classification that it projects. Snapshot URLs resolve relative to that root.
A selected generation captures the selected entry's documents from the
completed background classification without reclassification; the entry's
detail carries its view states and evidence. Before the shell changes an open
comparison's view or diff mode, it renews the generation with a HEAD request
to its root. A missing or replaced generation is reacquired for the same
selection before new panes load, and a retained generation keeps its
presented documents. Retention,
capacity, coalescing, cancellation, and the request bounds belong to the
selected comparison contract. A content change or a Changes status move
invalidates pending captures and discards the cached selection. Superseded
snapshots stay available briefly for in-flight requests. Shutdown stops
admission and drains active generation work before the server exits.

A comparison that fails shows the one comparison failure of the
[pane lifecycle](./mokly-comparison-panes.md#lifecycle), whatever the cause.
Decision: the shell owns the failure text and never shows Serve's message,
so that a failure reads the same in every host. A protocol list of Serve's
failure codes was rejected, because the shell reads none of them.

Replacing an unfinished classification cancels the base that it prepares: its
base capture, its
[early renders](./mokly-base-preparation.md#shared-render-runtime), its base
workers, its source reads, and its sidecar calls. A replaced classification
that reads the kept base stops before its next call to that base. A call that
already runs finishes, and the kept base stays usable, under the
[kept base cancellation rule](./mokly-base-preparation.md#cancellation).
Command shutdown cancels both current and base work, the kept base included.

## Base And Head Capture

The [base and head capture contract](./mokly-comparison-capture.md) defines the
bound, the kept views, the render window, and the later reads of the base
capture of Serve. The [build view pass](./mokly-build-pass.md) defines how
`build` and `publish` render and write each view, and how a build with Changes
compares each view.

## View Comparison Reuse

The view comparisons that Serve keeps between classifications follow the
[view comparison reuse contract](./mokly-comparison-reuse.md).

## Build And Publish

`build` writes one complete comparison into the output directory unless
`--no-changes` is given: it resolves the merge base once, renders both sides
through the render graph, classifies every entry and view, and writes the
generation of the before side beside the index, whose `comparisonUrl` names it
and whose `changesStatus` is `ready`. A static host serves the generation as
plain files. The [static delivery contract](./mokly-export-delivery.md) owns
the hosting rules, and a generation URL is never rewritten to another
generation. The viewer fetches and validates each pane and preview document
and presents it in a script-disabled frame, never as a frame URL.

A base whose sources fail the current validation makes Changes unavailable:
the build completes with
`comparisonUrl: null`, `changesStatus: "unavailable"`, no generation, and the
diagnostics in the terminal. A repository that cannot resolve the base ref or
the merge base fails `build` and `publish` with `git-failed` under the
[terminal errors contract](./mokly-terminal-errors.md). A comparison that
fails for another reason fails
the build before installation, so the output directory is
unchanged. A build with `--no-changes` writes no generation and no removed entry, and
its `changesStatus` is `disabled`.

`publish` builds into its own directory outside the repository and uploads the
generation with the rest of the output through the
[upload exchange](./mokly-upload-exchange.md). Under the same rule, its
generation holds no after side. A published catalogue serves
one generation until the next publication replaces it. Refresh and retry in a
built or published catalogue fetch the same generation. Only a new build and
deployment changes the comparison; a tab that meets a different
`deploymentId` performs a full page load under the
[identity rule](./mokly-shell-delivery.md#identity).
