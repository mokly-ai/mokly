# Captures keep their views' facts compressed

Status: Active. On branch `calummoore/conductive-captures-keep-more-views-in-fojz`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

`mokly build` and `mokly publish` with Changes capture each side's rendered
views within a 256 MiB bound, as the
[capture contract](../docs/protocol/mokly-comparison-capture.md) says. A view
that a capture does not keep renders again later, when the comparison or the
output reads it. On Conductive pull request #709, each side keeps 986 of
6,868 views. After the captures, the build renders 16,235 views again.
Workspace 501 removes 4,867 of them, the base renders of the page writes.

A probe build of `main` 45518b4f1 on #709 measured the charge of each part
of each kept view, and the real heap bytes that the part holds. The real
bytes are mimalloc usable sizes, so they include allocator rounding. Per kept
view, both sides gave the same numbers:

| Part                                                                | Charge  | Real heap |
| ------------------------------------------------------------------- | ------- | --------- |
| Usage: instance, slot, and region records                           | 201,315 | 207,097   |
| Compressed document payload                                         | 46,383  | 68,263    |
| Closure: edges, evidence, references                                | 5,747   | 5,232     |
| Links and components                                                | 5,236   | 5,224     |
| Fixed parts: map entry, route, identity, content type, inline types | 723     | 944       |
| Total                                                               | 259,405 | 286,759   |

- The usage, not the closure, is 78% of the charge. Its charge is honest:
  each props map is a small `BTreeMap` with a full leaf node.
- The real heap of each side's capture is 281.7 MiB, 10% above its bound. The
  payload is the gap: the kept payloads hold 47% more heap than their charged
  length. `into_boxed_slice` shrinks each compressed buffer to its length with
  `realloc`, and mimalloc keeps the old block when the new size is at least
  half of it. So 46% of the kept payloads stay in blocks up to twice their
  length.
- Usage repeats between views: 482 distinct of 986 kept, because the light
  and dark views of a use case have one usage. Instance records repeat more:
  6,658 distinct of about 92,700. Closures never repeat whole, because each
  reference names its own view's route. Their edges and evidence repeat 90%.
- The usage compresses from 207 KB of heap to 24.5 KB with postcard and zlib
  at the fast level. The closure compresses from 5.2 KB to 0.5 KB.

The change gives each kept view a packed form. A capture keeps the exact
compressed payload, one compressed buffer of document facts, and one
compressed buffer of closure records. A read decodes only the buffer that it
needs. The charge of a kept view covers the allocator block of each buffer,
so each side's real heap stays within its bound. The change does not touch
the render cache or Serve's cache eviction. The probe, its records, and the
simulation scripts are under `.context/capture-packed-views/measure/`.

Contract owners:

- [Base and head capture](../docs/protocol/mokly-comparison-capture.md).
- The [`mokly-compare` README](../crates/mokly-compare/README.md).
- The [`mokly-graph` README](../crates/mokly-graph/README.md).

## Decisions

### 1. How a kept view holds fewer heap bytes

