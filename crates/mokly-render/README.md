# mokly-render

`mokly-render` connects the optional Node sidecar to Mokly's Rust catalogue,
CSS pipeline, and document graph. Depend on its `Runtime` factories for a
JavaScript or mixed catalogue. HTML composition stays in `mokly-html`.

## Responsibilities

- Bundle discovered JavaScript and install CSS Modules before evaluation.
- Supply typed definitions to the catalogue's Rust schema validator.
- Install the resolved handle table before rendering.
- Convert authenticated markers and logical usage drafts into core fragments.
- Share the bounded fragment cache across composed documents.
- Process consumer PostCSS in an explicit source and dependency context.
- Keep base extraction and dependency leases with the rendering services.

## What This Crate Does

`Runtime` implements `DefinitionProvider`, `GraphFactory`, and the
catalogue's `StorybookReader`. `Runtime::expand_storybook_roots` loads the
main files that select roots or supply story titles. It sends one `readStorybook`
request for each needed folder, with the source root and installation settings
of its side. It keeps the normalized entries for `describe` and the
whole-file digests and absent or unreadable candidates for watch and static verification.
It registers dependency directories for Changes when the main file selects
roots. If the main file selects roots, a loader failure gives
`config-invalid`. The CLI injects
its source readers, physical input reader, sidecar pool, worker scheduler, and
byte-bounded render cache. Construction starts no sidecar. Description is serialized across clones of one
runtime. Each attempt has fresh source and dependency snapshots. An HTML-only catalogue with no renderer has
no bundle, class-map exchange, description, or render request. With one graph,
the renderer of each part is bundled and inventoried even without JavaScript
entries. With several Vite folder graphs, the graph of each part bundles its
own copy of the stylesheet of the part's renderer, with its own setup, when a
screen, component, or story document of the part links that copy.
Consumer PostCSS can run without a JavaScript bundle.

