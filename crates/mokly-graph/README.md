# mokly-graph

`mokly-graph` plans and evaluates catalogue renders for Mokly. Depend on it
from Serve, comparison, or static output. It uses `mokly-catalogue` for
prepared definitions, `mokly-html` for composition, and `mokly-css` for
stylesheet delivery. `mokly-render` supplies the JavaScript factories. It
writes no files.

## Responsibilities

- Compute content-addressed node keys before document rendering.
- Copy an earlier render input key when all of its inputs stayed equal.
- Key a module that no closure can key by the content of its whole side. Without
  a program digest, use the fingerprint of the live bundle.
- With several Vite folder graphs, compute the render input key of each entry
  from the module graph, the stylesheet inputs, and the setup of its own
  graph. Compute these keys in full for each generation.
- Keep rendered artifacts in a byte-bounded LRU process cache, with a compact
  tier for evicted documents.
- Encode documents losslessly for the compact tier, the comparison capture,
  and the render store, and identify their exact codec input.
- Read stored documents after a render cache miss and offer fresh documents
  through an injected render store, without waiting for a write.
- Define the activity and memory boundaries that pause and measure the writer
  of the render store.
- Render all views through an injected worker pool. A Serve background view
  first looks up its document on a render worker, and only a miss returns for
  batch admission.
- Run complete side validation in a bounded window, and hand each view to the
  comparison collector in route order.
- Keep the compressed text of each generated stylesheet in its generation,
  within a byte bound, and share it with the comparison capture.
- Reconstruct documents, and stylesheet resources outside that kept text, from
  their recipes after they leave the cache.
- Validate logical anchors across destination views.
- Compute the referenced authored asset closure with one public policy. Its
  evidence names the ignore regions around each reference, and
  `Closure::without_ignored` drops the evidence of the regions that a caller names.
- Prove the inputs of comparison reads with content identities.

## What This Crate Does

`Graph` implements `dyn RenderGraph`. It prepares a generation that Serve,
comparison, and static output can use to render documents and read resources.