- **Severity:** High. **Effort:** Large.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-compare/src/comparison_capture.rs:49-75`, `crates/mokly-graph/src/collection_input.rs:42-74`, `crates/mokly-graph/src/document_codec.rs:131-175`.
- **Terms:**
  - **Usage:** the instance, slot, and region records of one view, `CatalogueUsage`. The Changes page and the output read it.
  - **Closure:** the authored files, reference edges, evidence, and reaches of one view, `Closure` in `mokly-graph`.
  - **Charge:** the bytes that a capture counts for one kept view against its 256 MiB bound.
  - **Honest charge:** a charge at or above the real heap that the kept view holds, allocator blocks included.
- **Background:**
  - Each side's capture keeps views in route order while each view's charge fits the room that its bound has left.
  - A kept view holds an `EncodedView`: a zlib payload of the document bytes and tree, and plain Rust metadata. It also holds its plain closure.
  - The render cache's compact tier uses the same `EncodedView`. Serve uses that tier for cache eviction.
  - The estimates below simulate each option over the probe's 6,868 views per side, in route order, with an honest charge. The time uses 11.2 ms for each render, from the 46 s that workspace 501 saves with 4,096 fewer renders on a slow E2B host. It subtracts no restore cost.
  - The time leaves out the 4,867 page-write base renders that workspace 501 removes. Keeping every view would avoid 11,365 renders, about 128 s.
- **Problem:** A kept view holds 287 KB of heap, and 72% of it is usage records. So a side keeps only 986 views, and the build renders 11,368 views again after its captures, beside the 4,867 renders that workspace 501 removes.
- **Impact if no action:** Each pull-request build of Conductive keeps about 10,600 renders that a capture could avoid, about 120 s on a slow E2B host. Each side's capture also stays 10% above its bound.
- **Root question:** How can a capture keep more views within its 256 MiB bound without more real memory?
- **Shared assumptions:**
  - The two 256 MiB bounds stay, and they limit real memory. Source: the task message. Kept.
  - The charge stays at or above the real heap of a kept view. Source: the task message. Kept. So every option copies the payload into an exact allocation and charges allocator blocks.
  - No disk store and no cross-build cache. Source: the task message. Kept.
  - Each side's capture shares nothing with the other side. Source: the task message, which excludes the equal-key research of workspace 497. Kept.
  - A capture keeps views in route order and skips a view that does not fit. Source: the capture contract, and the task rule that only the cost of a kept view changes. Kept.
  - Each read returns owned plain values through `RenderGeneration`: a usage, a closure, or an artifact. Source: the code. Kept, because a change of that trait reaches every generation and every consumer. So every smaller form pays a decode on each read.
  - The charge follows the size classes of mimalloc v3, the global allocator of the `mokly` binary. Source: the code. Kept, except by I.
  - Each avoided render saves 11.2 ms. Source: the measurement of workspace 501. It holds only roughly: renders of the compare phase can cost more or less, and each avoided render becomes a restore. Kept by every option.
- **Options:**
  - **A.** Copy the payload into an exact allocation, and charge allocator blocks. Change nothing else. Each side keeps 955 views. No renders go away. Real heap: 256.0 MiB per side, 25.7 MiB less than today. Effort: Small.
  - **B.** A plus one shared usage for equal usages: the first kept view pays for it, and later views hold a pointer. Each side keeps 1,604 views. 1,784 fewer renders, about 20 s. Real heap: 256.0 MiB per side. Trims must return the shared charge in reverse route order. Effort: Medium.
  - **C.** A plus one capture-wide store of instance records, each charged once to the first kept view that uses it. Each side keeps 3,028 views. 5,150 fewer renders, about 58 s. Real heap: 256.0 MiB per side. A view's charge depends on the earlier kept views, so an early drop and a trim need reference counts. Effort: Large.
  - **D.** A plus pack the usage into one compressed buffer. A usage read decodes only that buffer. Each side keeps 4,002 views. 7,282 fewer renders, about 82 s. Real heap: 256.0 MiB per side. Effort: Medium.
  - **E.** A plus pack all document facts except the warnings and the content type: usage, resources, components, and links. Each side keeps 5,336 views. 8,964 fewer renders, about 101 s. Real heap: 256.0 MiB per side. Effort: Medium.
  - **F.** E plus pack the closure records, except the warnings, into a second compressed buffer. A closure read decodes only that buffer. Each side keeps 6,617 views. 10,644 fewer renders, about 120 s. Real heap: 256.0 MiB per side. Packing costs an estimated 0.3 ms of worker CPU per view, and each read of a kept view about the same. Reads from the captures grow from about 4,900 to about 50,000 per build, about 15 s of CPU. Effort: Large: mirror records, four read paths with fallbacks, 15 test files in four crates, and proof runs.
  - **G.** E plus a smaller plain closure: one string table for each view, and 4-byte indexes in its records. Each side keeps 6,572 views. 10,514 fewer renders, about 118 s. Real heap: 256.0 MiB per side. Reads skip the inflate step, but the form needs its own builder and reader. Effort: Large.
  - **H.** F plus one shared usage buffer between a view and the kept route just before it, when their usages are equal: the light and dark views of a use case. Each side keeps all 6,868 views. 721 more renders avoided than F, about 8 s more. The usage needs its own buffer, and a view's charge then depends on the previous kept view, in the trim, the final pass, and the worker charge. Effort: Large.
  - **I.** F's three compressed parts appended in route order to large exact chunks of one capture arena, with a sorted route index. Kept views pay no allocator rounding and no map nodes, and a trim cuts the tail. Each side keeps about 6,786 views, about 505 more renders avoided than F, about 6 s. Waiting views still need the allocator charge, and a view that the final pass skips leaves a gap to close. Effort: Large.
  - **J.** Pack the facts and copy the payload exactly inside `EncodedView`, for every holder. The compact tier of the render cache then holds about three times as many Conductive documents in its 128 MiB, and its charge becomes honest. Effect on Serve: fewer renders after an eviction, and each compact hit decodes the facts. It changes `document_codec.rs`, `cache.rs`, the stored-document and export paths, and cache tests of the render cache that workspace 449 changes. Effort: Large.
  - **K.** One compressed stream for each kept view: the closure, then the facts, then the document bytes and tree. A closure or usage read stops after its own part. Each side keeps about 6,684 views, about 200 more renders avoided than F, about 2 s. It needs a stream format and an encoder beside `EncodedView` that only the capture uses. The identity does not change, because it hashes the codec input. Effort: Large.
- **Left out:**
  - The facts and the closure after the document in its payload stream: each usage or closure read then inflates the whole document. K is better on every point.
  - An honest charge alone, without a smaller view: today's charge is 10% below the real heap, so each side keeps 901 views. It fails the goal.
  - The smallest views first instead of route order: about 5,200 views per side, about 90 s, for little code. It breaks the route-order rules of the capture contract and the task rule that only the cost of a kept view changes.
  - A slower zlib level for the capture's payloads: after F at most 721 avoidable renders remain, about 8 s, and a slower level on all 13,736 payloads costs CPU of about that size. Not measured.
  - A smaller plain usage, as G does for the closure: it keeps about half of F's views, and it saves only one inflate of about 70 µs on each read.
  - Bytes shared with the render cache: the cache evicts in its own order, so the capture must still charge them.
  - A larger bound, a disk store, or a cross-build cache: the task message rejects them.
- **Wider fix:** J. The compact tier has the same plain facts and the same doubled payload blocks, and J fixes both holders with one type. It changes the render cache, so it fits a follow-up item for that cache, not this branch.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the same cost, head views that the capture drops render again. Its disk-store option is outside this task, which rejects a disk store. F leaves about 250 dropped views of 6,868 on #709, but a much larger catalogue still drops views.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md` and `plans/follow-ups/equal-key-base-views-render.md`: their gains count the 5,882 views that each capture drops today. F leaves about 250, so their gains shrink. Neither waits for this decision.
- **Recommendation:** F. It avoids 10,644 of the 11,365 renders that keeping every view would avoid, and it still meets the 3% goal if the time estimate is wrong by half. H, I, and K each add at most 721 renders for Large effort. J protects the codebase best, and a follow-up item records it.
- **Action:** ask the user, because the task message asks for the split and the planned change before product code.
- **Decision:** F, by the performance orchestrator, for Cal, on 2026-12-03. Reason: F removes most of the avoidable renders, keeps each capture at 256 MiB of real heap, and changes no protocol requirement. The design calls below stand. Option J, the packed form for the render cache's compact tier, becomes a follow-up item.

