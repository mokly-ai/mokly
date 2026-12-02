# Snapshot capture renders fewer documents, in parallel

Status: Active. On branch `calummoore/conductive-snapshot-capture-5knn`, no
pull request yet. The implementation waits for the merge of workspace 443
("comparison copies by reference", branch
`calummoore/comparison-copies-by-reference-nvrk`). Decision 1 has its
answer, option D. The pull request that completes the work deletes this
plan, as the `plans` skill says.

A `build` or `publish` with Changes writes one comparison generation in its
`review.capture` span, inside `output.stage`. After workspace 443, the
generation holds the before side only. The writer renders every before
document again, one at a time, and it reads the head document of each
eligible view to set the `sameDocument` marker of the entry detail. On
Conductive pull request #709, the orchestrator measured `review.capture` at
764 s of a 2,539 s timed build in the E2B template `mokly-build-v11`, with
11,764 sidecar renders at a render concurrency of 0.82, although no view
changed. This plan makes the writer render only the documents that it
needs. Design call 6 dropped the parallel reads. The output bytes, the
markers, and the warnings stay the same. A build that fails reports its first
error in one fixed order, which design call 7 sets.

The plan does not cover the page writes of `output.stage` (workspace 464),
the view comparison (workspace 463), the head and base captures (workspace
465), or a render store or disk cache (workspace 449). Evidence lives under
`.context/snapshot-capture/`.

Contract owners:

- [Comparison serving](../docs/protocol/mokly-comparison-serving.md):
  "Before Side Of A Build" and "Base And Head Capture".
- [Export](../docs/protocol/mokly-export.md): "Output Transaction", the
  memory rule of assembly.
- The READMEs of [`mokly-static`](../crates/mokly-static/README.md) and
  [`mokly-compare`](../crates/mokly-compare/README.md).

## Measurements

Workspace computer, 4 vCPU, 7.9 GB, Conductive #709 with `--debug-timings`,
cold caches. The evidence is `.context/snapshot-capture/measurements.md`.

- Workspace 443 at `08d1344de` (Milestone 3): the build took 1,498 s.
  `review.capture` took 200 s. It restored 986 before documents from the base
  capture and rendered the other 5,882 on a sidecar, one at a time, at a render
  concurrency of 0.78. The documents took 193 s. The resources, the public
  files, the faces, the previews, and the details took about 7 s.
- All 6,868 before documents have the same bytes as their current pages
  without the probe parts. No before document holds an `iframe`, `object`, or
  `embed` element. So the generation of workspace 443 needs no before document
  on this pull request.
- The same build with a scratch copy of the head read of Milestone 5 of
  workspace 443 took 1,552 s. Its `review.capture` took 370 s and made 11,764
  sidecar renders: 5,882 before documents and 5,882 head documents. The other
  986 routes restored on both sides. No head read hit the render cache after
  the before read of its route, so no route had the same document key on both
  sides. This matches the 11,764 renders of `main` on E2B.
- The official check of the orchestrator on E2B `mokly-build-v11` ran three
  untimed pairs of #709, the control `88c63463a` against `10379ccb7`: 2,272 s
  against 1,576 s, 2,087 s against 1,565 s, and 2,211 s against 1,588 s. The
  mean is 614 s shorter, every pair is shorter, the 11,645 output files are
  equal, and the lowest MemAvailable is 55 MiB lower on the mean.
- One render at a time already kept 59 % of the 4 CPUs busy, because the core
  composes while the sidecar renders. The page writes read through the
  ordered stream at a render concurrency of 1.50 with 71 % CPU busy: 28 ms of
  wall time per render, against 34 ms one at a time. So parallel reads alone
  save about a sixth of the render time on this machine, and at most about
  two fifths. The large gain needs fewer renders.

## Design

Terms used below:

- **Writer:** the code that writes the comparison generation of a build:
  `comparison_output::append` and `comparison_files` in
  `crates/mokly-static/src/`.
- **Equal document:** a before document whose route also exists on the
  head side and whose bytes equal the head document at that route. The
  current page is that head document plus the frame probe parts.
- **Deferred route:** a before route whose document the writer of workspace
  443 does not write in its first pass, because the document is equal. The
  writer writes it at the end only when another before document or a copied
  public file embeds it, or when the scan keeps every before snapshot.
