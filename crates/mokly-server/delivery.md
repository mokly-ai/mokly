# mokly-server HTTP delivery

This page is part of the [`mokly-server` README](./README.md) and holds its
HTTP delivery guidance.

## Documents and routes

`GraphDocuments` implements `dyn Documents`. It coalesces requests for the
same document. Public authored reads require both reached closure membership
and a fresh policy check under the
[public closure contract](../../docs/protocol/mokly-public-closure.md).
`ConfinedReader` opens each directory and the final regular file without
following symlinks. Routes never fall back to repository files. The built
viewer's browser manifest lists the only client modules served. The shared
shell declares the Browse brand SVG at `/mokly-viewer/client/brand.svg`, and
the asset loader serves the matching packaged icon for both Serve and static
output.

Without a host origin, Serve delivers document and preview HTML without frame
probe injection. With a host origin, `GraphDocuments` gives each current
document and each preview document to `frame_probe::inject` of `mokly-static`,
as the static build does. Before that, `Renders::settle` runs
`frame_probe::check` on each completed render of a current view, also in the
background pass. A document that cannot take
the probe, such as consumer markup with a reserved probe attribute, then fails
with `ServerError::FrameProbe`. Its view gets `unavailable` usage, and the
request answers as a failed render. A preview runs the same check inside
`inject`. The
[frame probe rules](../../docs/protocol/mokly-serve-host.md#frame-probe) of the
serve host contract say which responses get the probe.

## Generated assets

Generated opaque assets follow the
[CSS assets contract](../../docs/protocol/mokly-imported-styles-assets.md).
`GraphDocuments::asset_request` reserves the capture of a route before
foreground worker admission, without IO. `GraphDocuments` keeps a weak entry
for each route, so concurrent requests of its generation join one capture.
A request that waits for a worker already holds its capture. The first
admitted request verifies the asset through `dyn AssetStreams` into an
unnamed temporary file. The other requests wait for that result and share it.
After verification succeeds, Serve uses the generation's recorded SHA-256
digest to format the `ETag`. The lookup reads only generation metadata.
A failure keeps its original type, so the CLI still requests a new generation
after an input change. Each response reads the shared file at its
own byte offset, with `read_at` on Unix and `seek_read` on Windows. The last
request or response that holds the capture closes the file, and no idle copy
stays. Worker parallelism bounds active captures, and the opened length bounds
each file. Live response files have no aggregate byte bound. The OS temporary
directory can use `tmpfs`, whose storage consumes memory outside process RSS
measurements.

## Authored files

An authored GET or HEAD takes foreground priority before it checks closure
membership on a blocking thread. A request for a reached route waits for its
async gate before it takes a render worker. The gate drops when no request
holds it. Each admitted read opens a fresh confined handle and computes the
XXH3-128 digest of its bytes. Each `GraphDocuments` retains one record per
served route of its public closure.
The record holds the length, digest, and SHA-256 `ETag` of the identity form.
It also holds the gzip length and SHA-256 `ETag` once Serve encodes that form.
The records drop with their render generation.

Equal lengths and XXH3-128 digests reuse the record. A changed version gets
a new SHA-256 tag. Serve hashes during the read when it already knows
the version changed. Otherwise it hashes the version in one more pass after
the digest shows a change.

A HEAD, and a GET with `If-None-Match`, first reads the file without a copy.
The record of that read gives the headers of a HEAD and decides on a 304, so
neither needs temporary storage. A gzip form without a recorded length and tag
is encoded once more from the live file, and the encoded bytes are only counted
and hashed. Each of these headers describes the bytes of one read. A GET that
needs a body, also after a missed condition, reads the file into an unnamed
temporary copy. Its tag is the tag of exactly these bytes. A 200 streams the
copy, with no new read of the source and no file-size limit. The last owner of
a response copy closes it.

`FilePass` reads each whole file in chunks: the copy, the digests, and the gzip
encode. `Workers::stop` sets the flag that it checks before each chunk, so the
stop of Serve does not wait for the rest of a large file. A stopped pass drops
its partial copy, records nothing, and prints nothing. The end of one request
stops no pass.

## Cache headers

Generated stylesheets, generated assets, and authored assets carry a strong
SHA-256 `ETag` of their bytes and `Cache-Control: no-cache`, under the
[runtime routes](../../docs/protocol/mokly-runtime.md#routes). A matching
`If-None-Match` gets 304 without a body. Each `ETag` is computed once for each
version of a resource. A stylesheet request reads its bytes from the graph.
`GraphDocuments` retains only the length, XXH3-128 digest, and `ETag` for
each served stylesheet route in its generation. The files of a
comparison generation carry `Cache-Control: private, max-age=31536000, immutable`,
under the
[generation rule](../../docs/protocol/mokly-comparison-serving.md#generation-and-serving).
Every other response carries `Cache-Control: no-store`, generated documents,
the generation root, and the selection redirect included.

## JSON compression

Every JSON response carries `Vary: Accept-Encoding`, under the
[shell delivery routes](../../docs/protocol/mokly-shell-delivery.md#routes).
When the request accepts gzip, a JSON body goes out with
`Content-Encoding: gzip`. The gzip body decodes to the canonical bytes. Each
publication compresses each of its JSON files at most once, at a fast level,
on the first request that accepts gzip. Concurrent requests wait for that one
encoding and share its bytes. The bytes drop with their publication, after its
last response ends. Each comparison, temporary preview, and build state
JSON response uses its own encoding. The stores retain only the identity bytes. An authored
JSON body uses a request-owned gzip file and takes its tag and length
from the matching record when available. A matching gzip validator returns
304 without encoding again. Compression runs on a blocking thread and takes
no render worker.
A failed encoding sends the identity body. Error bodies always use the
identity encoding.

## Comparison generations

`MemoryComparisons` implements `dyn Comparisons`, the store of the
[selected comparison contract](../../docs/protocol/mokly-selected-comparisons.md).
Classification generations start with the removed details. Selected captures
find one screen, component, or variant in the retained review and copy only
its view closures; they hold no JSON. A variant selection captures only the
selected variant's documents. The selection route redirects to the root of the
captured generation, and a GET or HEAD of a retained root renews its idle
window with 204. Historical routes capture the removed entry from the same
pinned base. Captures preserve original document bytes. `FrozenResources`
retains document and resource hashes. It rejects changed public bytes or an
inconsistent document after cache eviction before a capture can install a
mixed generation. Its `comparison_capture` method returns `None`, so capture
creation and smaller budgets cannot bypass these checks through the wrapped
generation. It forwards `comparison_parallelism`, `capture_parallelism`,
`schedule_capture_window`, `schedule_comparison_tasks`,
`schedule_comparison_stream`, and `kept_stylesheet` to the wrapped generation.
Scheduled tasks still call its checked reads. The `kept_stylesheet` forward
lets the base capture share the kept stylesheet text of its generation, so the
capture does not compress and hash each stylesheet again. Its capture
collector wraps the
`ComparisonEncoder` of the inner collector. So each capture worker checks the
original document bytes and the digests of the closure's resources before it
encodes a view. The collector forwards `remaining` and `may_keep`, so the
waiting views keep the same byte bound. It keeps the default `None` of
`retained_comparison_input`, because a forward could bypass these checks or
need source IO. The contract owns the admission, retention, and capacity
limits.

The comparison routes serve the packaged viewer font faces at
`snapshots/mokly-viewer/fonts/` for each retained generation. The routes read
the faces directly from `ViewerAssets`.

## Temporary previews

Temporary renders follow the
[live controls contract](../../docs/protocol/mokly-component-controls.md),
which owns the `Host`, `Origin`, and token checks and the preview store
limits. They validate the installed revision, view, controls, and complete
props. The props check uses the prepared validators that each snapshot copies
from its generation's catalogue. They use the graph's shared prop render path
outside the HTTP event
loop. Body reads keep only the authorization token. Validation and render
admission take the current snapshot after the body arrives, so a stalled body
cannot retain a replaced snapshot or its comparison capture. The CLI supplies
the shared JavaScript runtime, so React entries use the same pool, cache,
renderer, PostCSS, and fragment keys as their saved views. `MemoryPreviews`
holds the preview bundles. With a host origin, the render route also accepts
render calls from that origin and answers its preflight, under the
[serve host contract](../../docs/protocol/mokly-serve-host.md).