Preparation also keeps the compressed text and the digest of each bundle in
its generation, in root order, within the bound of the
[kept stylesheet text rules](../../docs/protocol/mokly-imported-styles-assets.md#kept-stylesheet-text).
`Session::resource` reads a generated stylesheet from the render cache by its
prepared output identity, then from the kept text. On a miss it calls the
stylesheet bundler and returns the rebuilt bytes. Reads from kept text and
rebuilt bundles that match the prepared identity refill the cache.

The [render workers and background views](./workers.md) page covers the Serve
background pass, [comparison tasks and streams](./workers.md#comparison-tasks-and-streams),
and [wrapper forwards](./workers.md#wrapper-forwards). The
[cache and retained comparison](./cache.md) page covers caching, the render
store, and comparison proofs.

## Quick Start

```rust
use std::sync::Arc;
use mokly_graph::cache::{Artifact, MemoryCache, RenderCache};
use mokly_graph::key::{NodeKind, key};

let cache: Arc<dyn RenderCache> = Arc::new(MemoryCache::new(16 * 1024 * 1024, 4 * 1024 * 1024));
let key = key(NodeKind::Document, &[b"entry-source", b"light"]);
cache.insert(key.clone(), Arc::new(Artifact {
    bytes: b"<!doctype html>".to_vec(),
    document: None,
    fragment: None,
    content_type: "text/html; charset=utf-8".into(),
}));
assert!(cache.get(&key).is_some());
```

## Development

```bash
cargo test -p mokly-graph
cargo clippy -p mokly-graph --all-targets -- -D warnings
```

Tests assert operation order and byte charges without clock assertions.
The integration fixture covers HTML template rules, Markdown, stylesheet
imports and assets, portable links, repeated slots, and cache eviction. Tests
exercise comparison capture reuse. The deep-tree test prepares, composes,
serializes, compares, and drops 20,000 levels on an ordinary thread with cache
retention disabled.

### Key Code

- [`src/types.rs`](./src/types.rs) defines `GraphFactory`, `RenderGraph`, and
  `RenderGeneration`, the boundaries that the CLI, Serve, comparison, and
  static output call. `RenderGeneration::read_background` looks up one Serve
  background view, and its default `Ok(None)` declines the lookup.
  `RenderGeneration::uncached_documents` lists routes absent from all cache tiers
  and the prepared render-store index. `RenderGeneration::prefetch_comparison`
  starts their early renders. `RenderGeneration::schedule_capture_window` runs
  the capture window with the limit of `RenderGeneration::capture_parallelism`.
  `RenderGeneration::module_imports` gives the `ModuleImports` of a generation,
  its module graph edges, its stylesheet inputs, and the links to them, which
  `mokly-compare` checks for the `ignored-module` warning.
  `RenderGeneration::kept_stylesheet` gives
  the comparison capture the `KeptStylesheet` of a generated stylesheet route.
  Its default gives none, and a prepared generation gives its kept text. A
  wrapper generation that a comparison capture reads through must forward this
  method. Otherwise the capture reads, compresses, and hashes each stylesheet
  again. `FrozenResources` in `mokly-server` forwards it.
- [`src/graph.rs`](./src/graph.rs) defines `Graph`, which prepares one
  immutable render generation from the injected services.
- [`src/policy.rs`](./src/policy.rs) defines `FilePolicy`, which decides which
  authored files are public. `FilePolicy::new` also protects the target of each
  listed source that is a link. A caller that has the model entries calls
  `with_document_resources`, so that a Markdown resource stays public when only
  the link of a stylesheet input names it.
- [`src/session_build.rs`](./src/session_build.rs) provides
  `Graph::prepare_session` for callers that drive validation one view at a time.
- [`src/workers.rs`](./src/workers.rs) defines `ComparisonWorker::input` for
  a single document and its checked closure.
  `ValidatedView::from_input` extracts its validation facts in
  [`src/session_collection.rs`](./src/session_collection.rs).
- [`src/validation_summary.rs`](./src/validation_summary.rs) provides
  `Session::validation_summary` and `Summary::finish` to accumulate view
  results and close validation for the generation.
- [`src/view_validation.rs`](./src/view_validation.rs) provides
  `ViewValidation`. It lends each slot its validated documents, closures,
  and codec identities while keeping the facts for closing validation. It
  also packs early head reads and installs them as slot inputs.
- [`src/view_lead.rs`](./src/view_lead.rs) restores packed head artifacts and
  closures for comparison slots and head output recovery.
- [`src/view_pass.rs`](./src/view_pass.rs) provides `Session::for_view_pass`
  and schedules the ordered comparison stream on pass workers.
- [`src/session_persistence.rs`](./src/session_persistence.rs) provides
  `Session::retain_validated_view` to record the closure and offer a fresh
  document to the render store after validation succeeds.
- [`src/delivery_inputs.rs`](./src/delivery_inputs.rs) defines
  `DeliveryInputs`, the supplied stylesheet and imported asset metadata of a
  generation and the stores that related generations share. Its
  `RendererLinks` gives the `RendererCopy` of the renderer stylesheet that the
  documents of each part link, by its name in its module graph and with the
  folder of that graph under several Vite folder graphs, and the part of each React screen and component module. Its
  `component_stylesheets` holds the `DeclaredStylesheets` of each component:
  repository paths and the part of the component. `ImportedAsset` holds
  metadata for one opaque asset import.
- [`src/styles.rs`](./src/styles.rs) collects the configured and declared
  stylesheet roots of every part with `local_roots`. Each root carries the
  PostCSS module of the owner part of the parts that link it, and under the
  Vite adapter that owner part, whose setup transforms the root. `Matchers`
  compiles the `match` globs of each part. In
  [`src/stylesheet_links.rs`](./src/stylesheet_links.rs), `links` orders the
  stylesheet links of a document from the first matching rule of its entry's
  part only. A configured path resolves from the base folder of that part, and
  a declared path from the base folder of its own component's part.
- [`src/key.rs`](./src/key.rs) provides `key` and `NodeKind`, the
  content-addressed node keys.
- [`src/config_key.rs`](./src/config_key.rs) and
  [`src/session_proof.rs`](./src/session_proof.rs) use the resolved render
  settings for the configuration key and comparison policy identity.
  The configuration key includes every authored part and the resolved
  Storybook root directories and globs.
- [`src/cache.rs`](./src/cache.rs) defines `RenderCache`, `MemoryCache`,
  `Artifact`, and `CacheStats`, the render cache with its full and compact
  tiers. `RenderCache::contains` checks every tier without a restore.
- [`src/cache_handle.rs`](./src/cache_handle.rs) gives the graph and fragment
  renderer a handle on the shared cache. The base checks head entries first
  and keeps its own renders in separate entries. Stylesheets share cache
  entries by prepared output identity. The injected `ProcessInputs` tell whether the
  processes of the side still have the inputs of its keys. Afterwards the handle gives and
  keeps no render, and the side reads no stored document and proves no equal one.
  [`src/base_files.rs`](./src/base_files.rs) compares the repository files
  that Node loaded for a render with the files of a base. The base takes no head
  render when one differs. The entries of a Vite base have the number of the base
  in their names, because its keys can miss a file that a render looks for. The head
  render does not stand in for a failed base render that got other code than the head.
  `replaces` compares the loads of a failed story and of a thrown error with the loads
  of the head render.
- [`src/rendering.rs`](./src/rendering.rs) finishes a document.

See [render graph modules](./code.md) for more entry points.

### Related Docs

- [Rendering and documents](./rendering.md).
- [Stylesheets, assets, and source protection](./delivery.md).
- [Render graph](../../docs/architecture/rust-core.md#render-graph).
- [Runtime](../../docs/protocol/mokly-runtime.md).
- [On-demand Serve](../../docs/protocol/mokly-on-demand.md) and its
  [background pass](../../docs/protocol/mokly-on-demand-background.md).
- [Render store](../../docs/protocol/mokly-render-store.md).
- [Rendering](../../docs/protocol/mokly-rendering.md).
- [Render input keys in Serve](../../docs/protocol/mokly-watch.md#invalidation-through-the-render-graph).
- [Final logical link validation](../../docs/protocol/mokly-link-validation.md).
- [Public closure](../../docs/protocol/mokly-public-closure.md).
- [Proven view reuse](../../docs/protocol/mokly-changes-serving.md#proven-view-reuse).
- [Base and head capture](../../docs/protocol/mokly-comparison-capture.md).