- **Ordered stream:** `RenderGeneration::schedule_comparison_stream`. Workers
  render up to twice the worker count of documents ahead, the sidecar
  capacity limits the renders, and the calling thread consumes each result in
  route order. The page writes use it since #639.

### What the writer reads

The writer of workspace 443 (Milestone 6 at `2b3abade3`) reads in route
order, one document at a time:

1. Each before document, to write it, to compare its bytes, and to collect
   the routes that it embeds. On Conductive most of these documents miss the
   base capture and the render cache, so each one is a sidecar render.
2. The head document of each eligible view, page, and Markdown document, to
   compare its bytes with the before document. A view with equal bytes gets
   `sameDocument`. Most of these documents also miss the head capture and the
   render cache.

It defers the write of each equal document that no earlier document embeds.
It keeps the bytes of a deferred document in a 16 MiB buffer and spills the
rest into a scratch folder of the private stage. At the end it writes each
deferred document that a before document or an authored public HTML file
embeds, and it removes the scratch folder. On Conductive #709 the 6,868 before
documents hold 342.6 MiB, so the scan spills about 327 MiB. In `publish` the
private stage is in the `/tmp` memory disk.

The view comparison (`review.compare-views`) already holds both documents of
every compared view, at the same time. So it can record each fact that the
writer needs, without a render. Decision 1 chose option D. The writer keeps
the eligibility rules of workspace 443, and it takes the byte equality from
`same_document` instead of a head read. Each before route then takes one of
three paths, decided before any read:

- **Write:** the route is not an equal document under those rules. The
  writer renders it, collects its embedded routes, and writes it.
- **Inspect:** the route is an equal document with `before_embed_markup`. The
  writer renders it and collects its embedded routes. It writes it when an
  earlier document embeds it, and defers it with its bytes otherwise, as
  workspace 443 does.
- **Skip:** the route is an equal document without `before_embed_markup`. The
  writer reads nothing and defers the route without bytes. It holds no
  frame element and no `base` element, so its scan would find nothing.

At the end the writer writes each deferred route that a before document or an
authored public HTML file embeds. It writes every deferred route when the scan
keeps every before snapshot, as the before side rule requires for an address
that the build cannot read. It renders a deferred route without bytes at
that time, also when an earlier document embeds it (design call 7). On
Conductive #709 every route takes the Skip path, so the writer renders nothing
and spills nothing.

### Parallel reads (not built)

Design call 6 dropped this part. The follow-up item
`plans/follow-ups/parallel-snapshot-renders.md` keeps it. The design below
stays as the record of the item. The writer reads the documents that it needs
through the ordered stream of the before generation, in two passes. The first pass covers every before
route that the writer reads before the resources: the Write and Inspect routes.
The second pass covers the Skip routes that the scan keeps: each one that a
before document or a copied public file embeds, or every Skip route when the
scan keeps every before snapshot. Each pass consumes its results in route
order. So the files, the markers, the deferral, and the first error stay as in
the sequential writer:

- The writer maps each graph error as `comparison_files::graph` does:
  `InputsChanged` stays `InputsChanged`, and every other graph error is a
  render error.
- A read that has not started skips after a failed write or a cancelled
  command, as in the page writes.
- A stream that ends before it supplies every document fails with the
  internal error `IncompleteDocuments`, as in the page writes.
- At most twice the worker count of rendered documents wait for their turn.
  This is the memory rule of output assembly in `docs/protocol/mokly-export.md`.
  A deferred route keeps its name, not its bytes.
- A before route that has no `DocumentComparison`, such as the route of a
  removal that the pairing does not hold, is rendered and written as today.
  This rule holds in the writer that this change built.

### Head reads and changed inputs

Under option D of decision 1, the writer makes no head read. Workspace 443
required that a failed head read fails the build. Its intent holds without
the read: the build verifies the live digest of every captured input after
assembly (`crates/mokly-cli/src/static_build.rs:204`), before installation.
So a head input that changes during the build still fails it with
`InputsChanged`. These tests prove it:

