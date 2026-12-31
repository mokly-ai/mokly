# mokly-server

`mokly-server` delivers a local Mokly catalogue over HTTP. Depend on it from
the CLI to serve the browser shell, the public read model, graph documents,
and temporary prop previews. `mokly-graph` owns rendering and resource closure.
`mokly-model` owns public shapes, canonical JSON, and path names.
`mokly-compare` owns Changes classification and its shared projections.
`mokly-static` owns the frame probe and live nodes. Serve adds them to
documents on its live port or, with a host origin, on the main port.

## Responsibilities

- Bind the main port on IPv4 loopback and keep its address stable.
- Keep live frames on a separate loopback port unless Serve has a host
  origin. Compile browser files only when a frame requests a module.
- Serve one data-free stub on each declared shell route.
- Deliver an atomic index, one current detail file for each family, and the
  live descriptor.
- Report the newest rebuild and the render results of the current catalogue
  at the build state route.
- Compress JSON for clients that accept gzip.
- Revalidate stylesheets and assets with strong `ETag` values.
- Deliver generated documents through the on-demand graph adapter.
- Read only reached authored resources through confined file handles.
- Authenticate live prop edits and retain previews in bounded process memory.
- Let one optional host origin read, frame, and render the catalogue, with
  the frame probe in current documents and previews.
- Hold a write lease of the render store during render jobs, captures, and
  Changes reference probes, so its writer stays paused while Serve works.
- End client connections before ordered subsystem shutdown.

## What This Crate Does

`TokioServer` implements `dyn ServerRuntime`. It uses Axum, Tokio, and Hyper.
The transport owns each HTTP connection. Shutdown follows the
[runtime shutdown order](../../docs/protocol/mokly-runtime.md): event-stream
connections get a short grace period to flush their final chunk, then the
transport aborts the other connections, including incomplete requests, before
the watcher, render, Git, sidecar, and lock hooks run. An error in one hook
does not skip later hooks. The render-cancellation hook interrupts provider
requests before the HTTP worker pool drains them. The listener stays reserved
through sidecar shutdown and final release. The CLI reporter receives the
first accept resource failure and the recovery once per backoff period.

`Projector` implements `dyn SnapshotFactory`. It projects the initial revision
from graph plans without rendering a document. It computes the content id of
each family file before publishing the index that lists those ids. A family is
a parent entry and its variants, or an entry without variants, and its file is
`mokly-viewer/entries/{parent path}.json`. Every JSON response
has canonical bytes. `Publications` supplies one complete snapshot per read and
update, including its matching document backend. `FixedPublication` retains
revision 1. `SharedPublication` installs later revisions in one step and emits
each update in order. A superseded revision admits no queued live render.
Watch and Changes use these same boundaries. Shutdown fences and drains queued
publications.

Evidence revisions share the generation's assets, routes, backend, and shell.
Unchanged family payloads and index bytes also stay shared. Source
replacements retain published ready usage when its document key is equal. With
a host origin, the new backend shares the render record of the route, through
`GraphDocuments::with_replaced`, and the replacement publishes the ready usage
of that record. A probe verdict that either generation settles then reaches
both, also after the replacement. The record holds no render service, so it
keeps no replaced generation in memory. Public
membership reads that document's shared closure records with the replacement's
own policy. This includes a render that completes after the replacement is
prepared. `Snapshot::detail` supplies one typed entry with the matching
revision to typed consumers.

The [family files](./family-files.md) page holds the guidance for the reuse
rule of the family files that rebuild, usage completion, and Changes publish,
the typed revision of a shared family, and the encoding of a new family.

`UsagePass` and `ChangesPass` run the background work of Serve: current usage
first, then Changes classification against one pinned merge base. A Changes
continuation can also give the pass the base preparation that its command
started early, as a `PendingChanges`. The pass owns that work until its
Changes work ends, so a replaced pass cancels it and waits for it. The
[background work](./background.md) page holds the guidance for their window,
the lookup and the miss of each view, the `Stages` bounds and budget, the ready
state, and the write leases of the Changes reference probes.

