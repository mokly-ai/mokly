# mokly-compare

`mokly-compare` classifies Mokly Changes from two rendered source trees. Use
its traits to prepare a Git base, compare annotated documents, attribute
component impact, and retain the review result and the change snapshot. Its
base preparation also leases extracted sources and selects sidecar
dependencies. `mokly-git` owns Git IO. `mokly-platform` owns locks and process
groups. `mokly-sidecar` owns the bundle settings type and the bundle store
boundary, which this crate implements. `mokly-render` renders both sides. `mokly-server` and `mokly-static` publish the retained result.

## Responsibilities

- Project a commit-pinned `dyn SourceTree` with bounded batched blob reads.
- Compare canonical trees, paired ignores, caller inputs, and component regions.
- Share the document work of an unmoved paired view whose base and head
  codec inputs are equal.
- Pair moves, keep removed metadata, and resolve branch-point references.
- Compare reached resources and use catalogue-wide CSS own-page proof.
- Reuse the proven view comparisons of one accepted Serve classification
  under a fixed byte bound.
- Produce the typed review result, the private change snapshot, and
  affected-consumer chains.
- Let a base provider keep one captured base between classifications, and
  compare a reuse through a reader with its own cancellation.
- Record the checkout and dependency evidence of a prepared base, and check
  whether that evidence is still current.
- Share public index state, eligibility, workspace lists, and input-change projection.
- Read checkout-converted base files with preserved POSIX paths.
- Extract JavaScript sources only when a caller requests them.
- Store source, dependency, bundle, and render caches outside the repository.
- Implement the sidecar's bundle store over the bounded `bundles` kind.
- Implement the render store of `mokly-graph` over the bounded render kind,
  with one writer outside the render path.
- Bound cache bytes, retain active leases, and evict the least used entries.
- Compare all package manifests and lockfiles before dependency selection.
- Install base dependencies with scripts disabled by default, a deadline, and a
  size bound. The working-tree configuration or CLI can opt into scripts.
- Return bundle settings and a configuration warning when an install fails.
- Warn when the head loads a repository file that Git ignores.

## What This Crate Does