- `captured_digest_inputs_keep_no_byte_reads_and_verify_live_hashes` in
  `crates/mokly-static/src/_tests_/fingerprint_tests.rs`: the final check
  returns `InputsChanged` for an input whose live digest changed.
- `success_drains_after_staging_and_rechecks_then_installs_once` and
  `each_preinstall_failure_drains_then_abandons_and_never_installs` in
  `crates/mokly-cli/src/_tests_/static_build/sequence_tests.rs`: the check
  runs after assembly, and its failure abandons the output without an
  installation.

### Design calls

These are my calls, made on 2026-12-02 under the decision test.

1. The writer uses the ordered stream of the before generation, like the page
   writes. An unordered batch was rejected, because it changes which error a
   build with two failures reports. A window of its own was rejected, because
   the stream already applies the worker count.
2. Both passes use the same window. The second pass starts after the first
   pass, because the embedded set is complete only after every before
   document that can embed another document is read.
3. The writer keeps the generated resources, the public files, the viewer
   faces, the removed previews, and the details in their present order and on
   the calling thread. They took about 7 s of the 200 s span on Conductive, so
   a parallel read of them has little gain.
4. The parallel reads come after the fewer reads: Milestone 2 depends on
   Milestone 4. So no parallel head read is built and then removed. Under
   option D the parallel reads cover only the Write and Inspect paths and the
   deferred routes that the scan keeps: each one that a document embeds, or
   every deferred route when the scan keeps every before snapshot.
5. One list names the elements that load another document:
   `crates/mokly-html/src/embeds.rs`. The comparison computes the frame fact
   (`before_embed_markup` since design call 8) from it, and the embed collector of workspace 443 reads its attributes from
   it. So the flag can never miss an element that the collector follows. The
   collector of workspace 443 had grown to `frame` while this plan was
   written, which a second list would have missed.
6. The parallel reads are dropped on 2026-12-02. On Conductive #709 the writer
   renders no document under option D, so they save nothing there. One render
   at a time keeps 59 % of the 4 CPUs busy, and the ordered stream of the page
   writes reached 28 ms per render against 34 ms, so they would save about a
   sixth of the render time of a pull request whose views change. The
   orchestrator allowed the drop on 2026-12-02. The follow-up item
   `plans/follow-ups/parallel-snapshot-renders.md` keeps the work.
7. A Skip route that an earlier before document embeds still waits for the
   end, like every other Skip route, and the writer renders and writes it
   after the generated resources and the public files. The writer of
   workspace 443 wrote such a route in the document pass. The files of a
   build that succeeds stay the same. A build that fails at that route and
   at a later resource or public file, such as on a full disk, now names the
   later path. Both are true errors. Each path then stays decided before any
   read, which the parallel reads of the follow-up item need. Finding 1 of
   review round 1 raised it on 2026-12-02.
8. The frame fact also counts the `base` element, and its name becomes
   `before_embed_markup` (it was `before_frames`). Since workspace 443's
   review round 2 (`24f0d70da`), the scan keeps every before snapshot when a
   `<base href>` cannot be resolved, also in a document without a frame
   element. So the writer must read every equal document with a `base`
   element, and option D then keeps the output of workspace 443 in every
   case. A `base` element is not a frame, so the field has a new name, and
   `holds_embedding_element` of `crates/mokly-html/src/embeds.rs` becomes
   `holds_embed_markup`. None of the 6,868 current pages of Conductive #709
   holds a `base` or a frame element, so the change renders nothing there.
   The orchestrator approved it on 2026-12-02.

## Decisions

### 1. What the writer learns without a render

Answer (2026-12-02): option D. The performance orchestrator decided it under
Cal's performance delegation, because it is the only Medium option that
renders nothing on #709, and it adds two fields to one record with no
protocol change. Its conditions:

- The plan and the pull request description say how the intent of workspace
  443's head-read requirement holds, with the tests that prove it. See "Head
  reads and changed inputs".
- The generation, its markers, and every written file stay byte-identical to
  the `main` that contains workspace 443, on Conductive #709, on
  `examples/basic`, and on one Conductive pull request with changed views, so
  that a false `same_document` is covered.
- Before Milestone 3, read the branch of workspace 463 for changes to the two
  `mokly-compare` files. The branch that merges second merges `main` and
  resolves the overlap. The change stays small.
