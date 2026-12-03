# mokly-static

`mokly-static` assembles complete static catalogues from a validated render
generation. Use it from the CLI for local builds and the private build used
by publish. It reads documents from `mokly-graph` and comparison results from
`mokly-compare`. It shares output formats and output file admission with
`mokly-model` and has no dependency on the upload client in `mokly-publish`.

## Responsibilities

- Write every shell route, current family detail file, document, and reached
  resource.
- Write the before generation, removed records, and preview metadata.
- Insert bounded frame probe metadata into current document heads.
- Validate package module requests against the exact browser inventory.
- Compute deterministic deployment identities and finalize the ownership marker.
- Reserve output and use exclusive moves for capture, installation, and recovery.
- Detect changed selected inputs before installation. Missing unrelated files and
  unreadable unrelated paths do not fail a build.

## What This Crate Does

`CatalogueAssembler` implements `dyn Assembler`. It consumes a render generation
and the matching viewer package bytes, plus the command's retained `dyn ChangeState`. It omits only logical links that cannot cross the frame probe wire boundary.
Other ranges and links stay inspectable. Frame probe failures carry a typed reason
and the document route. Assembly reads its documents through the generation's
ordered comparison stream, so workers render a window of documents ahead of
it while it writes each one in route order. It builds the canonical index and
one entry detail file for each current family, a parent entry with its
variants, with revision zero and no live capability. Then it writes the static
deployment file after computing the deployment identity. The
[format inventory](../../docs/protocol/mokly-format-versions.md) gives their
versions. The detail encoder of `mokly-model`, which Serve also uses, encodes
each family file and gives its content id. A family file above 32 MiB sends a
`detail-size` warning to `Assembly::warnings`. A family file above 64 MiB
stops assembly with `Error::FamilyTooLarge`, which names the family.
`StageWriter` checks and writes each file into the private stage as
assembly produces it. It retains the file path, size, and SHA-256 digest.
Assembly verifies each public file against its first captured digest as it
copies the file. An admission failure returns the typed `Error` that names
the rejected path.
`StageWriter::finish` writes the optional upload manifest and then the ownership
marker. It returns an `Artifact` with the destination, ownership entries, and
optional upload metadata. Ready Changes supplies the base commit, the
generation root, each entry's
[reasons](../../docs/protocol/mokly-entry-details.md#entries-and-views), each
view's state, ignore ids, and
evidence, the base side, workspace lists, and removed records from the same
comparison result. The review result and the change snapshot stay private; no
generation file holds them. When neither the current details nor the index mark
an entry comparison-eligible, and the comparison removes no entry, the writer
writes no file into the generation, under the
[before side rule](../../docs/protocol/mokly-comparison-serving.md#before-side-of-a-build).
The index still names the generation root, and each current detail keeps its
`sameDocument` markers. Otherwise the generation omits repeated before
documents under the same rule.
It keeps the documents that before documents or copied public files embed
and those that removed previews read.
The comparison result supplies byte equality and records which before
documents hold an element that loads another document or a `base` element,
the markup that the scan reads. The writer reads no head document. It renders
an equal before document for the scan when that document holds such an
element. It defers the other equal documents by route and renders them after
the scan when an embed or the fallback below needs them.

The `mokly-html` document reader scans copied public files. It uses the same
MIME lookup as Serve and Mokly Cloud, includes unknown types, and skips types
such as stylesheets and raster images that cannot embed documents. The scan
resolves directory indexes and follows active HTML embed sources. An HTML
`iframe` loads its `srcdoc` when present and its `src` otherwise. The scan
skips `template` contents and considers embed sources in the HTML namespace.
The writer keeps every equal before document when the scan cannot resolve a
local embed address or base, or a target under `mokly-generated/` has no
planned document or generated resource. It renders any unread documents it
keeps under this fallback.

A generation that holds files keeps every before resource. The after pane and
a marked before pane read the current document from `static/mokly-generated/`.
See the
[pane contract](../../docs/protocol/mokly-comparison-panes.md#presentation).
Each removed entry has one historical detail file in the generation. The same
encoder writes its historical snapshot ID and content ID. Removed page and
document previews carry typed preview metadata.
`mokly_compare::projection_removed` owns these records, details, and metadata.
The caller uses its shared workspace initializer for removed visual details
before applying the comparison workspace projection.
Each generation that holds files also holds a copy of each viewer face that the
output delivers, at `snapshots/mokly-viewer/fonts/`, where the unchanged face
address of a snapshot document resolves; the copies join the generation
identity.
The writer fills a private pending directory within the stage. It hashes the
files in that directory to name the generation, then moves the directory to
that path with one exclusive rename. A generation without files takes its name
from the digest of its empty file list, and the writer moves no directory for
it. Deployment identity uses the recorded
digests. Disabled or unavailable Changes writes no generation. Both states
remain explicit in the index.
Assembly trusts the typed index and detail records from the same build.
Publication takes its base ref and commit from that same result.
Assembly projects the workspace of each current detail as one task on the
render workers, so the base views that different details read render at the
same time. It applies the results in path order and returns the error of the
earliest failed path.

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
Capture rejects a different digest before document callbacks. PostCSS witnesses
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
- [`src/assembly_views.rs`](./src/assembly_views.rs) renders the planned
  documents through the ordered stream and writes them in route order.
- [`src/comparison_details.rs`](./src/comparison_details.rs) applies the
  comparison evidence and projects the workspace of every current detail on
  the render workers.
- [`src/changes.rs`](./src/changes.rs) defines `ChangeState`, the retained
  comparison state that assembly reads.
- [`src/comparison_files.rs`](./src/comparison_files.rs) writes the before
  side and marks eligible views with equal render bytes before detail ids are set.
- [`src/comparison_facts.rs`](./src/comparison_facts.rs) supplies two facts of
  the comparison for each before route: its byte equality, and
  `before_embed_markup`, true when the before document holds an element that
  loads another document or a `base` element.
- [`src/comparison_deferred.rs`](./src/comparison_deferred.rs) keeps candidate
  documents in a bounded buffer, uses scratch space in the private stage when
  the buffer fills, and holds unread candidates by route until the scan ends.
- [`src/transaction.rs`](./src/transaction.rs) defines `Transactions`,
  `Transaction`, and `OutputTransactions`, which reserve output, open the stage,
  and install or recover the output directory.
- [`src/stage_writer.rs`](./src/stage_writer.rs) defines `StageWriter`, which
  admits and writes each file, records its digest, and writes the marker last.
  `StageWriter::write_stream` copies public files through a bounded buffer.
- [`src/filesystem.rs`](./src/filesystem.rs) defines `Files` and
  `SystemFiles`, the non-following filesystem boundary of the transaction.
  `Files::create_file` opens a new file exclusively for streaming.
- [`src/file_read.rs`](./src/file_read.rs) provides `open`, which opens a
  regular file without following the final path component.
  `open_root` and `open_confined` open the publication directory and its
  relative files without following links.
- [`src/identity.rs`](./src/identity.rs) provides `finalize`, which writes one
  detail file for each current family, copies each family's content id into
  the index, and stamps the deployment identity from recorded digests.
- [`src/fingerprint.rs`](./src/fingerprint.rs) defines `CapturedTree`, which
  records selected input digests and checks them before installation.
  `InputTree::captured_digest` returns the first recorded digest for a path.
- [`src/fingerprint_evidence.rs`](./src/fingerprint_evidence.rs) verifies
  observed Storybook reads and captures unreadable main candidates for recheck.
- [`src/frame_probe.rs`](./src/frame_probe.rs) provides `inject`, which writes
  the frame probe metadata and script into a document head.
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
- [Entry details](../../docs/protocol/mokly-entry-details.md).
- [Static ownership](../../docs/protocol/mokly-export-ownership.md).
- [Format inventory](../../docs/protocol/mokly-format-versions.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