## Coordination

The performance orchestrator set these rules on 2026-12-03:

- Workspace 504, branch `calummoore/conductive-stylesheet-compilations-once-3nk2`,
  owns `crates/mokly-compare/src/capture_styles.rs`, its new
  `RenderGeneration` method, and `Session::resource`. This change does not
  touch them. The style charge stays as it is. A fix of the style charge
  becomes a follow-up item.
- Workspace 499 owns `crates/mokly-render/src/stylesheet_class_maps.rs`,
  `crates/mokly-render/src/bundle.rs`, `crates/mokly-graph/src/workers.rs`,
  `crates/mokly-sidecar/src/pool_exchange.rs`, and
  `crates/mokly-compare/src/comparison_read_limit.rs`,
  `comparison_preparation.rs`, and `base_classification.rs`, and
  `crates/mokly-cli/src/changes_base.rs`. Workspace 504 also owns the
  stylesheet stores in `crates/mokly-render` and
  `crates/mokly-graph/src/reference_index.rs`. Workspace 501 owns
  `crates/mokly-compare/src/projection_inputs.rs`. This change does not touch
  them.
- Edits in shared capture wrappers, such as `capture_generation.rs`, stay
  small. The pull request names every file that another open branch also
  changes.
- `main` takes workspace 501 first, then workspace 499, then this branch and
  workspace 504 when each is ready. This branch merges `main` after each of
  them lands, and the branch that merges second resolves the conflicts.