- No product code before workspace 443 merges.

Note (2026-12-02): Milestone 1 still corrects one protocol sentence, the list
of the readers of the head capture, because the comparison output reads no
head document. Finding 4 of review round 1 raised it.

The options check of 2026-12-02 added options F and G, changed the root
question, and moved the wider fix from E to F. Its report is
`.context/snapshot-capture/options-check-1.md`. The recommendation stays D.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-compare/src/comparison_types.rs:30`,
  `crates/mokly-compare/src/comparison_consumer.rs:182`, and the writer of
  workspace 443 in `crates/mokly-static/src/comparison_files.rs`.
- **Terms:**
  - **`DocumentComparison`:** the record of one compared document in the
    comparison result: its routes, its review state, and its evidence.
  - **Document key:** the input hash of a document plan. The render cache,
    which both sides share, serves one rendered document for one key.
- **Background:** Three stages read every document before the writer: the
  base and head captures, the view comparison, and the page writes. Only the
  view comparison holds the before and the head document of a view at the
  same time. The comparison result keeps no fact about their bytes. So the
  writer of workspace 443 renders each before document again, and its
  Milestone 5 reads the head document of each eligible view to set
  `sameDocument`. Its design call 15 rejected carrying the comparison's
  `equal_document` flag into the result, because the comparison crate is
  shared with Serve and the flag needs equal retained metadata. On
  2026-12-01, Cal told workspace 443 that a failed head read must fail the
  build. With options C to G, the writer makes no head read. The marker then
  comes from reads of the same build that succeeded. An input that changes
  during the build still fails it at the final input check of
  `output.recheck`.
- **Problem:** On Conductive #709 the writer makes 11,764 sidecar renders,
  5,882 before documents and 5,882 head documents, to write a generation that
  needs no document. Each of these documents was read a few minutes earlier.
- **Impact if no action:** `review.capture` keeps a cost that grows with the
  catalogue and not with the change: 370 s of a 1,552 s timed build on a
  4 vCPU computer. Parallel reads alone cut about a sixth of it.
- **Root question:** Which stage records the two facts that the generation
  needs about each before document, at a read that the build already makes:
  is it equal to its head document, and which documents does it embed?
- **Options:**
  - **A.** Change no other stage. The writer keeps each read of workspace 443
    and runs it in the ordered stream. A worker compares the two documents
    and keeps only the before document, so the memory rule holds. Renders on
    #709: 11,764. Effort: Medium.
  - **B.** Change no other stage, and use document keys. A route whose before
    and head plans have the same document key is an equal document, as the
    render cache already assumes. The writer reads neither document of such
    a route, and it scans the current page of each deferred route in the
    stage for a frame element. Other routes keep the reads of A. On #709 no
    route has equal keys, so it renders 11,764. Effort: Medium.
  - **C.** Add `same_document` to `DocumentComparison`: both sides have the
    route, and the two documents have equal bytes. The comparison sets it
    from the two documents that it holds. The writer sets the marker from it
    and reads no head document. It still renders each before document, to
    write it or to look for embedded documents. Renders on #709: 5,882.
    Effort: Medium.
  - **D.** C, and add `before_frames` to `DocumentComparison`: the before
    document holds an `iframe`, `object`, or `embed` element. The writer
    renders an equal document only when the flag is set, or when another
    before document embeds it. The deferral of workspace 443 stays. Renders
    on #709: none. Effort: Medium.
  - **G.** B, and the page writes keep a byte digest and a frame flag of each
    current document. The writer reads no head document. It renders the
    before document of each route without equal keys. It changes
    `assembly_views.rs` of workspace 464. Renders on #709: 5,882. Effort:
    Medium.
  - **E.** C, and record the routes that each before document embeds, with
    one parser that the comparison and the writer share in `mokly-html`. The
    writer knows each embedded route before it starts, so it needs one pass.
    It drops the deferral that Cal asked a parallel writer to keep, and it
    moves the parser of workspace 443. Renders on #709: none. Effort: Large.
  - **F.** The base and head captures keep a byte digest and a frame flag of
    each document that they encode, also of each one that they drop. A new
    `RenderGeneration` method gives the facts to the writer, which compares
    the two digests of each route and keeps the deferral. The view comparison
    does not change. It changes the capture code of workspace 465 and the
    capture rule of `docs/protocol/mokly-comparison-serving.md`, about 1 MB
    for each side inside the 256 MiB bound. Each checking wrapper must
    forward or decline the method. A base without a capture gives no facts,
    so the writer reads as under A. Renders on #709: none. Effort: Large.
- **Left out:**
  - Carry the comparison's `equal_document` flag. The orchestrator of
    workspace 443 named it as an idea on 2026-12-02, after its design call 15
    had rejected it for its own milestone. It is true only for the 986 views
    that the base capture kept, and the head capture keeps the same 986
    views, so their head reads are already restores without a render. It
    fails the goal.
  - Compare a digest of the before document with the probe parts against the
    digest of the current page. The probe parts carry usage and link data
    that equal bytes do not fix, so a marker could differ from the byte rule.
  - Write the before documents during the comparison. The comparison ends
    before the `--strict` check, and the stage opens after it, because a
    warning must fail the build before any write. A copy on disk belongs to
    workspace 449.
  - A larger base capture, so that more before documents restore without a
    render. It breaks the 256 MiB bound and the memory rules.
- **Wider fix:** F. Its facts belong to each document of each side, so they
  do not depend on what the view comparison reads, pairs, or records. It
  also keeps the deferral.
- **Previous examples:** The unmerged plan at commit `181e44f2` on branch
  `conductor/dedup-4-skip-equal-before-snapshots` proposed `same_document` on
  `DocumentComparison` on 2026-10-27, because "the function already holds
  both artifacts, so the check adds no render". #639 moved the page writes to
  the ordered stream on 2026-12-01.
- **Recommendation:** D. It is the only Medium option that renders nothing on
  #709, with two small fields in one record. F protects the codebase best, at
  a larger cost in the files of workspace 465.
- **Action:** ask the user, because Cal asked to see each change in
  `crates/mokly-compare` first, which workspace 463 also changes, and the
  options with no such change render 5,882 or more documents on #709.

## Milestone 1: Documentation and protocol

Depends on: 4, and the merge of workspace 465 or the orchestrator's order of
the two branches. The orchestrator's order (2026-12-02): the branch that
merges second writes the sentence on the page that `main` has then.
Workspace 465 will probably merge first, so the sentence goes to
`docs/protocol/mokly-comparison-capture.md`. Check `main` before the edit.

State that the comparison output reads no head document, under option D of
decision 1. The parallel reads are dropped, so the window sentence stays.
Workspace 465 moves the capture rules to `docs/protocol/mokly-comparison-capture.md`.
Write the text against the page that `main` has at that time.

- [x] The rule that lists the readers of the head capture: "The comparison
      output reads the base capture, and the head capture of each view that it
      compares byte for byte" becomes a rule that the comparison output reads
      only the base capture. Done on 2026-12-02 in
      `docs/protocol/mokly-comparison-serving.md` (finding 8 of review round
      2, option B), because workspace 443 changes the same sentence and the
      branch that merges second resolves it on the page that `main` has then.
- [ ] When `main` holds workspace 465's `docs/protocol/mokly-comparison-capture.md`
      at the merge of `main`, carry the sentence onto that page.
- [x] Check that the memory rule of `docs/protocol/mokly-export.md`, "Output
      Transaction", still holds without a change. It holds: the comparison
      output still holds at most 16 MiB of before documents, and under option
      D it holds the bytes of the Inspect routes only.
- [ ] Run `npm run format:check`, `npm test -- tests/markdown_links.test.ts`,
      and `cargo xtask check --suite repository`. Evidence:
      `.context/snapshot-capture/m1-checks.md`.

## Milestone 2: The writer reads in parallel

Dropped on 2026-12-02 under design call 6. The follow-up item
`plans/follow-ups/parallel-snapshot-renders.md` keeps the work.

## Milestone 3: The comparison records the writer's facts

Depends on: 1

- [x] Read the branch of workspace 463,
      `calummoore/conductive-compare-views-in-parallel-3fub`, for changes to
      `comparison_types.rs` and `comparison_consumer.rs`. Keep this change
      small. The branch that merges second merges `main` and resolves the
      overlap.
- [x] Write the tests first: an engine test in `crates/mokly-compare/tests/`
      with an unchanged view, a changed view, a moved entry, a removed view,
      and a page that embeds a view, which asserts the new fields of each
      document. A test that `render` and `comparison_document` give equal
      bytes for a source generation and for a capture, unless a named test
      already proves it.
- [x] Add `same_document` and `before_frames` to `DocumentComparison`
      (`crates/mokly-compare/src/comparison_types.rs:30-44` on `41d89192c`)
      and set them where `Consumer::consume` builds the record
      (`crates/mokly-compare/src/comparison_consumer.rs:181-192`), from the two
      artifacts that it already holds. Update the test records at
      `crates/mokly-compare/src/_tests_/projection/support.rs:80`,
      `crates/mokly-compare/src/_tests_/reuse/weight_tests.rs:80`,
      `crates/mokly-compare/src/_tests_/own_rule_sources_tests.rs:72`, and
      `crates/mokly-server/src/_tests_/comparison_support.rs:100`. Change no
      other file of `crates/mokly-compare` or `crates/mokly-server`.
- [x] Update `crates/mokly-compare/README.md`.
- [x] Run `cargo nextest run -p mokly-compare` and the Serve tests that build
      a `DocumentComparison`. Evidence: `.context/snapshot-capture/m3-checks.md`.
- [ ] When PR #654 of workspace 463 merges, merge `main` and rerun the tests of
      `crates/mokly-compare`.

## Milestone 4: The writer reads only what it needs

Depends on: 3

- [x] Write the tests first: for an equal view, a different view, a
      stylesheet-only change, a component markup change, a moved entry, a
      renamed entry, added and removed views, an equal document with a frame
      element, an embedded document, and a route without a comparison record,
      assert the exact before reads, no head read, the generation files, and
      the markers.
- [x] The writer keeps the eligibility rules of workspace 443 and takes the
      byte equality from `same_document`, so it sets the markers and picks the
      Write, Inspect, or Skip path of each route before any read. The deferral
      of `comparison_deferred.rs` also holds routes without bytes, and the
      writer renders such a route at the end only when a document embeds it.
- [x] Move the marker tests of workspace 443 in
      `crates/mokly-static/src/_tests_/comparison/` to the comparison facts,
      with every assertion. Remove
      `a_failed_head_render_on_an_eligible_route_fails_the_before_write`,
      because it covers only the head read that option D removes. Record the
      removal and the tests of "Head reads and changed inputs" in the commit
      and the pull request description.
- [x] Run the targeted tests. Evidence: `.context/snapshot-capture/m4-checks.md`.

## Milestone 5: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Byte proofs against the `main` that contains workspace 443: every
      output file, the generation and its markers, stdout, and the Mokly
      warnings and diagnostics. Run them on Conductive #709, on one
      Conductive pull request with a small mockup edit that changes some
      views, and on `examples/basic` with the base equal to `HEAD` and with
      an older base. Add one `examples/basic` run whose base and head hold an
      equal view that embeds another view, so that the Inspect path and the
      late writes run (finding 3 of review round 1). Report the React console
      lines of the sidecars apart, because their count follows the number of
      sidecar processes. Evidence: `.context/snapshot-capture/bytes.md`.
- [ ] Untimed Conductive #709 build pairs against `main`, interleaved, with
      the peak memory and the lowest MemAvailable of each run. One `publish`
      pair with an unreachable endpoint. Evidence:
      `.context/snapshot-capture/timing.md`.
- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch. Send the SHA to
      the orchestrator.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record follow-up
      items under `plans/follow-ups/` for the rest, re-review once, and
      report. Round 1 (2026-12-02): 5 findings, all fixed. Round 2
      (2026-12-02, the re-review after the merge of workspace 443's
      `feeeae577`): 4 findings, all fixed; the wider fix of finding 6 is the
      follow-up item `plans/follow-ups/base-only-fallback-copies.md`, which
      asks the user.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      the measurements, "Head reads and changed inputs" with its tests, and
      the follow-up items that the change adds.