The [HTTP delivery](./delivery.md) page holds the guidance for the routes, the
generated and authored assets, the cache headers, JSON compression, the
comparison generations, and the temporary previews.
Every route that sends a file, generated or authored, gives it the type of the
[content type rule](../../docs/protocol/mokly-content-types.md),
through `delivered_content_type` in `mokly-content-types`.

A control render returns its render id and usage.

A host origin lets one host page on another origin use the catalogue, under
the [serve host contract](../../docs/protocol/mokly-serve-host.md).
Serve keeps no host origin parser of its own. It takes the `HostOrigin` of
`mokly-model`, which holds the serialized origin of a valid host origin, as
the [`mokly-model` README](../mokly-model/README.md#what-this-crate-does)
says. `HostHeaders::new` builds the two header values once from that
serialized origin: `Access-Control-Allow-Origin` and
`frame-ancestors 'self' {origin}`. Its error, `HostHeadersError::HeaderValue`,
does not happen in practice, because the serialized origin is always visible
ASCII. The comparison with the request `Origin` uses the same serialized form.

The composition root sets `Application.host_origin` and gives the same
`HostHeaders` to `GraphDocuments::with_host_origin`. After routing,
`Application` adds `Access-Control-Allow-Origin` to every response. It also
adds the `frame-ancestors` policy to every HTML response and to the 304 of an
HTML file. The render route answers the preflight of the host origin. It
accepts a render call from that origin when the call has the render token.
`GraphDocuments` adds the frame probe of `mokly-static` to each current
document and to the HTML document of each temporary preview. A current document
that cannot take the probe is a failed render of its view, under the
[frame probe rules](../../docs/protocol/mokly-serve-host.md#frame-probe), as
the build state paragraph below says. Without a host origin, the main port
adds no CORS headers or probe.

The [live port contract](../../docs/protocol/mokly-serve-live-port.md) defines
the isolated frame listener. `LivePort` reserves the socket. The current
publication owns the reservation and supplies its number in `livePort`.
The listener starts when that publication installs. Its router serves the
current documents and resources, the probe, and the browser output. It has no
access to shell routes or the render capability. `LiveViews` prepares the
live maps and tables without compiling. Its per-part gate shares the first
compile across module requests. The live listener closes its connections at
shutdown. The main listener still owns worker and sidecar shutdown.

The build state route answers the
[build state](../../docs/protocol/mokly-serve-build-state.md) of Serve. It
reads one consistent pair of the rebuild record and the publication, as
[Serve modules](./code.md) says. `Documents::render_state` gives the newest
render result of a route. A failure keeps the plain errors that the injected
`dyn FailureText` gives for it. `NoFailureText` keeps none, for library
consumers without a reporter. When Serve uses a probe, its refusal is a failed
render, under the
[on-demand usage rules](../../docs/protocol/mokly-on-demand.md#startup-and-completeness).
A probe verdict that changes the usage of a route queues that route for
publication without the request, so a client that disconnects cannot lose it.
The job of each document, stylesheet, asset, and preview prints its own failure
for the same reason, also when the job panics, and the route handler prints
nothing. A preview that a newer edit replaced or a capacity limit rejected
prints none. [`src/work_job.rs`](./src/work_job.rs) runs these jobs.
The doc comments of [`src/backend_render.rs`](./src/backend_render.rs) hold
the settlement rules. `build_state::project` lists a route as pending while no
render of it has ended, unless the publication reused its ready usage.

Each `GraphDocuments` captures a `dyn RenderWarnings` hook from its owning
Serve attempt. Saved and temporary renders deliver private composition
warnings before returning their result, including retained warnings on
failure. A background render returns its warnings instead, and a failure keeps
them: `UsagePass` reports them through `Documents::report`, in catalogue
order, directly before a failure's diagnostic. The CLI owns sorting,
deduplication, and attempt fences.
HTTP bodies and public models contain no warning records.

## Quick Start

From the workspace root, build the viewer and run an HTML catalogue:

```bash
npm run build
cargo run -p mokly-cli --bin mokly -- serve --config crates/mokly-graph/tests/fixtures/catalogue/mokly.config.json --no-watch --port 0
```

The composition root supplies `dyn Publications`, `dyn PreviewStore`,
`dyn Work`, and `dyn Diagnostics` to `Application`. Serve also supplies
`dyn Comparisons` and a Changes continuation to `UsagePass`. It reserves a
listener through `dyn ServerRuntime` and calls its `dyn BoundServer::run`
method with a stop channel and `dyn Lifecycle` hooks.

## Development

```bash
cargo test -p mokly-server
cargo clippy -p mokly-server --all-targets -- -D warnings
```

Unit tests use injected boundaries and fake time.
[Comparison route tests](./src/_tests_/comparison_expiry_tests.rs) advance the
server clock through the retention boundary. They cover HEAD renewal,
collection, and recovery of selected screen and component comparisons with
both sides' original documents and resources. Integration tests use a real
HTML graph and loopback sockets. They cover route bytes, headers, fences,
public-file replacement, encoded attacks, previews, and event-stream shutdown.
[Build state tests](./tests/http/build_state_tests.rs) read the build state
route before and after a document renders or fails, and check its headers,
gzip, HEAD, and refused methods.
[Host access tests](./tests/http/host_access_tests.rs),
[host render tests](./tests/http/host_render_tests.rs), and
[host document tests](./tests/http/host_documents_tests.rs) serve with a host
origin and cover its headers, preflight, render calls, framing policy, and
frame probe.
[Shared asset tests](./tests/shared_assets/delivery_tests.rs) send requests
to the router in process and keep response bodies open. They cover one copy
for concurrent `GET` and `HEAD` requests, its release, and separate routes and
generations.
[JSON delivery tests](./src/_tests_/json_delivery_tests.rs) cover gzip
negotiation, HEAD parity, one encode for concurrent and later publication
requests, and a separate encoding for each comparison request.
[Authored capture lifetime tests](./tests/authored_capture_lifetime_tests.rs)
check that sequential requests leave no open temporary copies.
[Authored bodyless tests](./tests/authored_bodyless_tests.rs) check that HEAD
and 304 answers need no temporary storage.
[Generated asset digest tests](./tests/generated_asset_digest_tests.rs)
check that Serve reads the recorded digest after verifying the copy.
[Cache tests](./tests/shared_assets/cache_tests.rs) cover the `ETag` and 304
answers of stylesheets and assets, also after a stylesheet or an authored file
changes at the same URL.
[JSON cache tests](./tests/shared_assets/json_cache_tests.rs) cover the gzip
copy of an authored JSON file and its own `ETag`.
[Comparison cache tests](./src/_tests_/comparison_cache_tests.rs) cover the
immutable generation files and the `no-store` root and selection.

### Key Code

- [`src/runtime.rs`](./src/runtime.rs) defines `ServerRuntime`,
  `BoundServer`, and `TokioServer`, the loopback transport.
- [`src/application.rs`](./src/application.rs) defines `Application`, which
  dispatches every HTTP route over the current publication.
- [`src/generated_routes.rs`](./src/generated_routes.rs) delivers generated
  documents, stylesheets, and assets from the pinned render generation.
- [`src/host_origin.rs`](./src/host_origin.rs) defines `HostHeaders`, the
  exact header values of the host origin that `Application` adds to its
  responses. `HostHeaders::new` builds them from the `HostOrigin` of
  `mokly-model`.
- [`src/publication.rs`](./src/publication.rs) defines `Publications`,
  `FixedPublication`, and `SharedPublication`, the atomic public state and its
  ordered updates, and `Delivery`, the snapshot of one publication with its
  gzip bodies. The default `Publications::delivery` keeps no gzip bodies
  between requests.
- [`src/shared_publication.rs`](./src/shared_publication.rs) implements
  `Publications` for `SharedPublication`, including atomic reads of the
  current snapshot and its gzip cache.
- [`src/snapshot.rs`](./src/snapshot.rs) defines `Snapshot`,
  `SnapshotFactory`, and `Projector`, the canonical bytes of one revision.
  `Snapshot::install_rebuild` checks again that no probe verdict changed the
  usage of a reused route before it installs a rebuilt snapshot.
- [`src/replacement.rs`](./src/replacement.rs) provides `reuse_usage` and
  `encode_details`, which retain published ready usage and reuse equal
  family files when a rebuild projects a new snapshot.
- [`src/evidence.rs`](./src/evidence.rs) provides `project`, which publishes
  usage completion from the current snapshot.
  [`src/changes.rs`](./src/changes.rs) provides `project`, which publishes
  Changes from the current snapshot.
  [`src/evidence/workspace.rs`](./src/evidence/workspace.rs) withdraws every
  consumer list when a probe verdict makes a view leave `ready`. When every
  view is `ready` again, it projects the lists again while Changes is not
  ready. [`src/evidence/recovery.rs`](./src/evidence/recovery.rs) restores
  them through the Changes projection while Changes is ready, and publishes
  Changes `unavailable` when that projection fails.
  [`src/changes_detail.rs`](./src/changes_detail.rs) projects the entries and
  publishes the family files of one Changes publication.
- [`src/detail_encoding.rs`](./src/detail_encoding.rs) defines
  `DetailEncoder` and `EncodedDetails`, which encode each family that matches
  no recent record through the detail encoder of `mokly-model`.
- [`src/detail_family.rs`](./src/detail_family.rs) holds the family layout of
  an index, the route of each family file, and the install of a published
  family into a snapshot.
- [`src/detail_publication.rs`](./src/detail_publication.rs) defines
  `RecentDetails`, the bounded equality records of each family, shared by the
  publication paths.
- [`src/revision_file.rs`](./src/revision_file.rs) defines `RevisionFile`, the
  shared payload that each response completes with the current revision.
  `RevisionFile::body` gives the payload and the revision as a `JsonBody`.
- [`src/build_state.rs`](./src/build_state.rs) answers the build state route,
  and `project` builds the `BuildStateV1` of `mokly-model` from the rebuild
  record and one snapshot. [`src/rebuilds.rs`](./src/rebuilds.rs) defines
  `Rebuilds`, `MemoryRebuilds`, and `RebuildRecord`.
  [`src/backend_render.rs`](./src/backend_render.rs) defines
  `Renders::settle`, the only writer of the usage and the render result of a
  route. [`src/render_record.rs`](./src/render_record.rs) defines
  `RenderState`, `RenderRecord`, the usage that a rebuild can share, and
  `RenderSlot`, the record of a route with its other failures in one
  generation.

See [Serve modules](./code.md) for more entry points.

### Related Docs

- [Shell delivery](../../docs/protocol/mokly-shell-delivery.md) and
  [entry details](../../docs/protocol/mokly-entry-details.md).
- [Serve build state](../../docs/protocol/mokly-serve-build-state.md).
- [On-demand Serve](../../docs/protocol/mokly-on-demand.md), its
  [background pass](../../docs/protocol/mokly-on-demand-background.md), and
  [eager base preparation](../../docs/protocol/mokly-eager-base-preparation.md).
- [Selected comparisons](../../docs/protocol/mokly-selected-comparisons.md) and
  [comparison serving](../../docs/protocol/mokly-comparison-serving.md).
- [Runtime](../../docs/protocol/mokly-runtime.md).
- [Serve host origin](../../docs/protocol/mokly-serve-host.md).
- [Render store](../../docs/protocol/mokly-render-store.md).
- [Live controls](../../docs/protocol/mokly-component-controls.md).
- [Public closure](../../docs/protocol/mokly-public-closure.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