## Design

These are design calls under the task message and the capture contract,
made on 2026-12-03 by the agent. They apply when option F is chosen:

- The packing lives in `mokly-graph`, in new types that a capture builds from
  an `EncodedView` and a `Closure`. `EncodedView`, the render cache, and
  Serve's cache eviction keep their behaviour. `EncodedView::restore` and the
  packed restore share one payload reader, so `document_codec.rs` changes
  without a change of behaviour. Serve's base captures use the same capture
  code, so they keep more views and hold about 26 MiB less real memory each.
- The facts buffer holds postcard records of the usage, resources,
  components, and links, compressed with zlib at the fast level. The model
  types cannot round-trip through postcard: `ComponentWireValue` is
  untagged, the owners and region targets are internally tagged, and four
  usage fields skip `None`. So private records mirror `CatalogueUsage`, its
  instances, slots, regions, owners, targets, and wire values, and the
  closure's `EvidenceOwner`. The existing `OwnerRecord` and `ReferenceRecord`
  are reused. The JSON records of the render store are not, because JSON is
  larger and slower to decode, and they refuse unknown warning codes.
- Each conversion destructures every field, with no `..`, so a new field
  fails to compile instead of dropping silently. Tests cover every enum
  variant, and each optional field as `None` and as `Some`.
- The warnings and the content type stay plain. A warning code is a static
  string, and no view of #709 has warnings.
- Every compressed buffer is an exact-length copy, so mimalloc cannot keep a
  doubled block behind a shorter length.
- One shared function gives the charge of a kept view, for the worker and for
  the collector. It sums the allocator blocks of the payload, the facts, the
  closure records, the route, the content type, and the warnings, and the
  storage of the view in the collector and in the final map. The block
  function mirrors the size classes of mimalloc v3: at most 25% above the
  request. Above 512 KiB, mimalloc rounds to 64 KiB slices, which stays below
  that bound. A test in `mokly-cli` compares the function with
  `mi_usable_size`, so that an allocator upgrade cannot make the charge
  dishonest unseen.
- The collector keeps its views in route order without the half-full nodes
  of ascending inserts, and the final map is built in one pass from the
  sorted views.
- Implementation call, 2026-12-03: the finished capture keeps its views in a
  route-sorted slice with binary search, not in a map. A map of a few views
  holds a whole node, 2 KiB for one view, which the slot allowance of 256
  bytes does not cover. A slice slot is at most twice its size, and a
  compile-time check keeps that within each view's charge.
- A read that cannot decode a buffer reads its side's source, as a failed
  restore does today. A usage, closure, or document read falls back to the
  source. `retained_comparison_input` and `retained_document_evidence`
  return `None` when the closure cannot decode, because
  `ComparisonFallback::closure` cannot fail. The facts and the closure are
  decoded through the restorer boundary, so each failure path has a test.
