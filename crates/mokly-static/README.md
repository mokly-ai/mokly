# mokly-static

`mokly-static` assembles complete static catalogues from a validated render
generation. Use it from the CLI for local builds and the private build used
by publish. It reads documents from `mokly-graph` and comparison results from
`mokly-compare`. It shares output formats and output file admission with
`mokly-model` and has no dependency on the upload client in `mokly-publish`.

## Responsibilities

- Write every shell route, current detail, document, element map, and reached resource.
- Write the before generation, removed records, and preview metadata.
- Insert bounded frame probe metadata into current document heads.
- Validate package module requests against the exact browser inventory.
- Compute deterministic deployment identities and finalize the ownership marker.
- Reserve output and use exclusive moves for capture, installation, and recovery.
- Detect changed selected inputs before installation. Missing unrelated files and
  unreadable unrelated paths do not fail a build.

## What This Crate Does

`CatalogueAssembler` implements `dyn Assembler`. It consumes a render generation
and the matching viewer package bytes. A ready comparison comes with the
stage written by the view pass. Frame probes omit only logical links that
cannot cross their wire boundary.
Other ranges and links stay inspectable. Frame probe failures carry a typed reason
and the document route. A head-only build writes its documents in route order
through the assembly's ordered stream. A build with Changes sends each
compared view to `ViewOutput`, which stages both sides. Closing assembly
uses the staged views' usage to build the canonical index and entry detail files
with revision zero and no live capability, then writes the static deployment
file after computing the deployment identity. The
[format inventory](../../docs/protocol/mokly-format-versions.md) gives their
versions. `StageWriter` checks and writes each file into the private stage as
assembly produces it. It retains the file path, size, and SHA-256 digest.
The [element maps](../../docs/protocol/mokly-element-map-routes.md) of current
views pass through the same writer. Their recorded digests enter the deployment
identity and ownership inventory that publish reads.
Assembly verifies each public file against its first captured digest as it
copies the file. An admission failure returns the typed `Error` that names
the rejected path.
`StageWriter::finish` writes the optional upload manifest and then the ownership
marker. It returns an `Artifact` with the destination, ownership entries, and
optional upload metadata. Ready Changes supplies the base commit, the
generation root, detail-root reasons, each view's state, ignore ids, and
evidence, the base side, workspace lists, and removed records from the same
comparison result. The review result and the change snapshot stay private; no
generation file holds them. The generation omits repeated before documents
under the [before side rule](../../docs/protocol/mokly-comparison-serving.md#before-side-of-a-build).
It keeps the documents that before documents or copied public files embed
and those that removed previews read.
The view pass uses byte equality to defer repeated before documents. It holds
their bytes in memory or in private scratch until it finishes the embed scan.

The `mokly-html` document reader scans copied public files. It uses the same
MIME lookup as Serve and Mokly Cloud, includes unknown types, and skips types
such as stylesheets and raster images that cannot embed documents. The scan
resolves directory indexes and follows active HTML embed sources. An HTML
`iframe` loads its `srcdoc` when present and its `src` otherwise. The scan
skips `template` contents and considers embed sources in the HTML namespace.
The writer keeps every equal before document when the scan cannot resolve a
local embed address or base, or a target under `mokly-generated/` has no
planned document or generated resource.

Every before resource stays. The after pane and a marked before pane read the
current document from `static/mokly-generated/`. See the
[pane contract](../../docs/protocol/mokly-comparison-panes.md#presentation).
Removed details carry their historical snapshot ID
and content id. Removed page and document previews carry typed preview metadata.
`mokly_compare::projection_removed` owns these records, details, and metadata.
The caller uses its shared workspace initializer for removed visual details
before applying the comparison workspace projection.
Each generation also holds a copy of each viewer face that the output
delivers, at `snapshots/mokly-viewer/fonts/`, where the unchanged face address
of a snapshot document resolves; the copies join the generation identity.
The writer fills a private pending directory within the stage. It hashes the
files in that directory to name the generation, then moves the directory to
that path with one exclusive rename. Deployment identity uses the recorded
digests. Disabled or unavailable Changes writes no generation. Both states
remain explicit in the index.
Assembly trusts the typed index and detail records from the same build.
Publication takes its base ref and commit from that same result.
Assembly projects the workspace of each current detail as one task on the
render workers, so the base views that different details read render at the
same time. It applies the results in path order and returns the error of the
earliest failed path.
Closing assembly stamps the id of each entry detail and encodes its file as one
task on the render workers. It uses the generation's ordered stream, so it holds
only a window of encoded details and writes their files in path order. A failed
write or a cancellation stops the stream, so no later detail file is written.

`OutputTransactions` implements `dyn Transactions` over injected `Files` and
`mokly_platform::rename::Rename` boundaries. It accepts missing, empty, or owned output.
It validates the captured backup before installation. Cleanup removes only the
validated old files and empty directories. A destination that appears during
installation or recovery survives. Cleanup errors retain their recovery paths. On Windows, directory identity
comes from a non-following handle and `GetFileInformationByHandle`. The identity
retains the volume, file index, and creation time.

Input capture and final verification use digest reads for hash-only inputs.
The snapshot keeps bytes only for actual parsing and delivery.
Capture walks each configured root with its own discovery file patterns. It
records matching regular files and folder records, then hashes those files and
the configured inputs through `CapturedTree`. For a root without `dir`, it
walks the roots from `main.*`. Before that walk, `CapturedTree::begin` checks
all observed digests and absent candidates from Storybook discovery. It reads
a present input through its resolved name, which must name a regular file
inside the repository. A difference returns `InputsChanged`.
After the CLI expands the roots, `Transaction::protect_roots` adds the roots
from `main.*` and the authored inputs to the output boundary and checks the
output again. Inventoried sidecar modules retain the digests of the exact bundled bytes.
Capture rejects a different digest before document callbacks. A stylesheet
module is the exception: its bytes belong to stylesheet processing, and a
reused bundle can hold an older digest. Capture keeps the digest of the build's
own read of the stylesheet, and the final check compares it with the live file. PostCSS witnesses
retain every observed whole-file version and byte range through cache reuse and worker replacement.
The [evidence verifier](./src/fingerprint_evidence.rs) checks them before callbacks
and at final verification. Pinned historical sources use their Git digests
without reading head aliases. Late baselines remain explicit for opaque reads.
Descriptor identities detect equal-byte target changes before callbacks and installation.
Observation never makes PostCSS coverage complete. A missing module
digest is an internal failure. Other inventoried
sources and reached resources use that same digest path. Unreadable markers
leave required-input diagnostics to catalogue discovery and validation. The final check compares root
membership, selected identities, and live digests. It streams selected file
contents only for hashing and confines directory walks to the configured roots.
Output and reservation directories
stay outside root membership. Explicit inputs beneath excluded directory names
remain protected.

Opaque CSS assets enter the stage through digest-checked streams.
The existing per-file output bound is checked before allocating a payload.
Preparation and render caches hold asset metadata. A mismatch returns
`InputsChanged` before output admission or installation. Publish verifies installed files against the
finalized ownership entries.

The CLI owns configuration, complete rendering, sidecar shutdown, and publish
orchestration. The comparison engine supplies generation output at the same assembly boundary.

Public source reads forward without retaining their bytes. The captured tree
records their hashes for the final live verification. Digest-only capture uses
the same streaming adapter and per-path snapshot hash as graph planning.
Unused projected paths do not become fingerprint inputs. A consumed alias keeps
its identity check even when both possible targets have equal bytes.

## Quick Start

```bash
npm run build
npx mokly build --config examples/basic/mokly.config.json --no-changes --out ../../.context/site
```

Deploy the output contents as an HTTP origin's document root. Configure MIME
types, directory indexes, revalidation, and `X-Content-Type-Options: nosniff`
under the [static delivery contract](../../docs/protocol/mokly-export-delivery.md).

## Development

```bash
cargo test -p mokly-static
cargo clippy -p mokly-static --all-targets -- -D warnings
```

Unit tests mock filesystem boundaries with unimock. Integration tests exercise
real exclusive directory moves and injected installation races, including
owned substitutions, empty destination conflicts, unowned captured files,
reservation mutations, Unicode paths, and cancellation. CLI process tests
exercise retained recovery bytes through debug-only fault adapters.

### Key Code

- [`src/assembly.rs`](./src/assembly.rs) defines `Assembler` and
  `CatalogueAssembler`, which assemble each document and reached resource
  into the private stage.
- [`src/assembly_views.rs`](./src/assembly_views.rs) runs the ordered stream
  of a head-only build and copies the usage of its documents into their
  details. Its `write_current_view` writes the outputs of one current view,
  the document with its frame probe and the element map when the view has
  one, for both build flows: the head-only build and the view pass.
- [`src/assembly_pass.rs`](./src/assembly_pass.rs) provides `ViewOutput` for
  writing both documents in each comparison slot and `PassChanges` for
  closing the stage.
- [`src/comparison_details.rs`](./src/comparison_details.rs) applies the
  comparison evidence and projects the workspace of every current detail on
  the render workers.
- [`src/changes.rs`](./src/changes.rs) builds upload metadata from the
  pinned publication identity and the completed comparison.
- [`src/comparison_pass_files.rs`](./src/comparison_pass_files.rs) defines
  `BeforeFiles`, which stages before documents and keeps the facts needed to
  finish their generation.
- [`src/comparison_files.rs`](./src/comparison_files.rs) writes before-side
  resources and marks eligible views with equal render bytes before detail ids are set.
- [`src/comparison_facts.rs`](./src/comparison_facts.rs) indexes the
  comparison's byte equality result for each before route.
- [`src/comparison_deferred.rs`](./src/comparison_deferred.rs) keeps candidate
  documents until the embed scan selects which ones to publish.
- [`src/comparison_usage.rs`](./src/comparison_usage.rs) retains base view usage
  for per-view reads during closing projection. It uses the bounded private
  storage in [`src/comparison_scratch.rs`](./src/comparison_scratch.rs), as
  deferred documents do.
- [`src/transaction.rs`](./src/transaction.rs) defines `Transactions`,
  `Transaction`, and `OutputTransactions`, which reserve output, open the stage,
  and install or recover the output directory.
- [`src/stage_writer.rs`](./src/stage_writer.rs) defines `StageWriter`, which
  admits and writes each file, records its digest, and writes the marker last.
  `StageWriter::write_stream` copies public files through a bounded buffer.
  `StageWriter::comparison` opens a `PendingComparison` while
  `StageWriter::write_file` remains available for head documents.
- [`src/filesystem.rs`](./src/filesystem.rs) defines `Files` and
  `SystemFiles`, the non-following filesystem boundary of the transaction.
  `Files::create_file` opens a new file exclusively for streaming.
- [`src/file_read.rs`](./src/file_read.rs) provides `open`, which opens a
  regular file without following the final path component.
  `open_root` and `open_confined` open the publication directory and its
  relative files without following links.
- [`src/identity.rs`](./src/identity.rs) provides `finalize`, which stamps the
  deployment identity from recorded digests and writes the index and entry
  details.
- [`src/detail_files.rs`](./src/detail_files.rs) stamps and encodes each entry
  detail on the render workers and writes the detail files in path order.
- [`src/fingerprint.rs`](./src/fingerprint.rs) defines `CapturedTree`, which
  records selected input digests and checks them before installation.
  `InputTree::captured_digest` returns the first recorded digest for a path.
- [`src/fingerprint_evidence.rs`](./src/fingerprint_evidence.rs) verifies
  observed Storybook reads and captures unreadable main candidates for recheck.
- [`src/frame_probe.rs`](./src/frame_probe.rs) provides `inject`, which writes
  the frame probe metadata and script into a document head. It also provides
  `check`, the validation that `inject` runs first: no reserved probe
  attribute and a head. Serve runs `check` alone to settle a hosted render
  before it delivers the document.
- [`src/modules.rs`](./src/modules.rs) provides `validate`, which checks
  package module requests against the browser inventory at package input. It
  also provides `preview_calls_mock`, which parses the text of a Storybook
  preview file without running it and tells whether the file has an
  `sb.mock()` call with a literal module path. `mokly-cli` passes it to
  `mokly-catalogue`, which has no JavaScript parser, for the
  `storybook-mock-without-vite` warning.
- [`src/error.rs`](./src/error.rs) defines `Error`, the typed static-output
  failure with its retained recovery paths.

### Related Docs

- [Static build](../../docs/protocol/mokly-export.md).
- [Output safety](../../docs/protocol/mokly-export-safety.md).
- [Recovery](../../docs/protocol/mokly-export-recovery.md).
- [Deployment identity](../../docs/protocol/mokly-export-browser.md).
- [Static delivery](../../docs/protocol/mokly-export-delivery.md).
- [Static ownership](../../docs/protocol/mokly-export-ownership.md).
- [Format inventory](../../docs/protocol/mokly-format-versions.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