`GitSources::new` pins a commit with explicit file and metadata-node bounds.
It indexes configured roots and exact requested paths and retains every tree
mode. `GitTree` implements `dyn SourceTree` over that index, so the catalogue
applies its roots, globs, and source rules to base files. On Windows,
`GitTree::children` leaves out each name with a `\` or a drive prefix such as
`c:`, because the host cannot hold it as one native path component.
`GitTree::non_native_paths` then lists each regular file below the directory
whose path holds such a name, in its Git spelling, so that discovery checks
it. On Linux and macOS, `GitTree` lists no such path. Exact projections use
cached metadata and bounded path queries. `SourceTree::hint_projections` loads
the metadata of many exact paths with one query, and leaves out a path that has
a descendant in the set; a failed hint loads nothing, so each projection runs
its own query and keeps its own error. Catalogue inventories and planning
inputs request generation-wide prefetch sets before reading bytes. Reads retain
a byte-bounded file LRU, and a miss reads only its requested path. Links and
submodules supply no regular source bytes. `GitTree::link` reads the target of
each link once. HTML reads need no extraction or
package manager. `Sources::attach` gives `GitSources` a leased extraction of
the same commit: it lists the whole tree once, and later reads and digests use
the extracted files, with Git for each file that the extraction lacks or that
changed since its first fingerprint in the process. `GitSources::sharing` and
`GitSourceFactory` share one `dyn Snapshots`, `ProcessSnapshots` in the CLI,
which keeps the first fingerprints of each extraction for the process.
Conversion failures become `SourceError::Unavailable` and
`base-conversion` warnings. The resource memo keeps unavailable bytes distinct
from missing paths. The
[base preparation contract](../../docs/protocol/mokly-base-preparation.md)
owns the read bounds and the failure outcomes. Opaque Git assets use the same
commit-pinned conversion context and byte bounds. Hash-only preparation does
not fill the source-byte LRU.

`CachedExtraction` implements `dyn Extraction`. It extracts one commit into
the source cache only when JavaScript, a renderer module, or consumer PostCSS
needs files on disk. Its `review.base-extraction` span times the source key,
the cache lookup, and a build, and records `action`: `reuse` for a complete
entry and `extract` for a build. `Extraction::existing` and `Cache::lease`
lease a complete entry without a build, so base preparation can read an
earlier extraction before it knows whether the base needs one. `DiskCache` keeps the source, dependency, bundle, and
render namespaces under the directory that `SystemLocations` selects, with OS locks
for namespace mutation and entry leases. When `SystemLocations` checks that the
cache lies outside the repository, it compares both paths in one form,
without a Windows verbatim drive or network prefix. The
[base cache contract](../../docs/protocol/mokly-base-cache.md) owns the
location, the byte bounds, the receipts, the leases, and eviction. The CLI
shares one cache announcement across the namespaces that it opens. `build`
and `publish` share it through one `OnceReporter`. The CLI writes the words
of the cache announcement itself.

`CachedBundles` implements the `BundleStore` of `mokly-sidecar` over a
`dyn BundleCache`. `CachedBundles::new` takes that cache and the running Mokly
version, and `settings_key` gives the entry key of one set of bundle settings.
`DiskCache` implements `BundleCache` for the `bundles` kind of the same
namespace. Each entry streams as one file through `BundleInput` and
`RawEntry`, with bounded receipt and inventory values. The codec writes a
versioned header line and a typed payload, hashes the payload while it
streams, and checks the size of the whole file and of the exact
`restoreGeneration` request against their limits. The payload can keep the
optional plan of the compilation beside the recipe. When the file with the
plan would pass its limit, the codec writes the entry without the plan. A
`load` hit attaches a stored plan through `DurableRecipe::with_plan`, which
drops a plan above the record bound. The inventory, storage, and
receipt code confines every path, bounds each scan, writes durable receipts,
and draws the publication nonce. Each bundle receipt also holds
`runtimeDigest`, the 32-byte SHA-256 digest of the runtime key of its
compilation. `BundleCache::replace` takes that digest for the new receipt, and
access-order updates keep the digest and the nonce. Source and dependency
receipts hold neither field. `save` takes a `DurableRecipe`, and a `load` hit
returns one. Before `save` encodes a recipe,
`BundleCache::compilation` reads only the receipt of the entry, with one
nonblocking shared stripe attempt, through `Storage::bundle_compilation`. An
equal digest returns `Unchanged`, and a held stripe skips the write. In every
other case, `save` replaces the entry. A damaged or unreadable receipt makes
the result `WriteOutcome::EntryFault`, which adds that entry fault to the
effects of the write. A `load` hit also checks that the receipt digest matches
the decoded recipe, or it rejects the entry as damaged. A payload whose recipe
lacks captured and durable reuse evidence, or carries the `uncaptured` marker,
is damaged too, because the decoder accepts only a `DurableRecipe`. The CLI
adds this store to the sidecar pool of each command when `SystemLocations`
gives a cache location. The
[bundle cache contract](../../docs/protocol/mokly-base-cache.md#bundle-entries)
owns the entry format, the fault classes, the locks, and the bound.

`RenderDisk` implements `SegmentCache` over the `renders` kind of the same
namespace. It shares the receipts, the durable publication, the stripes, and
the eviction of the bundle kind, under its own fixed bound,
`render_store::CAPACITY`. `CachedDocuments` implements `DocumentBackend` over
it. Each entry is one segment of at most 64 documents and 2 MiB, keyed by the
digest of its bytes. A process inventories the kind once, checks each whole
segment, and indexes at most 16,384 documents, from the most recently used
segment down. Each read then checks the identity of its segment and the digest
of its document. An access counter under the namespace lock orders the
segments, so a read scans no entries. Only a segment publication scans the
kind, to make room under the bound.
`DocumentWriter` implements the `DocumentStore` of `mokly-graph`. It admits
only keys, under the bounds of `WriterLimits`. `DocumentWriter::activity` gives
the `WriteActivity` whose leases Serve work holds while it runs, and
`DocumentWriter::bind_readiness` takes the `WriteReadiness` of the current
Changes result. Its one writer thread starts a new export or save only while
that readiness holds and no lease is held, and work that already started
finishes. Each batch builds its segment in place in one `SegmentBuffer`, whose
fixed capacity with its owner stays within 4 MiB inside the workspace of the
render cache, and saves the `BuiltSegment` through the unchanged storage path.
The state records carry the known capacities and the charges of the writer's
buffers in `StoreMemory`.
`DocumentWriter::prepared` starts that thread with its writes paused. The
thread first prepares the native identity of its `Startup` and the index, and
`resume` then releases the writes. `ImageIdentity` reads the identity once
through `SystemImage`. On Linux, it digests the embedded build nonce and the
running image through `/proc/self/exe`, and it gives no identity when the image
changes during the read. On other targets, it digests the nonce alone.
The [render store contract](../../docs/protocol/mokly-render-store.md) owns the
identity, the read rules, the entry format, the fault classes, and the bound.

`entry_lock_path` in `cache_lock.rs` maps each kind and key to its lock file in
one place. The bundle and render kinds use 256 fixed stripes, selected by the
first byte of the key. The source and dependency kinds keep one lock file for
each key, because their callers wait for locks and hold long leases. A shared
stripe there could make a build wait for an unrelated lease, or for its own. The
stripe layout is fixed for the `bundles` and `renders` directories, because
every release must use the same lock file for an entry. A later layout needs a
new directory.

`DependencyTiers` implements `dyn Dependencies`. `InputReader` and
`WorkingInputs` read manifests and lockfiles from the base blobs and from the
working tree, and compare their Git clean identities. Equal inputs use the
working third-party dependencies. Different inputs install locked npm, pnpm,
Yarn Classic, Yarn Berry, or Bun dependencies into the dependency cache. In
every tier, the sidecar maps resolved repository-owned paths into that side's
sources. The
[base dependencies contract](../../docs/protocol/mokly-base-dependencies.md)
owns the supported managers, registry access, lifecycle scripts, cache keys,
and fallback reasons. The
[base install processes contract](../../docs/protocol/mokly-base-install-processes.md)
owns the install environment, the manager executables, the bounds, and the
stops. `node_executable::selected` gives the `MOKLY_NODE_EXECUTABLE` value, or
else `node`. `NodeExecutable` resolves that value, and the install commands
find each other program, by the
[program lookup rule](../../docs/protocol/mokly-program-lookup.md). The CLI
uses the same selection for rendering and for the scripts-on runtime probe.

`SystemSpawner` gives each manager to a `ProcessTree` of `mokly-platform`. The
tree reaps the manager only after its last tree signal. Both output readers
share the tree. When the stop grace ends while a process that the stop did not
end still holds the output, the install abandons the readers, and the exited
manager stays unreaped until that process closes the output.

`Resolved` returns the primary `node_modules` path, the complete
`ModuleResolution` value, and typed `repository_roots` for sidecar mapping.
These roots include the working tree and the base source copy for tier two.
Supply repository-relative package roots in the request. The result names
absolute roots from the selected installation and keeps the other settings.
Ancestor roots precede explicit roots in Node's order. Supply the head's
observed dependency directories in `Request.used_directories`.
`ModuleResolution.dependency_root` names the selected installation repository
for per-importer bare imports. The caller retains the source and dependency
leases until its sidecar has finished using their directories.

HTML-only comparison follows the
[HTML package styles policy](../../docs/protocol/mokly-comparison.md#html-package-styles).
`dependency_paths::governing` selects the manifests and lockfiles beside the
head's used dependency directories and their repository ancestors. The
`read_paths` methods on `InputReader` and `WorkingInputs` read only those
paths.

`Engine` implements `dyn Comparison` over two `dyn RenderGeneration` handles.
`Comparison::capture_base` validates and captures the Serve base through one
ordered collector. `Comparison::capture_head` uses the same collector for
head-only builds. Each view supplies its validated document and closure
without a second render. `Comparison::compare_pass` classifies the prepared
graphs in a build with Changes and sends each view to the static writer.
An uncaptured fallback uses the source generation, so a summary that exceeds
the capture bound does not start another pass. The capture keeps exact document
bytes, trusted tree annotations, document facts, closures, and generated CSS in
compressed form. Its collector gives the graph workers a `ComparisonEncoder`
through `ComparisonCollector::encoder`. The encoder uses
`EncodedView::encode_identified`, so each view gets the 32-byte identity of its
codec input. The worker packs the encoded view and closure before their ordered
handoff. The packed view holds one buffer for the document bytes and tree. It holds a second buffer for the document facts, which
include usage, resources, components, and links. The closure has its own
buffer. Warnings and the content type stay plain.
`ComparisonCollector::remaining` gives the room that the capture bound has
left for the views that wait for their turn. That room never grows while the
window runs. A trim of kept views, or a smaller validation summary, gives no
room back. `ComparisonCollector::may_keep` compares the charge of a view with
that room. So `mokly-graph` drops the encoded input of a waiting view that can
never fit, and that input no longer counts against the room. Each waiting view
and each kept view has the same charge. It includes the allocator blocks of
the retained data and route, the identity, and a fixed allowance for the view
slot. The collector and the finished capture each keep their views in one
route-ordered slice, so that allowance covers the slot at any capture size.
Inputs that do not fit the capture budget read from their side's source.
After the views, the capture reads the generated stylesheets and the asset
digests of its side through the capture window of the generation. It keeps
them in route order under the same budget, and it returns the first failure
in route order. For a stylesheet that its generation keeps, the capture takes
the `KeptStylesheet` that `RenderGeneration::kept_stylesheet` gives, without a
resource read. It keeps that compressed buffer and digest as its copy, so the
generation and the capture share one copy, and it charges the buffer in full.
It reads and compresses every other stylesheet.
A usage read of a kept view decodes only the document facts buffer. A closure
read decodes only the closure buffer. A failed usage, closure, or document
decode falls back to the side's source. Serve head reads use the bounded render
cache and render again on the head root only when neither cache tier holds the
document.
Head-only builds read the head capture. A Serve result that reuses a kept
base reads that capture. The
[base and head capture contract](../../docs/protocol/mokly-comparison-capture.md)
owns the capture budget and its overlap with the render cache. Capture checks
cancellation before each view and each encoding. Its timing spans contain no
source data or error payloads.

`compare_prepared` streams the views of all entry pairs, in pairing and view
order, through the base generation's `schedule_comparison_stream`. Each started
view keeps its inputs in a comparison-owned slot. At most twice
`comparison_parallelism().max(1)` views are started and not yet consumed by the
ordered pass. The calling thread completes each view in entry and view order
and then releases its inputs. Each completion lets one more view start.

A task first asks `retained_comparison_input` for the base input. The base
capture answers that lookup from its kept views. A kept view that fails to
restore returns a deferred source read. This fallback runs once in the ordered
pass under either preparation policy. A kept view whose closure does not decode
returns no retained input, so that view takes the uncaptured path. The reader of a kept base checks its own
cancellation, then forwards the lookup to the kept capture. Through that
reader, a failed restore returns no retained input. The comparison then uses
its uncaptured preparation policy to read through the reader, with its
cancellation and failure checks.

`Pairing::preserves_document_paths` holds when no entry moved and every
paired entry keeps its exact path spelling. Then a paired view whose two
routes are equal asks the base for `retained_document_evidence` before any
restore. The reader of a kept base checks its own cancellation before it
forwards this request too. The task reads the checked head document once and
hashes it with `EncodedView::comparison_identity`. An equal identity proves
equal bytes, trees, annotations, and retained metadata. This codec identity
differs from the `comparison_identity` proofs of view comparison reuse, which
a prepared generation derives from plan keys.

With an equal identity, the view uses the head document for both sides, with
the base's own kept closure, and restores no base document. It builds one
matching tree and skips the canonical and in-document style comparisons,
because equal inputs give no difference. Usage that is not ready still gives
conservative input signals. Both sides' closures, every resource comparison,
the recorded proof reads, and the memo calls stay as in a full comparison.
Without equal evidence, the task restores the retained base input.

Build and publish use worker preparation for both uncaptured generations.
The view pass runs its slots on twice the normal worker count and holds up
to four slots per pass thread.
Every slot gets its head input before it reads the base. Each side computes
its own closure. For an equal-key view, the base read uses the shared render
cache or the head composition that the slot holds. The head reads only head
renders under the [build render rules](../../docs/protocol/mokly-build-pass.md#renders).

Each view read takes a permit for its side. With two or more permits, the
base takes half of `before.capture_parallelism()`, rounded down, and the head
takes the rest. When one side starts its last read, the other side gets one
extra permit for each 220 reads it still has to start, up to the total
capacity. With one permit, the head owns it first. The owner hands it over
when its active read ends, it has no read to start, and the other side has a
waiting read. Each side grants its smallest waiting stream index first.

A waiting base thread can use a free head permit to read beyond the slots
that already started when no head read is waiting. It does so only when the
read capacity is one or below `comparison_parallelism()`, the core count of a
build. It packs the checked head input for that slot to use later. While it
runs that lead read, its base read stays queued but does not hold back the
next waiting base read. New lead reads stop when the packed charge
reaches 256 MiB. A lead read that already runs still adds its packed input. At
a read capacity of three or more, more than one lead read can run at once, so
more than one can complete above the bound. A read
releases its permit on success, error, or panic. A nested read uses its
thread's permit. Build and publish have no foreground requests.

Serve uses the ordered pass for uncaptured views, with no side bound. Its
render workers also serve foreground requests, and its base calls wait at an
admission gate. It reads each uncaptured view after every earlier view.

An ordered failure stops new views, and the comparison waits for the views
that already started. The comparison checks both generations for cancellation
before each task and each ordered view. The admitted view count is independent
of the worker count and the preparation policy. A static pass closes the validation
of each side after the stream. It reports all head view failures in route
order and checks the historical source failure channel before it settles a
base failure. The [view pass protocol](../../docs/protocol/mokly-build-pass-closing.md#failures)
defines the recovery order and the diagnostics.

Until affected-consumer collection, each view side keeps only its ready usage
instance links, in usage order. Each link holds the instance key, component
id, and parent instance key. Other usage keeps no links, and then
`ComparisonResult::affected_complete` is false. The affected-consumer
records and lookup count stay the same.

`MemoryComparisons` implements `dyn ComparisonReuse` for one Serve process.
`MemoryComparisons::new` takes the fixed byte bound. `begin` takes an
`Engine` and an optional `ReuseFence` of the adopted settings, and returns a
`dyn ReuseAttempt`. `Changes` calls the attempt as its `dyn Comparison`.
Without a fence, the attempt reuses and keeps nothing. Admission finds the
kept view of each route. The worker of that view then checks its read set
before preparation, through `comparison_identity` and the checked head
document proof, with no base source read. Complete head validation supplies
that proof when it read the document or adopted its kept checks, and
`comparison_document_proof` supplies it otherwise. A proven view skips
preparation and takes its current head usage from that proof. The ordered
pass adds its shared evidence, its warnings, and the current usage of both
sides. Call
`ReuseAttempt::accept` after the Ready publication and `discard` after a
failure. `ReuseWork` returns the work and the charges of the timing span. The
[reuse rules](../../docs/protocol/mokly-comparison-reuse.md)
own the admission, the invalidation, and the bound.

The [comparison contract](../../docs/protocol/mokly-comparison.md) owns
materiality, style ownership, resources, and Changes membership. Both sides
retain trusted sidecar style owners. Authored owner attributes supply no
trusted proof. Owned rules enter the same catalogue-wide evidence reducer of
`mokly-css` as linked and ownerless head CSS, under the
[CSS attribution contract](../../docs/protocol/mokly-css-attribution.md).
The private `css_documents::sources` module lists the style sources of each
document on both sides: its linked and imported stylesheets, its `<style>`
elements, and their `@import` chains. One list decides which documents a
changed stylesheet can match and which sources can read a changed design token.
An ignore region hides its content from that list and from the matching only
when it pairs by id. To trace a token, `mokly-css` also reads the `style`
attributes, and it finds the readers of the token among them under
[CSS token tracing](../../docs/protocol/mokly-css-token-tracing.md).
Each closure names the ignore regions around its evidence, because one side
does not know which regions the other side holds. `Resources::join` in the private
`comparison_resources` module joins the two closures of a view and drops the
evidence inside each region that pairs by id. For a moved view, the private
`resource_pairing` module finds the current file that replaces each base file.
The private `resource_walk` module then walks the references of both views
together, under the
[move normalisation rule](../../docs/protocol/mokly-moves.md#normalisation). It
tells whether the views load equal files at each place. It gives the images and
documents that differ at a place, and each pair of stylesheets with the documents
that load it. `comparison_resources` matches the rules of a changed pair only in
those documents. It compares a file by its one replacement or its own path only
for a load that no place holds.
Registry rule ownership stays separate from delivery style groups. Both the
shared document codec and the head comparison retain these rule records.
The head comparison names each viewer face by its artifact path on both
sides, so a Markdown document that moves to another depth, and with it its
relative face address, changes no rule.
Saved prop edits retain their view records without marking unchanged
consumers affected. Own CSS states and dependency reasons use kept own-page
source proof. Actual-instance implementation reasons preserve own view states.
Removed previews read the same pinned base generation, through the reader when
the result reuses a kept base. Serve retains the original cached head
generation and one bounded base capture, its own or a kept one. A build with
Changes retains two prepared graphs. Both results keep view states, reasons,
ownership records, and immutable historical metadata.

`Lookup` borrows one comparison's catalogues and indexes kind-aware,
case-folded identities once per projection batch
under the [branch-point lookup contract](../../docs/protocol/mokly-branch-point-lookup.md).
It resolves explicit before and after references, accepted moves, removed
records, counterparts, and variant parents. Metadata comparison keeps schema,
controls, and declared slots on the parent. Variants compare their own
metadata, props, and supplied slots independently.

`GitBaseLookup` implements `dyn BaseLookup` and pins one repository, ref, and
merge base. Static commands retain that `PinnedBase` before current rendering.
`Changes` implements `dyn ChangesService` and reuses the pin when supplied.
The CLI implements `BaseProvider`, which supplies the base render generation
through the common graph. A JavaScript provider uses the same request's source
and repository handles for extraction and dependency leases. The CLI supplies
`mokly_render::runtime::Runtime` for both sides, sharing its render cache,
sidecar pool, and cancellation. `BaseRequest::source_request` gives the
source-only `BaseSourcesRequest`, which carries no head. So a provider can
start source work as soon as the working configuration validates.
A fresh preparation first asks `BaseProvider::historical_sources`, after the
kept-base lookup misses. A
provider that adopts a pending preparation returns its source readers there.
The default returns `None`, and `Changes` creates the sources itself.

`BaseProvider` can also keep one captured base between classifications. After
the pin and before any base read, `Changes` calls `BaseProvider::find_kept`
with a `BaseRetentionRequest`: the `PinnedBase`, the working configuration,
the head, and the effective install-scripts setting. A hit returns a
`BaseReuse`, and `Changes` compares through a per-classification reader. It
prepares and captures no base. A miss prepares and captures a fresh base, and
offers it to `BaseProvider::keep` as a `KeptBase` with its source-failure
record, its scripts-off flag, and its freshness evidence. When `keep` returns a
`BaseReuse`, that classification also compares through a reader. The reader
checks the reuse's own cancellation before each call. Its first failed read,
while that cancellation is not set, releases that exact `KeptBase` through
the `BaseRelease` of the reuse. The reader keeps only its `BaseReuse`, not the
provider. A reused base that fails this way gets one fresh preparation in the
same classification. A reused base with a recorded source failure is
released, and the classification fails with `Error::Base`. A head
failure or a cancelled reader keeps the base. `review.base-tree` records
`action`, `reuse` or `prepare`. `ChangesService::prepare_build` prepares an
uncaptured base for `build` and `publish`. The
[Serve base lifetime rule](../../docs/protocol/mokly-base-preparation.md#serve-base-lifetime)
owns what a provider may keep, the freshness checks, and the release events.

Only a provider that can keep a base records freshness evidence while it
prepares one. In the CLI, only the Serve provider has a `Freshness`, so `build`
and `publish` take no checkout sample and record no evidence. The Serve
provider records none after a dependency fallback that a later attempt can
fix. It also records none when the checkout sample or `Freshness::record`
fails for a reason other than cancellation, and that preparation continues. A
cancellation stops the preparation.

`Freshness::record` returns `PreparationInputs` with the checkout sample that
the provider took before its first base read, and the `DependencySelection` of
working manifests, lockfiles, and dependency directories. A base that reads
the working install also records the install state of each working
`node_modules` root and the installed-module digests of its bundle. A tier-two
base reads its own install, so it passes no working roots. `record` returns
`None` when a file has a `filter` attribute or the install state of a root is
not available.

The provider adds what only its side trees know: the `ViteEnvInputs` of a Vite
base, and the `LinkedReads`. `LinkedReads` holds each repository file that a
`postcss` module of the base read through a link of the install, at the path
of the read, with each whole-file or range witness. Its clones share one
record, so the evidence also gets the reads of the capture and of later base
renders. `current` reads these files again with plain reads, which cost less
than `SourceTree` reads, and compares the result of the request of each witness.

A provider must not keep a base without evidence. `PreparedBase` and
`KeptBase` carry the evidence of the preparation unchanged.
`Freshness::current` says whether that evidence still holds for the current
checkout identity, dependency directories, working inputs, install records,
linked reads, and head bundle. The
[freshness checks rule](../../docs/protocol/mokly-base-preparation.md#freshness-checks)
owns what the checks cover and what they miss.

`Changes` announces each comparison `Step` through its `dyn Steps` as the step
starts, so a command can name the running step on its progress line. It
announces reading and comparing, and the base provider announces rendering.
`CachedExtraction` and `DependencyTiers` each take a required `dyn Steps`.
`CachedExtraction` announces extracting when a source build starts.
`DependencyTiers` announces installing when a dependency build starts. A
complete entry announces nothing.

`ChangesService::classify` also takes the warning list of the caller. After
the pin, and before the kept-base lookup, `Changes` adds the `ignored-module`
warnings of the head to that list, so the caller keeps them also when the
base fails. The private `ignored_modules` module reads the files that the
head loaded through `RenderGeneration::module_imports`, and adds
each configured renderer and the configured PostCSS modules among them. It also
adds each path through a link that leads to a root, a named Storybook folder, or
the `main.*` file that discovery read. Then
`Repository::working_path_statuses` checks each path and supplies the cause
for ignored files, nested checkouts, and submodules. When Git cannot give the
statuses, the check records a debug event and classification continues without
these warnings. Cancellation stops classification. The
[ignored modules rule](../../docs/protocol/mokly-comparison-packages.md#ignored-modules)
owns which files count and the message.

The projection functions publish one retained result, and neither Serve nor
`mokly-static` changes the render bytes. `projection_index::apply` projects the
classification onto the current public records, with every published record
classified, and names the base commit. `projection_index::base_index` gives the
base records the classifications of the removed entries.
`projection_detail::apply_evidence` supplies included entry reasons, each view's
state, ignore ids, and resource evidence, and a current screen's or component's
base side, for current and removed details. These records carry every public
fact of the review result, which no file holds.
`projection_workspace::apply` joins ready usage rows with indexed affected
rows and caller-owned input changes. Static output supplies the base usage from
the pass. Serve reads base usage through `RenderGeneration::comparison_usage`.
The reader of a kept base checks its own cancellation, then forwards this read
to the kept capture. When the forwarded read fails or returns no usage, the
reader falls back to its own checked `comparison_document`, with its failure
checks and its release of an owned failure. An absent workspace stays absent.
An absent list stays absent until the caller proves usage.
A view whose `DocumentComparison::same_document` holds, so that both sides hold
its route with equal bytes, skips the base usage read, which could compose an
uncaptured base document again. The instance markers of those bytes carry each
instance key and props key, so the view has no input change.
`projection_removed` assembles historical records, details with base usage,
and typed preview metadata. Its `workspaces` initializer prepares removed
visual details only when every view of the removed details has ready usage.
A screen or component gets no workspace, and its file no usage list, while
`ComparisonResult::affected_complete` is false. The static caller owns file
inventory and identity. The engine owns classification, removal selection, and
historical snapshot IDs.

The affected projection resolves uses by side and accumulates the retained
uses in evidence order. It keeps current variants through accepted moves
and retains selected historical variants. A variant groups under its own
resolved destination when its original parent has none. A replacement of a
different kind at the parent's path cannot receive the row. Each row opens
the first use of its group. The projection reads each fact of an entry from the
side of that entry: a removed entry from the base, and every other entry from the
current catalogue. A removed component variant shows the affected rows of its
resolved parent, also after that parent moved or changed letter case. It shows
none when no eligible parent exists. See the
[usage row contract](../../docs/protocol/mokly-live-evidence.md#usage-rows) and
the [Changes controls contract](../../docs/protocol/mokly-changes-controls.md).

## Quick Start

Compose the host adapters at the CLI boundary. Consume `dyn Sources`,
`dyn Extraction`, `dyn Dependencies`, and `dyn Cache` in the render graph and
the comparison coordinator. Call `InputReader::read` on `GitSources` and
`WorkingInputs::read` on the same `dyn Repository`, with the base inputs,
before dependency selection. Pass one cancellation token to the caches, the
Git runner, and the install supervisor of one preparation. A provider that
keeps a base detaches it from that token in `keep`. It gives each `BaseReuse`
its own token and a `BaseRelease` that holds no preparation service and no
status callback. Then run the crate tests:

```bash
cargo test -p mokly-compare
cargo test -p mokly-compare --test dependencies_tests
```

## Development

```bash
cargo clippy -p mokly-compare --all-targets -- -D warnings
```

Consumers enable the `mock` feature to use every public trait with unimock.
Unit tests use `unimock` for IO, processes, and clocks. Integration tests use
isolated Git repositories, OS locks, and local packages. Command tests pin
every manager's complete scripts-off argument list.

The `dependencies_tests` and `package_roots_tests` fixtures copy npm
lockfiles from `tests/fixtures/`. To refresh a lockfile, use the test's
manifest and local dependency files with
`npm install --package-lock-only --ignore-scripts --offline --no-audit --no-fund`.

The Node tests in `tests/static_base_managers.test.ts` and
`tests/static_base_registry.test.ts` run cold builds from local archives and
from a local registry that requires the user token. They install with Yarn
Berry and the pinned pnpm 11 and 12 CLIs. `tests/static_base_bun.test.ts`
installs a Bun workspace with the isolated linker from such a registry, and
its base `.env` must not move the Bun cache out of the private entry. It
uses the `bun` on the PATH, which every Viewer suite host sets up at the
version in `.bun-version`. The unit tests of this crate cover
the arguments, versions, and environment of pnpm 10, Yarn Classic, and Bun. One
cold build still installs with the pinned pnpm 10 CLI, and
`tests/static_base_manager_mirror.test.ts` and
`tests/static_base_classic_paths.test.ts` install with Yarn Classic. The
install environment leaves out `CI` and `GITHUB_ACTIONS`, so a CI install
runs as a local one does. Pinned test CLIs come from development
dependencies, and no test uses the internet.

### Key Code

- [`src/comparison_types.rs`](./src/comparison_types.rs) defines
  `Comparison`, `ComparisonRequest`, and `ComparisonResult`, the comparison
  boundary and its retained output. Each `DocumentComparison` records whether
  both sides hold its route with equal bytes.
  [`mokly-static`](../mokly-static/README.md#what-this-crate-does) says how
  the comparison generation of a build reads these facts.
- [`src/comparison.rs`](./src/comparison.rs) defines `Engine`, the one
  catalogue-wide comparison for build, Serve, and static projection.
  `Engine::plan_comparison` prepares the resource memo, plan indexes, move
  pairing, and path map before the view stream.
  [`src/comparison_policy.rs`](./src/comparison_policy.rs) defines the explicit
  uncaptured preparation policy that build, publish, and Serve select.
- [`src/comparison_pipeline.rs`](./src/comparison_pipeline.rs) calls a
  supplied `ViewSink` with each compared view's routes and artifacts in stream
  order.
- [`src/comparison_closing.rs`](./src/comparison_closing.rs) defines
  `Engine::finish_comparison`, which reduces the collected view facts into
  the review, snapshot, and counts.
- The private [`src/comparison_capture.rs`](./src/comparison_capture.rs)
  captures one side, base or head, within the bound of that side. The
  `Collector` of [`src/capture_collection.rs`](./src/capture_collection.rs)
  keeps the views in route order, and it holds the room that `remaining` and
  `may_keep` read. `CapturedViews` of
  [`src/captured_views.rs`](./src/captured_views.rs) holds the kept views of a
  finished capture in one route-sorted slice.
  [`src/capture_styles.rs`](./src/capture_styles.rs) reads the generated
  stylesheets and asset digests through the capture window, and it keeps them
  in route order. It keeps the `KeptStylesheet` of each stylesheet that the
  generation keeps, and it reads and compresses the CSS of any other
  stylesheet.
- [`src/comparison_preparation.rs`](./src/comparison_preparation.rs) defines
  `Preparation`, which reads the inputs of one paired view. It admits an equal
  document through the base's retained evidence. The private
  `comparison_documents` and `equal_material` modules build the shared
  matching tree and the material of that view.
  [`src/comparison_read_limit.rs`](./src/comparison_read_limit.rs) bounds
  uncaptured worker source reads per side and releases permits on every exit.
- [`src/comparison_reuse.rs`](./src/comparison_reuse.rs) defines
  `ComparisonReuse`, `ReuseAttempt`, `MemoryComparisons`, `ReuseFence`, and
  `ReuseWork`, the bounded view comparison reuse of Serve. The private
  `reuse_*.rs` modules record proof reads, charge the bound, and collect the
  candidate.
- [`src/validation_head.rs`](./src/validation_head.rs) defines the private
  `Head`, the `HeadValidation` of one Serve reuse attempt. `Engine` passes it
  to `RenderGeneration::validate_head` before pairing, and it calls
  `render_all` when it has no reuse collection. `Head` checks each head
  document once. It validates a view without a document read only when the
  document key and the policy identity are equal, every link-target read of
  its fragment links and then every recorded walk read are equal in order,
  and the generation adopts the kept document checks. That view takes its
  anchors, links, warnings, and usage from its kept outputs. Any other view
  takes its checked read. Its closure facts are still proven when the key, the
  policy identity, the document checks, and every walk read are equal.
  Otherwise it replays the background walk of the same generation, or records
  a new walk. Each view keeps its proof, with usage, for the view stream.
  Facts never depend on pairing. The private `validation_*.rs` modules keep
  the facts, the kept outputs, and their reads.
- [`src/reuse_optional.rs`](./src/reuse_optional.rs) defines the private
  `Arena`, the optional store of the facts and kept outputs of one
  classification inside the comparison bound. The bound clears every optional
  arena before it refuses a comparison charge, so facts and kept outputs never
  displace kept comparisons.
  [`src/validation_reads.rs`](./src/validation_reads.rs) defines the private
  `Inputs`, which reads each current identity between two borrows of the
  arenas. No identity read and no observer call holds an arena lock, so a
  comparison charge never waits for one.
- [`src/base_render.rs`](./src/base_render.rs) defines `ChangesService`,
  `Changes`, `BaseProvider`, `PreparedBase`, and `BasePreparationError`, which
  pin the base, prepare its sources, report whether its tier-two install ran
  with lifecycle scripts off, carry its freshness evidence, and compare it with
  the head. The default `BaseProvider::find_kept`, `keep`, and `release`
  methods keep nothing. `PreparedBase::prefetch` holds the `PrefetchGuard` of
  the early renders of a fresh base. `BaseProvider::historical_sources` lets a
  provider adopt pending source readers.
- [`src/base_sources.rs`](./src/base_sources.rs) defines
  `BaseSourcesRequest`, the inputs of base source work that need no head
  generation, and `BaseRequest::source_request`.
- [`src/base_retention.rs`](./src/base_retention.rs) defines
  `BaseRetentionRequest`, `KeptBase`, `BaseReuse`, and `BaseRelease`: the
  inputs of the kept base's key and freshness checks, the kept capture with
  its source-failure record, scripts-off flag, and freshness evidence, one
  classification's access to it with its own cancellation, and the
  release-only capability that frees that exact base.
- [`src/base_freshness.rs`](./src/base_freshness.rs) defines `Freshness`,
  `FreshnessChecks`, `PreparationInputs`, `LinkedReads`, `DependencySelection`,
  `FreshnessRequest`, and `InstallInputs`: the evidence of one preparation and
  the check that says whether a kept base is still current.
- [`src/base_vite_env.rs`](./src/base_vite_env.rs) supplies the pinned link
  targets and working index paths for a Vite base. `ViteEnvInputs` checks the
  working file digests and index membership before Serve reuses a kept base.
- [`src/install_inputs.rs`](./src/install_inputs.rs) defines
  `SystemInstallInputs`, the host reader that digests the install records and
  the package entries of one working `node_modules` root, without package
  file contents.
- [`src/base_classification.rs`](./src/base_classification.rs) holds the
  classification path of `Changes`: one kept base or one fresh capture, the
  `review.base-tree` action, and the single fresh preparation after a failed
  reuse. `Changes::prepare_base` resolves the historical sources and prepares
  the generation. `Changes::capture_and_keep` holds the `PrefetchGuard` until
  capture returns, then offers the completed capture to the provider.
  After the pin, it adds the `ignored-module` warnings of the head to the
  warning list of the caller.
- [`src/base_for_build.rs`](./src/base_for_build.rs) prepares the pinned base
  for a static view pass and maps historical failures to the build's base policy.
- [`src/build_comparison.rs`](./src/build_comparison.rs) streams uncaptured
  views to a `PassSink`, closes validation, and reduces the comparison.
  Each side's generation supplies the render cache handle for its document
  reads, including move pairing and generated documents read as resources.
- [`src/pass_slot_reads.rs`](./src/pass_slot_reads.rs) reads both sides of a
  slot and hands off packed head inputs. [`src/pass_read_limit.rs`](./src/pass_read_limit.rs)
  runs the side scheduler with rules from [`src/pass_read_state.rs`](./src/pass_read_state.rs)
  and packed inputs from [`src/pass_lead_buffer.rs`](./src/pass_lead_buffer.rs).
- The private [`src/ignored_modules.rs`](./src/ignored_modules.rs) builds the
  `ignored-module` warnings from exact path statuses in `mokly-git`. It adds
  each path of `JavaScriptGeneration::import_links` and of
  `ModuleImports::stylesheet_links` that Git ignores. It uses the workspace
  layout rule in `mokly-css` to check source recovery and
  select the override hint for ignored files.
  [`src/ignored_modules/configured_paths.rs`](./src/ignored_modules/configured_paths.rs)
  gives the modules that the configuration names. Its `configured_links` gives
  each path through a link to a root, a named Storybook folder, or the `main.*`
  file that discovery read, with the files that Mokly reads below it. The files
  tell whether Git ignores a junction, because Git for Windows reads a junction
  as a folder.
- [`src/base_reader.rs`](./src/base_reader.rs) defines `BaseReader`, the
  per-classification reader of a kept base. It keeps only its `BaseReuse`,
  checks its cancellation before each call, and forwards retained inputs,
  retained document evidence, and captured usage to the kept capture after
  that check. It releases the base through its `BaseRelease` after its own
  first failed read. Its `comparison_identity` forwards only
  `ProofMode::Retained` proofs to the kept base generation, between two
  cancellation checks. A failed reader proves nothing.
- [`src/comparison_steps.rs`](./src/comparison_steps.rs) defines `Step` and
  `Steps`, the comparison steps that a command shows while Changes runs.
- [`src/base_selection.rs`](./src/base_selection.rs) defines `BaseLookup`,
  `GitBaseLookup`, and `PinnedBase`, the one pinned repository, ref, and merge
  base. `PinnedBase::resolved` pins a merge base that the caller already
  resolved, with the repository errors of a lookup.
- [`src/sources.rs`](./src/sources.rs) and
  [`src/git_tree.rs`](./src/git_tree.rs) define `GitSources` and `GitTree`,
  the commit-pinned source reader and its `SourceTree` adapter.
  [`src/git_directories.rs`](./src/git_directories.rs) builds the child lists
  of `GitTree` from the commit index, and lists the paths that `children`
  leaves out on Windows. [`src/git_links.rs`](./src/git_links.rs) reads the
  targets of its links.
- [`src/extraction.rs`](./src/extraction.rs) defines `Extraction` and
  `CachedExtraction`, the on-demand commit extraction.
- [`src/cache.rs`](./src/cache.rs) and
  [`src/locations.rs`](./src/locations.rs) define `DiskCache`, the leased
  source and dependency caches and the `BundleCache` of the bundle kind, and
  `SystemLocations`, which selects their directory.
  [`src/cache_lock.rs`](./src/cache_lock.rs) holds the one lock-path mapping
  of every kind.
- [`src/bundle_store.rs`](./src/bundle_store.rs) defines `CachedBundles`, the
  `BundleStore` implementation, which checks the receipt digest before it
  encodes a recipe, and `settings_key`, the entry key of one set of bundle
  settings.
- [`src/bundle_cache_types.rs`](./src/bundle_cache_types.rs) defines
  `BundleCache`, with `compilation`, the receipt-only read that returns a
  `CompilationRead`, the streaming `BundleInput` and `RawEntry`, and the
  bounded receipt and inventory values. `DiskCache` implements `BundleCache` in the
  private [`src/bundle_cache.rs`](./src/bundle_cache.rs) module and its read,
  write, and maintenance modules.
- [`src/bundle_codec.rs`](./src/bundle_codec.rs) and its read and write
  modules encode the versioned header and the typed payload, stream the
  hashes, and check the file and request sizes. They write and decode only a
  `DurableRecipe`. The payload's `StoredGeneration` keeps an optional
  `ResolutionPlan` beside the restore fields. `Codec::encode` writes again
  without the plan when the file with it would not fit.
- [`src/bundle_inventory.rs`](./src/bundle_inventory.rs),
  [`src/bundle_storage.rs`](./src/bundle_storage.rs), and
  [`src/bundle_receipts.rs`](./src/bundle_receipts.rs) hold the confined IO,
  the bounded scans, and the durable receipts with their publication nonce and
  compilation digest.
- [`src/render_store.rs`](./src/render_store.rs) defines `RenderDisk`,
  `SegmentCache`, `CachedDocuments`, `DocumentBackend`, `WriteOutcome`, and
  `CAPACITY`, the render kind and its document backend. The private
  [`src/render_disk.rs`](./src/render_disk.rs) runs the one inventory.
  [`src/render_store_state.rs`](./src/render_store_state.rs) prepares the
  index from that inventory and handles entry and store faults.
  [`src/render_store_read.rs`](./src/render_store_read.rs) reads one position
  from the published snapshot before segment IO.
  [`src/render_store_index.rs`](./src/render_store_index.rs) adopts validated
  replacement positions in one snapshot while preserving keys that moved.
  [`src/render_store_write.rs`](./src/render_store_write.rs) publishes a built
  segment and adds its batch to the index with one snapshot copy.
- [`src/render_segment.rs`](./src/render_segment.rs) checks format 1 of a
  segment: the prefix, the bounded header, and the digests.
  [`src/render_segment_buffer.rs`](./src/render_segment_buffer.rs) defines
  `SegmentBuffer` and `BuiltSegment`, the fixed buffer in which a batch builds
  its segment, and the private
  [`src/render_segment_header.rs`](./src/render_segment_header.rs) writes the
  bounded header into it.
  [`src/render_sequence.rs`](./src/render_sequence.rs) advances the access
  counter.
- [`src/render_writer.rs`](./src/render_writer.rs) defines `DocumentWriter` and
  `WriterLimits`, the bounded key admission and the one writer.
  [`src/render_batch.rs`](./src/render_batch.rs) builds one batch inside its
  workspace. [`src/render_pending.rs`](./src/render_pending.rs) defines
  `StoreObserver`, `StoreWarning`, and `TraceStoreObserver`. The private
  [`src/render_admission.rs`](./src/render_admission.rs) holds the admission
  state that implements `WriteActivity`, and
  [`src/render_memory.rs`](./src/render_memory.rs) updates the `StoreMemory` of
  the state records.
- [`src/render_writer_control.rs`](./src/render_writer_control.rs) defines
  `Startup` and `DocumentWriter::prepared`, the paused writer start that
  prepares the identity and the index, and `DocumentWriter::activity` and
  `DocumentWriter::bind_readiness`.
- [`src/render_identity.rs`](./src/render_identity.rs) defines
  `NativeIdentity`, the native build identity that the writer prepares, and
  [`src/render_image.rs`](./src/render_image.rs) defines `ImageIdentity`,
  `ImageSource`, and `SystemImage`, its implementation.
- [`src/dependencies.rs`](./src/dependencies.rs) and
  [`src/dependency_types.rs`](./src/dependency_types.rs) define
  `Dependencies`, `DependencyTiers`, `Request`, and `Resolved`, the dependency
  tier selection.
- [`src/inputs.rs`](./src/inputs.rs) and
  [`src/working_inputs.rs`](./src/working_inputs.rs) define `InputReader` and
  `WorkingInputs`, the base and working dependency identities.
  [`src/input_selection.rs`](./src/input_selection.rs) selects the files of
  one side that count as dependency inputs.
- [`src/manager_plan.rs`](./src/manager_plan.rs) selects every locked install
  root among the configuration directory, the package roots, and their
  ancestors, and returns each root with its package manager. The other
  `manager_*.rs` files hold the per-manager rules.
  [`src/local_packages.rs`](./src/local_packages.rs) keeps the local paths of
  every manifest, with the rules of each manager that reads it, and of every
  lockfile that its folder reads.
  [`src/workspace_members.rs`](./src/workspace_members.rs) finds the
  workspaces that each Yarn project reads. The Bun checks are in
  [`src/bun_lockfile.rs`](./src/bun_lockfile.rs),
  [`src/bun_manifest.rs`](./src/bun_manifest.rs), and
  [`src/manager_bun.rs`](./src/manager_bun.rs), which keeps a base whose
  `bunfig.toml` names a security scanner out of tier two.
  [`src/install_bun.rs`](./src/install_bun.rs) runs each Bun install only in
  the root that `bun pm bin` names, after the `bunfig.toml` and `.npmrc` that
  Bun opens there match their checked bytes, and
  [`src/bun_environment.rs`](./src/bun_environment.rs) keeps the base
  environment files out of Bun's reach while Bun runs.
- [`src/commands.rs`](./src/commands.rs) defines `Commands`, `TimedCommands`,
  and `Command`, the bounded install supervisor and one manager invocation,
  whose `scripts` field selects the scripts mode of the install environment.
  [`src/commands/size_watch.rs`](./src/commands/size_watch.rs) checks the byte
  bound of a running install: a full count each second, and an early count when
  the free space of the volume falls by more than the last count left.
- [`src/node_executable.rs`](./src/node_executable.rs) defines `selected`,
  the Node value of the command, and `NodeExecutable` with its host type
  `SystemNodeExecutable`, which resolves that value through
  `mokly_platform::programs::resolve`.
  [`src/programs.rs`](./src/programs.rs) defines `command`, which finds the
  program of a probe or install request and builds its process command.
- [`src/lookup.rs`](./src/lookup.rs) and [`src/moves.rs`](./src/moves.rs)
  define `Lookup` and the move `Detector`.
- [`src/projection_index.rs`](./src/projection_index.rs),
  [`src/projection_detail.rs`](./src/projection_detail.rs),
  [`src/projection_workspace.rs`](./src/projection_workspace.rs), and
  [`src/projection_removed.rs`](./src/projection_removed.rs) hold the shared
  projections that Serve and static output call. Static projection reads
  retained base usage through `BeforeUsage`.
- [`src/error.rs`](./src/error.rs) defines `Error`, the typed failure of base
  preparation and its IO boundaries, and `Error::Base` records whether a
  tier-two install with lifecycle scripts off came before the failure.
  [`src/error/text.rs`](./src/error/text.rs) gives `Error::text` and the text
  of its internal error as a `MessageText` of `mokly-model`: the crate tag
  and Mokly's words are fixed parts, and each value is an input part. Their
  `Display` prints the joined text.

### Related Docs

- [Comparison](../../docs/protocol/mokly-comparison.md).
- [Comparison serving](../../docs/protocol/mokly-comparison-serving.md),
  [base and head capture](../../docs/protocol/mokly-comparison-capture.md), and
  [Changes serving](../../docs/protocol/mokly-changes-serving.md).
- [Base preparation](../../docs/protocol/mokly-base-preparation.md),
  [eager base preparation](../../docs/protocol/mokly-eager-base-preparation.md),
  [base cache](../../docs/protocol/mokly-base-cache.md),
  [render store](../../docs/protocol/mokly-render-store.md),
  [Serve edit plans](../../docs/protocol/mokly-sidecar-plans.md),
  [dependency installation](../../docs/protocol/mokly-base-dependencies.md),
  and [install processes](../../docs/protocol/mokly-base-install-processes.md).
- [Program lookup](../../docs/protocol/mokly-program-lookup.md).
- [Package selection](../../docs/protocol/mokly-comparison-packages.md).
- [CSS change attribution](../../docs/protocol/mokly-css-attribution.md) and
  [CSS token tracing](../../docs/protocol/mokly-css-token-tracing.md).
- [Moves](../../docs/protocol/mokly-moves.md) and
  [branch-point lookup](../../docs/protocol/mokly-branch-point-lookup.md).
- [Git runtime](../../docs/protocol/mokly-git.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