Catalogue preparation resolves paths, variants, controls, schemas, props,
slots, and component elements in Rust. The adapter retains handles separately
from defining-module attribution. A stories file supplies one component with
an inferred schema and story variants. Its `argTypes` supply control hints.
The adapter preserves control and prop declaration order for the entry detail.
Non-data inference warnings use the final entry path. Props diagnostics carry
their detail separately from the module-and-export location, so Rust prints
one location before the diagnostic code. Bundle requests list the parts, each
with the renderer that `ResolvedModules::renderers` gives it, its resolved
repository-relative path, with the
effective Storybook folder of the part, and with its base folder. They give
each entry module and stories file its part, from which the sidecar takes
the Storybook folder of each stories file and, under the Vite adapter, the
setup of each file. The render environment leaves out the folders of a part,
which reach the keys through the folder graph, its setup digest, and the
selected preview of each entry. `ResolvedConfig::part_renderer` gives the
configured renderer of each part, and render input keys and stylesheet roots
use the name that the module graph gives it. PostCSS requests carry logical
stylesheet paths; the worker resolves their physical input on the chosen side.
Each stylesheet root carries the PostCSS module of its owner part, in the same
form as the renderer, and each PostCSS request names the module of its root.
`PostcssOwners` gives the module of each entry module, stories file, renderer,
and preview root, and of each CSS Module that no root reaches. The PostCSS
modules of all parts share the context of an attempt, and the sidecar keeps an
owned child process for each pair of context and module in that side's source
root. Runtime allocates context ids from one process-wide sequence.
A Serve head, at startup or after an edit, and a Serve base graph preparation
can start that child during their `bundle` request, under the
[prepared context rules](../../docs/protocol/mokly-sidecar-postcss-preparation.md#prepared-contexts).
A successful Serve head graph preparation ends its used context when its
attempt-local stylesheet store kept every record, under the
[used context rules](../../docs/protocol/mokly-sidecar-postcss.md#used-contexts).
A per-context request lock keeps the sidecar requests of one context one at a
time, and equal inputs make one request. The shared PostCSS cache lock covers
only lookups, inserts, and the dependency inventory. Round trips and read
inventories therefore never wait for each other, and the stylesheet roots of
one preparation overlap that work. A failed input keeps its diagnostic for the
rest of its context. A timeout or a crash after its retry also fails every
request of the context that already waits for its turn. The cache keeps a running byte charge, so
an insert charges one record instead of recounting the cache. A context
projects and hashes each of its private PostCSS inputs once, and its later
results reuse those late digests. Before it projects them, it hints the
projections of its modules without a digest at once. The base side passes on
the private repository names and the first repository candidate of each
dependency name, so a base tree that has no listing yet looks those up in one
batch; an ordinary repository module keeps its own lookup.
Mokly's own CSS transforms stay in the Rust core.
Relative reads and automatic Tailwind scans therefore use the historical
extraction for a base render. Its `NODE_PATH` contains the selected dependency
directories before inherited values for package resolvers that read `NODE_PATH`. Disposal kills and reaps only that context.

The graph installs every definition binding and uses `MemoFragments` for
screens, components, stories, and pages. A fragment key uses the render input
key of the handle's entry module: its module closure, the closure of the
renderer of its part or of its Storybook preview, the class maps, bindings, and resolution files of
that closure, and the bundle environment. The bundle environment names each
path below the working repository root by its POSIX path relative to that
root, and the root itself as `.`. It names each path below the cache namespace
of a `BaseSide` as `cache:` and the path below that namespace. Two checkouts of
one commit with equal installations therefore get equal render input keys. Any
other absolute path stays unchanged, and a `tracing` warning lists it. A module
that no closure can key uses the whole-bundle key. It holds the side, all module
and resolution records, and the program digest, without the checkout folder. The
bundle fingerprint of the generation, binding table, and class maps is an input
of the live generation. It is also the whole-bundle key of a compile without a
program digest, such as each Vite compile. Requests add effective entry
identity, handle, props, saved slots, view axes, and ignore scope. HTML slot content stays in the
core and enters authenticated placeholders with their reported scope. A private
adapter-output placement keeps renderer wrappers outside a component's root.
The graph's `render_props` method serves temporary previews through this path.
It validates complete props and control bounds before rendering and leaves saved
documents intact. Returned instance props pass the Rust schema validator.
Serve supplies one source snapshot to catalogue parsing and graph preparation.
Bundle reuse compares the actual module digests that the sidecar reports.
The private JavaScript generation exposes those digests so static builds can
verify their captured inputs against the bundled bytes.
HTML edits reuse bundle definitions. CSS text changes reuse JavaScript when
class maps remain equal. A changed map uses a separate evaluated lifetime.
Graph leases retain old maps, bindings, and used PostCSS contexts until the final
request releases them. The one exception is a Serve head context that its
successful graph preparation already ended. Final drops enqueue epoch-specific pool release and
cache cleanup without waiting for worker requests or the PostCSS cache lock.
The graph adapter delivers modules marked `importedAsset` with their captured
digests. It selects the importing module by sorted logical path. The selected
side's source reader supplies the confined file identity and any source alias.
Failed candidates release their own contexts. Bundle metadata stamps include
resolved React manifests, ancestor package and tsconfig candidates, the
original preview selection of each Storybook folder, and file membership in
consumed-module directories. A stamp for a framework fallback also includes
the direct Storybook renderer lookup's manifest candidates. Each absent preview
candidate must stay absent and the selected candidate must resolve to the same real file,
and it reads the digest of the selected preview through that file.
A Vite stamp also includes the directory that each candidate Storybook folder
selected, or its absence, and that selection must stay the same. The check
finds the real directory in the source tree, as the sidecar does, and not the
written name that a projection keeps for a package. Serve
watches each candidate folder and each link on the way to its directory. It
uses a record again only while each of these links keeps its written target.
A stamp keeps the logical name of each installed module. With physical watch
mapping on, each delivery, also a reused bundle, maps the resolution files and
the consumed-module directories to their current physical paths, by the same
rules as the stylesheet paths below. `resolution_roots` of the
`JavaScriptGeneration` then names the dependency folder that admits each path,
and `resolution_targets` gives the real path of each one at that delivery. A
stamp reads a consumed-module path that holds no directory as a directory
without files.
Bundle reuse also reads the captured reuse evidence of the compiled recipe
again through the injected `PhysicalInputs` reader, outside the side tree. A
read error rejects reuse, also for a recorded absence. Incomplete evidence
never permits reuse, with one exception in the Serve edit capture mode: a
retained state with a toolchain identity whose evidence holds the
`uncaptured` marker is reused while its module digests and metadata stamps
stay current. Its evidence can also hold the private folder files of the
[package folder reuse rules](../../docs/protocol/mokly-sidecar-folder-reuse.md)
and the link targets of the preview selection.
The same reader checks them again, and one failed check rejects the reuse. A
link entry whose target is its own path matches while the link reaches a folder
or nothing. A
captured state is tried before a marked one.
Each core `bundle` request runs in a `catalogue.bundle` span, which records the
`cache` outcome that the pool sets on the result. The request carries the
`capture` mode of the runtime: `full` by default, and `serveEdit` for each
Serve head preparation after the first published state. A `BundleEpoch` owns
the lifetime epoch of each result from its return. The core registers a weak
lookup by generation ID after it installs the class maps. Each state of that
generation shares the `BundleLease` that owns the epoch and the installed
class-map digest. A refreshed description can end while an older catalogue
keeps the lease and its class maps. When the core serves a
retained evaluated state without a `bundle` request in the `full` mode, it
sends the pool the served-generation notice with the id and the epoch of that
state. The pool can then store that compilation in the bundle cache. Only that
direct return of a retained state sends the notice. The `serveEdit` mode sends
no notice. The head runtime of Serve also keeps the plan records of the
[Serve edit plan rules](../../docs/protocol/mokly-sidecar-plans.md). It keeps
a record from a `full` result, and it sends the plan of a current record with
each `serveEdit` request.
The head runtime of Serve also keeps one weak reference to its latest render
input keys. The runtime copies of all its attempts share it. A `full` head
preparation, such as the first one or its recheck, calls
`RenderKeys::build_unseeded_with_workers`. It calculates every key, leaves the
fact cell of those keys empty, and stores the keys in the reference. Their
generation seeds that cell through `RenderGeneration::prepare_render_reuse`
after its Changes complete as Ready or Unavailable. A `serveEdit` preparation
passes the referenced keys to `RenderKeys::build_reusing_with_workers` while
their generation lives, so the build copies only the keys whose inputs stayed
equal. When their seed has not finished, the build calculates every key and
keeps its own facts without waiting. Base runtimes, static builds, and publish
have no reference, and their keys keep no reuse facts and no fact cell. The
reference keeps no generation alive, and a seed never changes it. After the
earlier generation goes, the next preparation calculates every key.
The pool restores compatible code before evaluation-only bundles across slots
and recycling. It gives each loaded lifetime an epoch. A stale process replays
maps, describe, and bindings before rendering. Metadata invalidation still recomputes class maps before reusing
an equivalent generation.
Stylesheet reuse checks source digests, opaque asset digests and resolved
identities, plugin dependency digests, directory-glob membership, and the
captured results of its compilation. Empty directory recipes observe later
additions.
Each stylesheet root compiles through its own recording tree, resolver, and
compiler, so roots that compile in parallel never share captured results.
Class-map preparation compiles cold plain-CSS roots in bounded parallel chunks
when both stylesheet stores are empty and no head store is live. The batch
needs at least two roots and two available workers. Each root must have a
unique key. The worker count is the smallest of the available parallelism,
four, and the root count. Other cases use serial preparation. The renderer
or preview closure that later roots exclude compiles first. A cold
plain-CSS attempt compiles it on a fork and applies its dependency usage at
once. The attempt keeps each compilation outside the stores if it fits
within the remaining byte budget. Serial preparation commits each kept
compilation. It recompiles a closure root if its first compilation exceeded
the remaining budget. The parallel batch compiles the root on a worker and
releases the kept compilation when it commits the result. Maps, records,
observations, watch inputs, and dependency usage follow root order. A failed
chunk can finish up to three later roots. Preparation discards their dependency
usage and records.
The recording tree keeps each read, digest, unretained digest, and projection
of the core CSS compiler, its resolver, and the nested-import check of
PostCSS. A read keeps the digest of the returned bytes, so a `package.json`
read covers every field of that file. A projection keeps the returned node. A
read or a projection that finds nothing keeps that absence. The tree also keeps
the physical path of each stylesheet that the compiler or the nested-import
check compares with the delivered stylesheets of earlier roots. Projections
include resolver candidates that find no file, each path part that the
confinement walk checks, and the alias check of each source and asset. The
stamp checks each captured result again before reuse. A changed package entry
or an earlier candidate that appears therefore prevents reuse. Delivery
replays the captured read results beside the PostCSS read evidence. The
capture adds digests and nodes, not file bytes. The store charges them under
its existing bound.
Serve watches each captured path as an exact input, including resolution
files and absent candidates, within the
[watch denial rules](../../docs/protocol/mokly-watch.md#denial-rules). An
edit to only a package's `style` or `exports` entry therefore starts a
rebuild, which compiles each affected stylesheet again. A record keeps these
paths as logical paths. Physical watch mapping is off by default.
`Runtime::with_stylesheet_watching` turns it on for a runtime without a
`BaseSide`, and Serve calls it for its working side. In that runtime, each
delivery, also a cache hit, maps the logical paths to their current lexical,
physical, and canonical paths. Each dependency candidate also carries the
folder that admits it: the selected dependency root, or the first
`node_modules` directory of its repository path. Mapping keeps a candidate
only inside the repository or inside that folder. A failed projection or
physical lookup skips only its candidate. A cancellation still fails the
delivery. Every other runtime, such as one for a static build or a base
preparation, maps no watch paths.
A failed compile of a stylesheet has no delivery. When `CssError::repairable`
says that a file can repair the failure, `CapturingCompiler` maps the captured
paths into the `CompileLookups` of a `CssError::Repairable`, with the read states
of the preparation. A failed PostCSS request adds the files that the sidecar
gave, also when the memo repeats its failure, and so does a failed Vite transform. A failed bundle, and a bundle that
a later step rejects, give the same `CompileLookups` through
`RenderError::Repairable`. Serve watches them under the
[rebuild rule](../../docs/protocol/mokly-watch-runtime.md#rebuilds).
PostCSS read evidence retains observed whole-file and byte-range digests for
one generation beside late baselines. Cache hits replay the validated result
that belongs to their generation.
Both cache layers replay the original evidence to static admission. Private
PostCSS inputs remain separate from plugin privacy and catalogue membership.
They include the selected modules and the mapped reads that no plugin declares.
They also include the absent module candidates of the PostCSS child. The stamp
of a context keeps each candidate as a path that reaches no file, also when a
file appeared before the stamp. Each delivery adds the candidates to its watch paths.
Base witnesses compare with pinned Git bytes through the shared admission
observer. They never enter the head path ledger.
Conflicting versions cannot seed cross-generation stylesheet reuse.
Range digests never replace the whole-file cache stamp. Range admission checks
one stream per path and keeps the original observations through cache hits.
File-object stamps invalidate same-byte replacements. Base identity checks
retain the extracted-file identity beside the pinned Git content proof.
The shared and attempt-local stylesheet stores each have a 64 MiB byte limit
by default. A cold attempt uses the same limit for its kept closure
compilations. The stores share record storage. Oversized results return
without cache retention.
Each record keeps the read evidence of its own inputs. The private PostCSS
evidence of a context is kept once. When a later result of the context carries
more private evidence, its entry links to the earlier entry and keeps only the
added versions. Each entry has its own stamp and is charged once. An attempt
checks the stamp of each entry once and replays its observations once.
When the shared store removes records under its bound, or keeps a record in
its attempt because its evidence disagreed, it keeps the key and the reason.
The `css.bundle` span of the next bundle for that key records the reason.
Each graph factory captures source and dependency reads in a fresh snapshot.
When the render cache has evicted stylesheet text, `mokly-graph` serves it
from the
[kept stylesheet text](../../docs/protocol/mokly-imported-styles-assets.md#kept-stylesheet-text)
of its generation. Only a stylesheet outside that kept text rebuilds from that
generation's captured parsed inputs.
Opaque asset records contain metadata only. Delivery verifies a source stream
against the generation's digest; assets never enter the stylesheet byte cache.
Asset streams use the same selected dependency reader as CSS compilation,
including configured package roots and historical installations. Authored
public-resource reads retain their separate source confinement checks.
Secondary package roots retain their virtual dependency parent even when the
primary installation is absent. CSS and asset confinement can traverse these
logical paths without requiring an unused root `node_modules` directory.
Module stylesheet discovery uses an explicit stack and retains import order
when it crosses shared dependencies or cycles.
Definitions from the same module share one stylesheet root. A generation-wide
reachability index excludes module branches that cannot contribute CSS.

A stylesheet record key holds the stylesheet root, the configuration input,
the resolved module paths, and the module resolution settings. It holds the
physical paths of the selected dependency roots and of the repository roots
of its side. It also holds the effective CSS resolver settings. These include
the configuration directory, aliases, dependency aliases, conditions, main
fields, logical dependency roots, extensions, and ordered source package
layouts. A PostCSS record comes from a configuration with a PostCSS module.
The key of a PostCSS or Vite record also holds the physical source root of
its side, so only a preparation on that root can reuse it. A plain CSS record
comes from a configuration without a PostCSS module or the Vite adapter.
Its key omits that root. Its stamp names each read, candidate probe, and
absence that selected its inputs by logical path.

`Runtime::for_base` gives each base runtime its own stylesheet store and a
weak read-only reference to the stylesheet store of the original head
runtime. An original head lends its store whether or not it maps watch
paths. A base runtime that `for_base` makes from another base runtime keeps
that reference, also when it is empty or expired, so a base never reads the
store of another base. A runtime that `Runtime::new` builds with a
`BaseSide` has an empty reference, so it finds no head candidate. The
reference does not keep the head store alive. A base lookup checks its
attempt-local store, the shared store of the base runtime, and then the head
store. The base keeps no index of head records. A head candidate must pass
the same stamp and context-entry checks as a candidate of the base store, in
the base side tree. Delivery then replays its observations into the base
tree in the same way as for a record of the base. A hit keeps the same
immutable `Arc<Record>` in the attempt-local store, so it shares the storage
of the head record. That store charges the record under its own bound. The
shared store of the base runtime keeps only the records that the base
compiles. The base never writes to the head store, so it never inserts,
evicts, or rejects a record there. Its misses and rejections stay in its own
stores. When the head store is gone, the base finds no head candidate. A
base never finds a head PostCSS record, because the key of each base PostCSS
record holds the source root of the base extraction. It keeps its own
PostCSS contexts, processes, and bundle states. A hit makes no `css.bundle`
span. Each real bundle keeps its span. A candidate that fails its checks,
from either store, gives the miss reason `stamp-mismatch`. A miss without a
candidate reports the reason that the shared store of the base runtime keeps
for the key.

`BaseSide` takes the shared source lease and the complete dependency selection
from `mokly-compare`. The base source reader holds the same lease. Bundle
requests use that extraction, its selected dependencies,
and all repository mappings. `BaseSide` also carries `working_root`, the
working repository root, so both sides name their paths from the same root. Its
optional `cache_namespace` is the repository's directory in the base cache,
which holds the base leases. A caller with base files outside that cache passes
`None`, and those paths enter the keys as absolute paths.
Configuration ancestor dependency directories
retain Node's lookup order on each side, for JavaScript and CSS. The runtime
records the directories actually used by head JavaScript, CSS, and PostCSS
package loads for base fallback checks. Repository-relative importer directories,
including package-manager links into a root store, map through the selected
dependency repository. Only directories outside that mapping need lookup fallback. Nested dependency
JavaScript and CSS keep the same logical paths on both sides. Compiled recipes
retain that usage across worker restoration and evaluation reuse. Selected
logical roots take precedence over source-root names in nested CSS exclusion
checks.
Tracked base files beneath `node_modules` supply their Git bytes and keep
their dependency classification. Installation lookup metadata uses private
names so tracked directories cannot hide installed package membership.
Each sidecar worker keeps one source working directory. Head and base module
evaluation and render callbacks use their own files through `process.cwd()`.
Core fragment spans include JavaScript calls and their transport and queue
waits. Sidecar render spans measure work inside each process.
Both sides forward identical trusted style records into the composed tree
and comparison.
Both sides use the current package version and
the same document composition code.

The fragment adapter transfers typed registry rule ownership to HTML assembly
without splitting the delivered CSS text or changing its style-block grouping.

## Quick Start

The composition root builds one `Runtime` with the shared render cache and
consumes it through both factory traits. See the
[`mokly-graph` construction example](../mokly-graph/README.md#quick-start)
to create the cache:

```rust
use std::sync::Arc;

use mokly_catalogue::definition_provider::DefinitionProvider;
use mokly_graph::cache::RenderCache;
use mokly_graph::types::GraphFactory;
use mokly_graph::workers::RenderWorkers;
use mokly_render::physical_inputs::SystemPhysicalInputs;
use mokly_render::runtime::Runtime;
use mokly_sidecar::pool::SidecarPool;
use mokly_source_interface::tree::SourceTree;

fn services(
    tree: Arc<dyn SourceTree>,
    pool: Arc<dyn SidecarPool>,
    cache: Arc<dyn RenderCache>,
    workers: Arc<dyn RenderWorkers>,
    version: String,
) -> (Arc<dyn DefinitionProvider>, Arc<dyn GraphFactory>) {
    let runtime = Arc::new(Runtime::new(
        tree.clone(),
        tree,
        Arc::new(SystemPhysicalInputs),
        pool,
        cache,
        workers,
        version,
        None,
    ));
    (runtime.clone(), runtime)
}
```

Inject the runtime as both `Builder.definitions` and the CLI's
`CatalogueBuild.graphs`. The binary owns pool shutdown. Serve uses the same
factories for initial preparation, manual rebuilds, and authenticated
temporary prop renders. Build the packages before the real-process tests:

```bash
npm run build
cargo test -p mokly-render
```

## Development

```bash
cargo clippy -p mokly-render --all-targets -- -D warnings
```

Unit tests mock runtime boundaries with unimock. Integration tests copy the
fixture consumer to an isolated directory and start the real sidecar. They
check call order and outputs without elapsed-time assertions. The JavaScript
rebuild test retains both generations on one pool. It renders an uncached old
view after the edit and counts real process starts and hello calls.

### Key Code

- [`src/runtime.rs`](./src/runtime.rs) defines `Runtime`, which implements
  `DefinitionProvider` and `GraphFactory` over the injected source readers,
  physical input reader, sidecar pool, workers, and render cache. Its
  `bundle_capture` field holds the `BundleCapture` of each core `bundle`
  request: `Full` by default, and `ServeEdit` when Serve prepares its head
  after the first published state. Its `end_service` field marks each core
  `bundle` request, which then asks the sidecar to end its idle esbuild
  service, as the
  [idle service end rules](../../docs/protocol/mokly-sidecar-kept-context.md#idle-service-end)
  say. Build and publish set it, and Serve leaves it off.
  `Runtime::with_serve_edit_plans` gives the head runtime of Serve its plan record owner and the shared weak
  reference to its latest render input keys. A base runtime never gets
  either. `Runtime::with_stylesheet_watching` turns on physical watch
  mapping of stylesheet and module inputs for a runtime without a `BaseSide`. Serve calls it for its working
  side. `Runtime::with_document_store` gives Serve its render store.
- [`src/runtime_base.rs`](./src/runtime_base.rs) defines `Runtime::for_base`,
  which builds the runtime of one base preparation. It shares the services
  and the style memo of the head runtime, and it keeps the `end_service` mark
  of the head runtime. It starts its own stores and keeps
  watch mapping off. Its `from_serve_head` field records
  whether a Serve head made it. The `head_styles` field marks the
  origin. It is `None` in an original head. In a base, it holds a weak
  read-only reference to the stylesheet store of the original head, also
  when that reference is empty or expired.
  It shares the render store in Serve. In every command, a base runtime has
  its own handle on the render cache. The base reuses head renders under equal
  keys when its files equal the repository files that Node loaded for them, and
  the head never reads a render that the base made.
- [`src/context_retention.rs`](./src/context_retention.rs) keeps the weak
  registry of Serve head PostCSS contexts in `Runtime`. `Runtime::serve_head`
  identifies a Serve head runtime, at startup and after edits.
  `Runtime::serve_base` identifies a base runtime with base leases that a
  Serve head made. A head runtime never passes it, because it has no
  `head_styles` reference.
  `Runtime::track_head_context` registers a context without holding it.
  `Runtime::older_used_head_context` finds another used, live context with the
  same stylesheet settings.
- [`src/persistent_identity.rs`](./src/persistent_identity.rs) gives the
  JavaScript part of a render store identity: the toolchain identity and the
  metadata identity of a compilation with captured and durable reuse evidence,
  or none.
- [`src/bundle_inputs.rs`](./src/bundle_inputs.rs) prepares the bundle request,
  with the renderer, the Storybook folder, and the base folder of each part,
  and uses the resolved render settings and the roots of every part for the
  bundle settings key.
  It also supplies the identity of preloaded Storybook main data for
  [`src/bundle.rs`](./src/bundle.rs) to use when reusing evaluated definitions.
- [`src/edit_plans.rs`](./src/edit_plans.rs) defines `Records`, the plan
  record owner of a Serve head, and `Record`, which pairs a `ResolutionPlan`
  with the `ReuseEvidence` of its compilation. `Records` keeps each record by
  the resolution settings of its request: the bundle settings without the
  entry files, the stories files, the parts, the part of each file, and the
  evaluation digest.
  `Records::insert` keeps only captured and durable evidence, replaces the
  record of equal resolution settings, and removes the oldest records to keep
  the serialized total within `RECORD_BYTES`. A record that it cannot keep
  leaves the older record in place.
- [`src/physical_inputs.rs`](./src/physical_inputs.rs) defines
  `PhysicalInputs`, the reader that checks the captured reuse evidence of a
  compiled recipe outside the side tree, and `SystemPhysicalInputs`, its
  filesystem implementation. Its `current` check rejects marked evidence and
  compares whole directories. It does not read the `durable` flag of the
  evidence. Its `matches_candidates` method defaults to the whole comparison
  for readers without a candidate implementation.
- [`src/physical_entries.rs`](./src/physical_entries.rs) reads the kind and the
  link target of a directory member. Its `spellings_match` checks the entries
  that share a name with a part of an import path, under the
  [path evidence rules](../../docs/protocol/mokly-sidecar-path-evidence.md).
- [`src/plan_inputs.rs`](./src/plan_inputs.rs) holds `edit`, the plan
  of a Serve edit, when its check in `current` passes. The check selects
  candidate comparisons for the recorded directories that have candidate
  names, under the
  [candidate name rules](../../docs/protocol/mokly-sidecar-plans.md#candidate-names).
  Other observations keep the whole comparison. It checks the record on up to
  four scoped threads, and every thread stops after the first mismatch or read
  error.
- [`src/plan_directory.rs`](./src/plan_directory.rs) holds `matches`, the
  streaming candidate comparison that `SystemPhysicalInputs` uses. It checks
  each current entry and link before filtering unrelated ASCII names. It
  compares the saved candidate entries and the canonical directory path.
- [`src/side.rs`](./src/side.rs) defines `BaseSide`, the leased base
  extraction and dependency selection of a historical render. Its
  `source_package_maps` returns the authored layouts followed by the working
  layouts. It omits empty maps. It also omits a working entry when the base has
  the same entry or sets `false` for that package.
- [`src/dependency_usage.rs`](./src/dependency_usage.rs) defines
  `DependencyUsage`, which records the dependency directories that renders
  read, and the repository files that the base read through a link of the
  install. `Runtime::used_directories` adds the directories that `main.*` used to
  select the sources of one configuration.
- [`src/error.rs`](./src/error.rs) defines `RenderError`, which keeps the
  source of each subsystem failure. `RenderError::diagnostic` in
  [`src/failures.rs`](./src/failures.rs) gives the catalogued text of an expected
  failure, and takes the text of a stylesheet failure from
  `CssError::diagnostic`. The describe step and the graph step keep the
  stylesheet failure beside that text, so Serve can read its `CompileLookups`.
  `RenderError::Repairable` adds `CompileLookups` to another failure and keeps
  its text. `RenderError::lookups` finds them in both forms, and
  `RenderError::sidecar_lookups` finds the files that a failed sidecar request
  gave. `RenderError::Renderer` is the
  `bundle-failed` failure of a renderer copy that a document links and that did
  not compile in its folder graph.
- [`src/graph.rs`](./src/graph.rs) resolves bindings before both sides use the
  same composition path and initializes their `DeliveryInputs` metadata.
  It gives the graph and fragment provider the cache handle of their side.
  It gives `Fragments` the source root of its side. A base graph therefore
  records nothing as head, even when the generation ids are equal.
  `JavaScriptGraph::graph` builds each graph on the `StylesheetAttempt` of
  its attempt, also for a catalogue without JavaScript. After a successful
  `graph.prepare` of a Serve head, `JavaScriptGraph::prepare` calls
  `StylesheetAttempt::retire_used`.
- [`src/imported_assets.rs`](./src/imported_assets.rs) selects the asset source,
  digest, and importer for each flagged module.
- [`src/render_keys.rs`](./src/render_keys.rs) builds the render input keys of
  each graph. With the Serve head reference, it calls
  `RenderKeys::build_unseeded_with_workers` in the `Full` mode and passes the
  live earlier keys to `RenderKeys::build_reusing_with_workers` in the
  `ServeEdit` mode. Without the reference, it calls
  `RenderKeys::build_with_workers`, which keeps no facts.
- [`src/fragments.rs`](./src/fragments.rs) defines `Fragments`, the fragment
  adapter over the pool. It passes a story render failure to the composer as
  a fragment result. Its `record_served` passes a store-served request to
  `SidecarPool::record_served_render`.
  [`src/render_call.rs`](./src/render_call.rs) builds the wire call once, for a
  render and for a record.
- [`src/bundle.rs`](./src/bundle.rs) bundles only changed JavaScript and
  isolates class maps across retained graphs. When the pool reports a prior
  description and the runtime has no live lease for the generation, it
  requests a bundle keyed by the final class-map digest if the first request
  lacked that digest. It sends the served-generation notice only at its
  direct return of a retained state. Its `BundleState`
  shares the reuse evidence of the actual result through an `Arc` and keeps
  its toolchain identity. It reuses compiled generations across changes to
  the normalized Storybook entries and sends a fresh `describe` when those
  entries change. It tries retained states with captured evidence
  first, and it admits a marked state only in the `ServeEdit` mode. In a
  `Full` attempt of an original head runtime with Serve edit plans, it adds a
  `PostcssPreparation` to the first `bundle` request without a stale-root
  check. A `ServeEdit` attempt still requires `stale_postcss` to find a stale
  PostCSS root. Both require an unused context and no older used head context
  with the same settings, as `Runtime::older_used_head_context` checks. The
  second request of an evaluation change carries none. The preparation names
  each distinct PostCSS module of the parts. `record_usage` of
  [`src/bundle_attempt.rs`](./src/bundle_attempt.rs) adds each
  `unmappedDependencyDirectories` entry of a result to the side's
  `DependencyUsage`, also the directories that the framework fallback of
  `@storybook/react` reports.
- [`src/bundle_styles.rs`](./src/bundle_styles.rs) prepares the CSS Modules
  class maps of a bundle before `describe`. Its `ModuleGraph` skips a CSS Module
  that modules import only for a value. Under the Vite adapter, it also
  adds the reported inputs of the Vite transforms to the render keys. With
  several Storybook folders, `BundleStyles` keeps the class maps, the named
  bindings, and the inputs of each folder graph apart, and `folder_maps` gives
  them to `cssModules`. For a stylesheet root of a folder graph other than a
  preview, it keeps only the setup inputs. The delivered CSS of that root
  already covers the files that its transform reports as dependencies, in the
  keys of the documents that link it.
  `local_input_digest` covers the configured and declared stylesheet roots.
  [`src/declarations.rs`](./src/declarations.rs) checks the stylesheets that
  each component declares and resolves each from the base folder of the
  component's part.
- [`src/bundle_style_roots.rs`](./src/bundle_style_roots.rs) holds
  `prepare_roots`, which excludes from each later root the stylesheets that a
  renderer or the selected preview already delivers. It reads each such
  closure with `ClassMapCompiler::closure_bundle` and makes the
  `DeliveryRecord` of `mokly-css` from it, so a plain stylesheet drops under
  each path of its physical file, and a CSS Module only under the path of its
  class map. An entry module or stories file root leaves out the closure of the
  renderer of its own part, and a preview root only the files that the
  closures of the renderers of all parts with its Storybook folder hold. With
  several folder graphs, it reads the renderer, preview, and entry roots from
  the module graph of their own graph, gives each root its folder, and leaves
  out the closures of that graph. Each renderer copy that the stylesheet list
  selects is a root of its graph. Each copy of a renderer module after the
  first gets `ViteStylesheetFolder::PrefixedRenderer` with the name of its
  graph and the `ViteRouteSetup` that the name gives: the Storybook folder, or
  the base folder of an app setup, whose name is `./` and that folder.
  `mokly-css` writes the route that names that setup. A `ModuleRoot` holds the
  path of a root and the graph name where its scan starts, which differ for an
  entry behind a symbolic link.
- [`src/renderer_copies.rs`](./src/renderer_copies.rs) selects the renderer
  stylesheets. `RendererRoots` holds the renderer roots of a generation and
  the renderers whose closures the other roots leave out, by their graph names.
  A copy that a document links and that did not compile fails with
  `RenderError::Renderer`. The roots are each renderer once
  with one graph, and under folder graphs the copy of each part whose
  renderer stylesheet a document links, in the graph of the part's setup: the
  graph of its Storybook folder, or else the graph of the app setup of its
  base folder. `links` gives `mokly-graph` the `RendererLinks`
  that select the renderer stylesheets of each document, and `linked_parts`
  gives the parts with a screen, a component, or a story.
  [`src/module_styles.rs`](./src/module_styles.rs) prepares the module roots of
  a generation with both.
- [`src/graph_names.rs`](./src/graph_names.rs) defines `GraphNames`, which
  finds the graph of each part and the name that a module graph gives a
  configured renderer. A renderer without a name has no stylesheet copy.
- [`src/sources_physical.rs`](./src/sources_physical.rs) gives `SideTree` the
  physical path of a dependency file, in its logical form inside an
  installation, while its projection keeps the path that the caller asked for.
- [`src/sources_links.rs`](./src/sources_links.rs) follows the links of a path
  of the base side, which can lead from the commit to the installation and back.
  Each committed link has its target from the commit, not from the working tree.
- [`src/vite_folder_graphs.rs`](./src/vite_folder_graphs.rs) turns the folder
  graphs of a Vite result into the `JavaScriptFolderGraph` render inputs of
  `mokly-catalogue`. Each Vite folder graph gives its entries their import
  closure, stylesheet order, CSS Module bindings, and render input keys, and
  the `FolderRenderer` state of each renderer that it defers. A render input
  key of the graph holds the closure of the renderer of its part only when
  that renderer is ready in the graph. `include_styles` adds the
  stylesheet inputs and the class map digests of each folder.
  `react_entries` lists the modules that export a screen or a component.
- [`src/bundle_attempt.rs`](./src/bundle_attempt.rs) sends each core `bundle`
  request with the `capture` mode and the `end_service` mark of the runtime
  and its optional
  `PostcssPreparation` in its `catalogue.bundle` span, gives each result's
  lifetime epoch to a `BundleEpoch`, and sends the served-generation notice
  after a core reuse, only in the `Full` mode.
  Before a `ServeEdit` request of a head runtime, it runs the plan check on
  the record of the request's resolution settings, and it sends the plan when
  the check passes. It offers each `Full` result with a plan and a toolchain
  identity to `Records`. Its `stamp` records the original preview selection
  of each folder, and the `storybookSetups` probes of a Vite recipe.
  `selected_previews` and `story_previews` use the compiler's graph name for
  render keys, class maps, stylesheet roots, and stylesheet links. A selected
  preview without a graph name gives its stories the whole-bundle render key.
- [`src/leases.rs`](./src/leases.rs) defines the graph-owned leases.
  `BundleLeases` finds the installed class-map digest and shared lease of
  each live generation.
  `ContextLease::prepare` reserves the one preparation of the PostCSS context
  of an attempt, which names each distinct module once. `ContextLease::begin_use` marks each real stylesheet request,
  and `ContextLease::used_live` reports a used context whose child has not
  ended. `FinishPreparation`, which `JavaScriptGraph::prepare` in
  [`src/graph.rs`](./src/graph.rs) holds, ends an unused preparation when graph
  preparation ends. `ContextLease::retire` ends a used context that no later
  compile can reach. Any other used context keeps the lease of its graph. A
  context releases its child once, at the first of these ends or its final drop.
- [`src/render_environment.rs`](./src/render_environment.rs) derives the inputs
  that every render input key of one side shares, and names their paths
  without the checkout folder.
- [`src/program_digest.rs`](./src/program_digest.rs) digests the compiled code
  and the captured resolver files for the whole-bundle key, with logical names
  in place of the side's folders. It returns none without complete evidence, and
  for a program that can read its folder.
- [`src/transport_values.rs`](./src/transport_values.rs) maps typed sidecar
  props, controls, owners, and source coordinates into catalogue records.
- [`src/definition_input.rs`](./src/definition_input.rs) maps the sidecar's
  parent handle and the variant export names to story render sources.
- [`src/postcss.rs`](./src/postcss.rs) runs consumer PostCSS in an explicit
  side-specific context before scoping. `result_key` in
  [`src/postcss_cache.rs`](./src/postcss_cache.rs) builds the key of each
  result and of its failure memo from the context and a digest of the whole
  sidecar request, so the module of the root keys the result. A module that
  fails to load names the `postcss` setting of the first part with that
  module. [`src/postcss_imports.rs`](./src/postcss_imports.rs) gives the
  plugins the source path of each import that the workspace source rule maps.
- [`src/postcss_root.rs`](./src/postcss_root.rs) defines `RootPostCss`, the
  PostCSS transform of one stylesheet root. `PostCss::for_root` makes it. The
  `RootLookups` of [`src/postcss_lookups.rs`](./src/postcss_lookups.rs) gives a
  failed root the files that its plugins read, reported, or did not find, and the
  reported folders. It keeps the evidence of each good result, without the CSS,
  until the compile of the root ends, because the cache can drop its record before
  that. When the kept evidence is larger than the limit of the cache, the root keeps
  the names of the files and folders, and the digests of the reads, instead.
  [`src/postcss_replaced.rs`](./src/postcss_replaced.rs) compares these reads with the
  files after a failure, because a file can change between the read and the failure. [`src/postcss_folders.rs`](./src/postcss_folders.rs) defines `Report`,
  which maps a reported folder to its watches, for a good and for a failed result.
- [`src/postcss_owners.rs`](./src/postcss_owners.rs) defines `PostcssOwners`,
  the PostCSS module of the owner part of each module stylesheet root of a
  generation. The graph name of a renderer or a preview is the key of its
  module. The configured path of a renderer decides its owner part, and so does
  the configured Storybook folder of a preview with a logical dependency name. A
  CSS Module that no root reaches takes the owner part rule with every part as a
  linking part.
- [`src/stylesheets.rs`](./src/stylesheets.rs) lists the stylesheet roots of a
  module graph. Its `attempt` builds the stylesheet compiler of one side, the
  key of its records, and the `ContextLease` of the PostCSS context that the
  compiler shares. It registers that context with
  `Runtime::track_head_context` and returns both as a `StylesheetAttempt`.
  `StylesheetAttempt::retire_used` retires a used context when the compiler
  kept every record. `attempt` passes the head store reference of the runtime
  to `CachedStylesheets::with_head`. Only a base runtime has one.
  Under the Vite adapter, `attempt` builds a `ViteRootCompiler` without
  consumer PostCSS.
- [`src/stylesheet_resolution.rs`](./src/stylesheet_resolution.rs) maps the
  side's module resolution settings, with its ordered source package layouts,
  to the stylesheet compiler.
- [`src/stylesheet_cache.rs`](./src/stylesheet_cache.rs) defines
  `CachedStylesheets`, which serves one attempt's stylesheet bundles from its
  attempt-local store, the shared store of its runtime, and, in a base
  runtime, the head store that `CachedStylesheets::with_head` adds as the
  last read-only source. On a serial cache miss, it can commit a kept closure
  compilation. It times each real bundle as `css.bundle` with its miss reason.
- [`src/stylesheet_preparation.rs`](./src/stylesheet_preparation.rs)
  implements the `StylesheetPreparation` trait of
  [`src/stylesheet_compiler.rs`](./src/stylesheet_compiler.rs) for
  `CachedStylesheets`. Its `stale_postcss` checks the kept PostCSS roots of the
  attempt's settings and stops at the first stale root. The later lookup of
  that root reuses the miss without a second check. Its `kept_every_record`
  reads the attempt-local store.
- [`src/stylesheet_store.rs`](./src/stylesheet_store.rs) defines
  `StylesheetCache`, the byte-bounded store of records, shared context
  entries, and miss reasons. Its `kept_every_record` turns false after an
  eviction, an oversize record, or a rejection removes a record.
- [`src/stylesheet_class_maps.rs`](./src/stylesheet_class_maps.rs) defines
  `ClassMapCompiler`, the bounded preparation boundary for class-map roots.
  It keeps serial preparation for warm stores, live head stores, and PostCSS.
  Its `closure_bundle` applies dependency usage at once and keeps cold
  plain-CSS closure compilations that fit within the separate byte budget.
- [`src/stylesheet_closures.rs`](./src/stylesheet_closures.rs) defines
  `ClosureCompilations`, which tracks the bytes of compilations kept for
  serial preparation.
- [`src/stylesheet_commit.rs`](./src/stylesheet_commit.rs) gives serial and
  parallel preparation one record insertion and delivery path. It releases
  the kept closure compilation and its byte charge for the root key at
  commit. It replays record observations during delivery.
- [`src/lookup_settlement.rs`](./src/lookup_settlement.rs) settles the lookup
  directories that the stylesheets of a build share, after the last root. It
  compares the names in each record with the disk. Each stylesheet with other
  names compiles again one time. After that, the directory gives its current
  names to every record, so a plugin that writes into it starts no rebuild loop.
  A build that leaves the directory unchanged ends this. The shared stylesheet
  store holds and charges this state. Only the watched side of Serve settles.
- [`src/changed_layouts.rs`](./src/changed_layouts.rs) applies the
  [rule for a change during a Vite request](../../docs/protocol/mokly-watch-runtime.md#changes-during-a-vite-request).
  It keeps the files that the last bundle and the last request for each stylesheet
  changed on the `Runtime`, because each request can run in a new worker. `expected`
  gives the files of an expected write to the next request. A file of another change
  keeps the digest of the lookup, so Serve builds again one time. A file of an
  expected write takes its digest at the end of the request. After a failure,
  `settle_failure` in [`src/changed_layouts_failure.rs`](./src/changed_layouts_failure.rs)
  records the file in the `ReadStates` of the preparation. A folder graph that read the file as another input keeps its digest.
  `Runtime::with_layout_rebuilds` turns this on for a watched Serve. Each other
  side takes the digest at the end at once.
- [`src/changed_directories.rs`](./src/changed_directories.rs) keeps the lookup directories
  that the last bundle and the last request for each stylesheet changed, for the same
  reason. `expected` gives them to the next equal request, a failed request forgets its own,
  and the sidecar applies the
  [lookup directory rule](../../docs/protocol/mokly-vite-adapter-inputs.md#inputs-and-serve).
- [`src/rewritten_layouts.rs`](./src/rewritten_layouts.rs) keeps the record of a
  stylesheet that writes a layout file in each compile, after another request of the
  build writes the file. `ChangedLayouts` gives each series of expected writes a number.
  An attempt starts with a check of each such file. When the file still has the state of
  the last write, each record of that series takes this state. After any other change, such
  as a save, the stylesheet compiles again. A stylesheet that stops writing the file ends
  the series, so its earlier records do not follow. A root takes the state only when each of
  its stylesheets that reads the file also writes it.
- [`src/stylesheet_usage.rs`](./src/stylesheet_usage.rs) defines
  `BufferedUsage`, which retains raw dependency calls until their root's
  serial position, including the partial calls of a failing root.
- [`src/stylesheet_compiler.rs`](./src/stylesheet_compiler.rs) defines
  `RootCompiler`, which compiles one stylesheet root, and `CapturingCompiler`.
  For each root, `CapturingCompiler` makes a new recording tree, resolver, and
  compiler, and returns a `Compilation`: the bundle and its `Capture`. For a
  root with a PostCSS module, it uses `PostCss::for_root` with that module,
  whose nested-import check reads through that root's tree and resolver. The
  root still shares the PostCSS state of its attempt. `ViteRootCompiler` in
  [`src/vite_root_compiler.rs`](./src/vite_root_compiler.rs) works the same way,
  but it bundles the root through `mokly_css::vite::bundle` with the `Transform` of the
  owner of the root's setup: its folder graph or its owner part.
- [`src/vite_base_env.rs`](./src/vite_base_env.rs) passes dotenv selection to
  the base setup. It validates the recorded physical read paths for bundle
  and stylesheet reuse and retains the working reads for base freshness.
- [`src/vite_stylesheets.rs`](./src/vite_stylesheets.rs) defines
  `ViteStylesheets`, the `mokly_css::vite::Transform` of one side. It sends a
  `transformViteCss` request with the side's bundle settings and the selected
  physical file. `for_root` gives the transform of the owner of a root's setup,
  which the request names: the folder graph that imports the stylesheet, or
  the owner part of a stylesheet that no graph imports, under the
  [folder graph rules](../../docs/protocol/mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file).
  A root of the one graph of a single setup names no owner. It caches each
  result and its dotenv inputs by that owner and stylesheet path.
  One compile of a root keeps the results that its CSS holds. Its
  `record_inputs` adds the dotenv inputs, the file names in each lookup
  directory, and the `storybook_setups` probes of each result to the stamp of
  the compilation, and each probed folder to its resolution files. A directory
  that changed between two transforms of one root gets no names there. When a
  probe changed between them, `ViteRootCompiler` of
  [`src/vite_root_compiler.rs`](./src/vite_root_compiler.rs) runs the
  transforms of the root once more. When a probe changes again, no later build
  uses the record.
- [`src/storybook_links.rs`](./src/storybook_links.rs) defines `FolderLinks`,
  the links that the last sidecar request followed to each candidate Storybook
  folder. Only a runtime with stylesheet watching keeps them. `ReadStates` asks
  it for the links that moved before Serve watched them, and for the files that
  block the way to a folder.
- [`src/stylesheet_capture.rs`](./src/stylesheet_capture.rs) defines
  `RecordingTree`, the source tree of one compilation, which keeps each read
  digest and projection. It also defines `Capture`, the stamp entries and the
  read evidence that the tree returns.
- [`src/watch_mapping.rs`](./src/watch_mapping.rs) maps the logical
  paths that a stylesheet record or a bundle captured to the exact lexical,
  physical, and canonical paths that Serve watches on the current side. It returns `WatchInputs`,
  which also holds the admitting folder of each dependency candidate. A `Name` says
  whether its path is a file or a candidate Storybook folder with the links on its way.
  A folder path that reaches a file gives only its own link, so a write of that file
  starts no rebuild. With
  `Runtime::with_read_states`, it records the state of each mapped file, and
  the state that the sidecar gave for a module that it read counts first. An
  input below a link of `physical_inputs::moved_links` counts as replaced.
  `SideInputs::watch_candidates` lists the candidates of one path, and
  [`watch_candidate::optional`](./src/watch_candidate.rs) ignores a failed
  projection, but it still returns a cancellation. Each stylesheet delivery,
  also a cache hit, reaches it through `CapturingCompiler::watch_files` and
  `watch_directories`. Without watch mapping, these methods return no paths.
- [`src/bundle_watch.rs`](./src/bundle_watch.rs) gives the resolution files
  and directories of each bundle delivery to that mapping. Without watch
  mapping, it keeps the logical names.
  [`ListedProjections`](./src/listed_projections.rs) answers its projections
  from one listing of each directory.
- [`src/repository_loads.rs`](./src/repository_loads.rs) adds the repository files
  that Node loaded behind an installed module of a Vite base to the value imports
  of that module, in the whole graph and in each folder graph. So they enter the
  keys of the base documents and link no stylesheet. Its `authored` leaves out a
  file that the base commit does not have, because a module wrote it. It keeps a file of
  the working tree that [decides a load](../../docs/protocol/mokly-base-repository-files.md#evidence),
  which has a private name, and `observe` gives that file to the evidence of the tree.
- [`src/bundle_repairs.rs`](./src/bundle_repairs.rs) holds the `describe` that
  callers use. After a failure in a Serve head, it maps the files of the failed
  bundle request, or those of the bundle that a later step rejected, into the
  `CompileLookups` of a `RenderError::Repairable`. `BundleRepairs` keeps the files
  of a good bundle, for a failure after the bundle that names none of them. Its `take`
  adds the places that a failed renderer missed. `keep_main` keeps the files of a
  failed required read of `main.*` there. A good build calls `clear`, so it
  watches none of them.
- [`src/input_stamp.rs`](./src/input_stamp.rs) defines `InputStamp`, the
  recorded input results that `InputStamp::matches` checks again before a
  record is reused. It checks a preview selection as a file and a Storybook
  folder selection as a directory.
  [`src/input_stamp_weight.rs`](./src/input_stamp_weight.rs) charges the bytes
  that it keeps.
- [`src/template_lookups.rs`](./src/template_lookups.rs) defines
  `linked_names`, which gives the render input keys the names that lead a template
  import through a link, and
  `TemplateLookup`, the recorded lookup of a template import. A stamp repeats it,
  and `bundle_watch.rs` gives its folders to the watch of Serve.
  `Runtime::templates_lead_current` follows each written start folder and each
  matched link again.

### Related Docs

- [Sidecar protocol](../../docs/protocol/mokly-sidecar.md).
- [Compiled recipes and reuse](../../docs/protocol/mokly-sidecar-recipes.md).
- [Render store](../../docs/protocol/mokly-render-store.md).
- [Serve edit plans](../../docs/protocol/mokly-sidecar-plans.md).
- [Render records](../../docs/protocol/mokly-sidecar-render-records.md).
- [Rendering](../../docs/protocol/mokly-rendering.md).
- [Render input keys in Serve](../../docs/protocol/mokly-watch.md#invalidation-through-the-render-graph).
- [PostCSS contexts and evidence](../../docs/protocol/mokly-sidecar-postcss.md).
- [Stylesheet dependency retention](../../docs/protocol/mokly-imported-styles-postcss.md#dependency-retention).
- [Timing records](../../docs/protocol/mokly-timings.md#core-spans).
- [Base preparation](../../docs/protocol/mokly-base-preparation.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