- The `encoded_bytes` count of `review.capture-side` keeps counting only the
  document payloads, so it stays comparable with earlier runs.
- The packing runs on the capture workers, after each view's encoding and
  before its charge. The replays of `CapturedGeneration` and the base reader
  pack serially. They do not run in the main path of `build` or `publish`.

## Milestone 1: Packed views

Depends on: none

New `mokly-graph` types hold a kept view's packed parts. A capture does not
use them yet.

- [x] Write the failing tests first: a packed view restores the exact
      artifact and usage of its `EncodedView`, with every enum variant and
      each optional field as `None` and as `Some`. A packed closure unpacks
      the exact closure. The allocator-block function gives hand-worked
      sizes, and a `mokly-cli` test compares it with `mi_usable_size`.
- [x] Add the private facts and closure record types, the packed view, the
      packed closure, and the allocator-block function.
- [x] Move the payload reader of `EncodedView::restore` into a function
      that both restores use.
- [x] Run `cargo nextest run -p mokly-graph` and the early repository check.

## Milestone 2: Captures keep packed views

Depends on: 1

The capture input, the capture, and its reads use the packed types. The
charge becomes honest.

- [x] Write the failing capture test first: a capture keeps a view whose
      plain usage passes the room and whose packed form fits. Add the
      fallback cases for a facts or closure decode failure.
- [x] Pack each encoded input in `EncodedComparisonDocument`, and charge it
      with the packed sizes.
- [x] Keep packed views in `CapturedView`. Decode the usage, the closure, and
      the restored artifact through the restorer boundary. Read the source
      when a decode fails.
- [x] Keep the collector's views in route order without half-full nodes,
      and build the final map of kept views in one pass. Charge both
      through the one shared charge function.
- [x] Update the tests that build captured views or check charges.
- [x] Update the capture paragraphs of the `mokly-compare` README, among
      them the usage read that now decodes, and the entry points in
      `crates/mokly-graph/code.md`.
- [x] Record option J, the packed form for the compact tier of the render
      cache, and the style charge, whose compressed buffers also keep
      doubled blocks, as follow-up items, with a fresh check of the items.
- [x] Run the targeted tests of `mokly-graph`, `mokly-compare`,
      `mokly-server`, and `mokly-cli`.

## Milestone 3: Proof on Conductive and the example

Depends on: 2

- [x] Build `main` and the branch in separate worktrees and target
      directories.
- [x] Compare the full static output, stdout, and stderr of a cold
      Conductive #709 build of both, byte for byte. Do the same for
      `examples/basic`. Evidence: `.context/capture-packed-views/proof/`.
      The stderr of #709 differs only in the count of a React development
      warning that Conductive's components print once for each sidecar
      process that renders them. The performance orchestrator accepted
      that difference on 2026-12-03.
- [x] Compare the capture counts, the renders of each phase, the CPU time,
      the peak memory, and the lowest `MemAvailable` of both.
- [x] Report the official E2B check of the performance orchestrator: 3
      interleaved pairs in `mokly-build-v11` of the branch merged with
      `main` 1a86f5182 against that `main`. Design call, 2026-12-03: this
      workspace runs no E2B pairs of its own, because the official check
      runs the same pairs on the same merge and decides. Result, 2026-12-03:
      the whole build was 155 s (32.8%) shorter on the mean, shorter in 3 of
      3 pairs, the output digests were equal in 3 of 3, and the lowest
      `MemAvailable` was 198 MiB higher on the mean.
- [x] Update the counts of dropped and uncaptured views in the three
      follow-up items that the decision names under **Related**, from the
      measured counts.

## Milestone 4: Verification, commit, review, and pull request

Depends on: 1, 2, 3

- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
      The gate ran once on `b4db15536`: the repository, viewer, native, and
      browser suites passed, and the cloud phase could not start, because
      this machine has no Terraform. The targeted tests ran again after
      each fix round.
- [x] Commit with Conventional Commits and push the branch. Send the SHA to
      the performance orchestrator.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.
