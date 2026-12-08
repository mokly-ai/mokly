# Head-Only Builds In The View Pass

Status: Active. On branch `calummoore/build-head-only-builds-in-the-view-pass-a4qm`, no pull request yet. The pull request that completes the work deletes this plan and the follow-up item `plans/follow-ups/head-only-builds-view-pass.md`, as the `plans` skill says.

A head-only build is a `mokly build` or `mokly publish` with `--no-changes`, a
default-branch build of Mokly Cloud, or a build whose base preparation makes
Changes unavailable. On `main` at `dd92c9bca`, such a build renders every head
view into a bounded head capture of 256 MiB, runs the strict check, and only
then writes. The page writes read each view again. A view that the capture
dropped renders a second time when the render cache no longer holds it. Builds
with Changes write each view during the
[view pass](../docs/protocol/mokly-build-pass.md) since #734 of 2026-12-03.

Cal chose this change on 2026-12-05, in his words "3 = C": head-only builds
render, validate, and write each view at its turn in the view pass, with no
base side and no head capture. The rejected options, from the follow-up item:
keep the parallel second render of #639, let the head capture spill dropped
views to a private disk store, let the render store serve dropped views, a
larger capture bound, and a disk tier for the render cache. The reason: each
view renders and writes once, memory does not grow with the catalogue, and all
builds follow one flow. On 2026-12-05 Cal also decided that agents use the
latest rules on `main`. Where the follow-up item and a protocol section
differ, the section on `main` wins. #746 wrote the rules of this change into
the protocol pages, with status lines that link the follow-up item.

The performance orchestrator set these rules for the branch on 2026-12-07, for
Cal: the same output bytes as `main` on Conductive and on `examples/basic`,
for static files, published files, warnings, and diagnostics; the peak memory
of the whole build at most 2% above `main` on the mean of the pairs; the
lowest MemAvailable at most 200 MiB below `main` in any pair; no new timeout,
retry, or sleep; and no skipped or weakened test. A build with Changes whose
base preparation works keeps its flow, its output, its counts, and its speed.
Out of scope: the progress lines and the timing records of builds with Changes
(`plans/follow-ups/view-pass-progress-and-timings.md`), Serve and its base
capture, and the render store.

Contract owners:

- [Build view pass](../docs/protocol/mokly-build-pass.md) and its
  [closing work and failures](../docs/protocol/mokly-build-pass-closing.md).
- [Base and head capture](../docs/protocol/mokly-comparison-capture.md) and
  [comparison serving](../docs/protocol/mokly-comparison-serving.md).
- [Static build](../docs/protocol/mokly-export.md),
  [runtime](../docs/protocol/mokly-runtime.md), and
  [CLI progress](../docs/protocol/mokly-terminal-progress.md).
- [Review timing records](../docs/protocol/mokly-review-timings.md) and
  [startup diagnostics](../docs/protocol/mokly-timings.md).
- [Rust core builds](../docs/architecture/rust-core-builds.md).
- The READMEs of [mokly-cli](../crates/mokly-cli/README.md),
  [mokly-compare](../crates/mokly-compare/README.md),
  [mokly-static](../crates/mokly-static/README.md), and
  [mokly-graph](../crates/mokly-graph/README.md).

## Design

The protocol pages state every rule below since #746. This section gives the
mechanics and the design calls. Each design call is my call of 2026-12-07.
None passes the decision test of the `decisions-and-findings` skill, because a
rule on `main` or the behaviour of `main` settles it.

### The head-only pass

- `Comparison::head_pass` runs the pass in a new file of `mokly-compare`. It
  has no default body, so each decorator must forward it: `CountedComparison`
  in the CLI and the reuse `Attempt` of Serve. `ChangesService::head_pass`
  takes the place of `ChangesService::capture_head`, through `Changes` and
  `PhasedChanges`. My call: the follow-up item proposed a method without a
  default body on `Comparison` or `RenderGeneration`. `Comparison` keeps the
  seam of `capture_head`, so the CLI unit tests mock one method. On
  `RenderGeneration`, seven implementations would need a method that only the
  session can run.
- The input holds the head generation, the sink of the stage writes, and an
  optional `PassProgress` observer. The engine takes the session through
  `view_pass_session()`. A generation without a session fails with
  `ViewPassUnsupported`, as in the pass of a Changes build.
- Views enter the window in route order. The window holds at most twice the
  worker count of views, through the ordered stream of the render workers,
  which the page writes of head-only builds use on `main`. The sidecar
  capacity limits how many render at once. The pass has no pass threads, no
  slot read limits, and no lead reads, under the
  [window rule](../docs/protocol/mokly-build-pass.md#window).
- Each worker task reads and validates one view through a `ViewValidation`,
  which keeps the facts that the closing validation needs. The task holds the
  checked document until its turn. At its turn, the calling thread writes the
  view through the sink: the head page, and the usage of the view for its
  detail.
- After the first head failure, the pass writes no more files. It keeps
  reading and validating every other view in the same window, so the closing
  validation reports every head failure in route order. My call: the pass
  never stops its stream after a failure, so a head-only build never reaches
  the serial recovery loops of the Changes pass, and
  `plans/follow-ups/failed-read-serializes-recovery-reads.md` stays an item of
  Changes builds.
- A failed stage write also stops the writes and keeps the reads. Head
  failures take precedence over the write failure. My call: the pass of a
  Changes build reads every head view after a failed write and reports head
  failures first, and on `main` a head-only build validated every view before
  its first write.
- The closing head validation is `ViewValidation::finish`. It reports the
  failures in route order, runs the cross-view anchor check and the closure
  name check, and records the closure of each view for the public files.

### The CLI and the static output

- `CatalogueBuild::write_head` takes the place of `capture_head`. It opens the
  stage through `PassStage::open`, which protects the output before the first
  stage write. It makes the head-only `ViewOutput` and calls
  `ChangesService::head_pass`. An in-memory build passes no stage and uses the
  sink that writes nothing.
- A `--no-changes` build runs `write_head`, then the `changes.classify` span
  that holds no work, as on `main`, then the strict check.
- When the base preparation makes Changes unavailable, `compare_head` returns
  that outcome, and its `changes.classify` span ends. `write_head` then runs
  directly under `output.write`, as the timing pages require. The settling of
  the unavailable result follows the pass, as on `main`: the base warnings,
  the input check, and the unavailable outcome. My call: this keeps the order
  of work of `main`. A fatal failure of the base preparation still validates
  the head with no writes and then fails, as on `main`.
- `PreparedBuild` records whether its view pass had a base side.
  `static_build` releases the idle sidecars only after a pass with a base
  side, assembles every build through `assemble_pass`, and reads the
  publication timestamp after the pass, as on `main`.
- `ViewOutput` gets a head-only constructor with no before generation, and
  `PassChanges` gets `Disabled`.

### Progress and timing records

- `CountedComparison::head_pass` publishes `0 of N` and counts each successful
  head read when the read ends, through `PassProgress`. The progress lines of
  head-only builds stay as on `main`. After an unavailable base preparation,
  the count still shows under `Comparing with <base>`, until the progress item
  changes those lines.
- The pass span `output.views` runs directly under `output.write`. Its start
  record gives `leadViews: 0` and `leadPeakBytes: 0`. Its `counts` and `end`
  records carry `views`, `headDocuments`, `baseDocuments`, `sharedRenders`,
  `headRenders`, `baseRenders`, `headReadMs`, `baseReadMs`, `comparisonMs`,
  `writeMs`, `leadViews`, and `leadPeakBytes`. A pass with no base side
  carries no root totals. A `render.cache` counts record with the phase
  `output.views` comes before its end record. The span starts with status
  `error` and records `ok` only after successful work. My call: the timing
  pages give the totals but not their record names, and they call the counts
  diagnostic details. The progress item reuses these names for the pass of a
  Changes build.
- `headRenders` counts the successful head reads that composed their
  document, not the reads that the render cache served. `sharedRenders`
  counts the documents that took the render of the other side, zero with no
  base side. My call: `ViewValidation` counts its reads by source, so the pass
  of a Changes build can give its base totals the same way.
- `build` and `publish` emit no `review.capture-side` span. Serve keeps its
  base capture span.

### Constants

- The 256 MiB bound of the lead buffer stays, as a constant of the lead
  buffer. `DEFAULT_HEAD_CAPTURE_BYTES` goes with the head capture. My call:
  same value, and no capture keeps the old name.

Replaced ways:

- Head capture of head-only builds → the head-only view pass. Consumers:
  `CatalogueBuild::capture_head` and its calls in `build_prepare.rs` and
  `build_changes.rs`, the `capture_head` methods of `ChangesService`,
  `Changes`, `PhasedChanges`, `Comparison`, and `CountedComparison`,
  `CaptureSide`, `DEFAULT_HEAD_CAPTURE_BYTES`, and the tests of Milestone 4.
  Moved in Milestones 3 and 4. Deleted in Milestone 5.
- Head-only page writes that read each view again →
  `Assembler::assemble_pass` after the pass. Consumers: `Assembler::assemble`,
  `assembly_views::write` with its `Reads` and `Writes`, the head-only
  branches of `static_build.rs`, and the tests of Milestone 4. Moved in
  Milestone 4. Deleted in Milestone 5.
- Capture observers → `PassProgress` and the counter of
  `CountedComparison::head_pass`. Consumers: `CaptureObserver`,
  `RenderWorkers::capture_observer`, the observer of the capture jobs,
  `CountedWorkers`, the forward of `CancellableWorkers`, `CaptureCounts` with
  its `Pass` guard, `Services.counts` with `capture_reporting`, the dead
  `CountedComparison::capture_base`, and the tests of Milestone 4. Moved in
  Milestone 4. Deleted in Milestone 5.
- The head `review.capture-side` span of builds → `output.views`. Consumers:
  `tests/static_capture_timing.test.ts` and the head side of
  `tests/helpers/capture_timings.ts`. Moved in Milestone 4. Deleted in
  Milestone 5.
- The strict check and the output protection after the head capture → the
  closing work and `PassStage::open`. Consumers: the head-only branches of
  `build_prepare.rs` and `static_build.rs`, and their tests. Moved in
  Milestone 4. Deleted in Milestone 5.

## Milestone 1: Documentation and protocol

Depends on: none

The protocol pages and the architecture page state the rules of this change
since #746. No requirement changes. Milestone 6 removes the status lines when
the behaviour exists.

- [x] Check each rule of the pages that the **Done when** slot of the
      follow-up item names against the design of this plan. No gap needs a
      decision.

## Milestone 2: Red tests

Depends on: 1

Add each new signature first, with a body that returns a wrong value. Then add
each test and see it fail on an assertion about the behaviour. Save the
failing output under `.context/head-only-builds-view-pass/red/`.

The first implementor session stopped on a rate limit on 2026-12-07, and the
retry completed the milestone on 2026-12-08. The failing output is in
`.context/head-only-builds-view-pass/red/`, and the orchestrator's check is in
`.context/head-only-builds-view-pass/check/m2-orchestrator/`.

- [x] Add the stubs: `Comparison::head_pass` with its input and
      `PassProgress`, `ChangesService::head_pass` with the forwards of
      `Changes`, `PhasedChanges`, `CountedComparison`, and the reuse
      `Attempt`, the head-only `ViewOutput`, `PassChanges::Disabled`, and the
      pass kind of `PreparedBuild`.
- [x] Engine test in `crates/mokly-compare/tests`: with one worker and five
      views, the page of the first view is written before the read of the
      third view ends, and the pages are written in route order.
- [x] Engine test: after a head failure the pass writes no more pages, reads
      every other view, and reports every failure in route order.
- [x] Engine test: a failed stage write stops the writes, the pass reads every
      view, a head failure takes precedence, and with no head failure the
      write error returns.
- [x] Engine test: a cancelled command renders and writes no view.
- [x] Engine test: the progress counts each successful head read once and no
      failed read.
- [x] `static_build` test: a head-only build protects the output and opens the
      stage inside the pass, before its first write, releases no idle
      sidecars, and assembles with `PassChanges::Disabled`. After an
      unavailable base preparation, it assembles with
      `PassChanges::Unavailable` and releases none.
- [x] `CatalogueBuild` test: `--no-changes` opens the stage before
      `head_pass`, and a strict warning fails after the pass, with the stage
      open, so `static_build` abandons it.
- [x] `CatalogueBuild` test: an unavailable base preparation runs
      `head_pass` with the stage and returns `BuildChanges::Unavailable`.
- [x] `render_counts` test: `CountedComparison::head_pass` publishes `0 of N`
      and one count for each successful read.
- [x] Node timing test: a `--no-changes` build and a build with an
      unavailable base emit `output.views` directly under `output.write`, with
      the totals above, its `render.cache` record, every `render.document`
      under it, and no `review.capture-side`.

## Milestone 3: The head-only pass

Depends on: 2

The implementor finished on 2026-12-08. Its logs are in
`.context/head-only-builds-view-pass/m3/`, and the orchestrator's check is in
`.context/head-only-builds-view-pass/check/m3-orchestrator/`.

- [x] Implement `Comparison::head_pass` on `Engine` in a new file of
      `mokly-compare`: the window, the reads, the writes, the failure rules,
      the closing validation, and the `output.views` span with its totals.
- [x] Count the reads of `ViewValidation` by source in `mokly-graph`.
- [x] Run `cargo nextest run -p mokly-compare` and
      `cargo nextest run -p mokly-graph`.

## Milestone 4: CLI, static output, and moved tests

Depends on: 3

The implementor finished on 2026-12-08. Its logs are in
`.context/head-only-builds-view-pass/m4/`, and the orchestrator's check is in
`.context/head-only-builds-view-pass/check/m4-orchestrator/`. The test of two
overlapping reads could not move to `assemble_pass`, which reads no views, so
Milestone 5 adds it to the engine tests.

- [x] Add `CatalogueBuild::write_head`, and send `--no-changes` and the
      unavailable base preparation through it.
- [x] Record the pass kind in `PreparedBuild`. Make `static_build` release
      idle sidecars only after a pass with a base side, and assemble every
      build with `assemble_pass`.
- [x] Add the head-only `ViewOutput` and `PassChanges::Disabled`.
- [x] Feed the render count from `CountedComparison::head_pass`.
- [x] Emit the `output.views` records: the stage filter, the field names, the
      `counts` and `end` records, and the `render.cache` phase.
- [x] Move these tests to the pass, with every assertion:
  - [x] `crates/mokly-cli/src/_tests_`: the `capture_head` clause of
        `build_tests.rs` and its users in `build_tests.rs` and
        `changes_failure_tests.rs`; the capture of `cache_codec_trace_tests.rs`
        and of `crates/mokly-cli/tests/packed_capture_heap_tests.rs`, to the
        base capture; the synthetic head capture span of
        `cache_trace_tests.rs`, to `output.views`; and the order of
        `static_build/` (`mocks.rs`, `support.rs`, `sequence_tests.rs`,
        `ready_tests.rs`, `interrupt_tests.rs`), with the stage opened inside
        the pass.
  - [x] `render_counts_tests.rs` with `render_count_support.rs`: the plan
        total, the failed read, the interrupt, and the parallel reads, through
        `CountedComparison::head_pass`.
  - [x] `crates/mokly-static/src/_tests_`: `assembly_tests.rs` and
        `assembly_view_usage_tests.rs`, through `assemble_pass` with a
        head-only `ViewOutput`. The route order, the failure order, the early
        end, and the cancellation of `assembly_views_tests.rs` and
        `assembly_views_stop_tests.rs`, to the engine tests of the pass.
  - [x] `crates/mokly-compare/src/_tests_`: `capture_packed_retention_tests.rs`
        and `comparison_capture_tests.rs`, to the base capture.
  - [x] `crates/mokly-cli/tests/build_tests.rs`: rename
        `warnings_print_once_and_strict_fails_before_any_write` for the strict
        failure before installation, with every assertion.
  - [x] `tests/static_capture_timing.test.ts`: to `output.views`, with its
        parent, its order before `changes.classify`, and the parent of every
        `render.document`.
  - [x] `tests/static_recovery_process.test.ts` and
        `tests/static_recovery_signals.test.ts` with their snapshots: the
        first stage write is now a page of the pass, not `index.html`.
- [x] Run `cargo nextest run -p mokly-cli`,
      `cargo nextest run -p mokly-static`, and
      `npm test -- tests/static_*.test.ts`.

## Milestone 5: Delete the replaced ways

Depends on: 4

The implementor finished on 2026-12-08. Its logs, the deletion record, and the
searches that prove each deletion dead are in
`.context/head-only-builds-view-pass/m5/`, and the orchestrator's check is in
`.context/head-only-builds-view-pass/check/m5-orchestrator/`.

- [x] Add the engine test of two overlapping reads of the pass, before the
      deletion of the old page writes and their test of overlapping reads.
- [x] Delete in `mokly-compare`: `Comparison::capture_head`,
      `ChangesService::capture_head`, `Changes::capture_head`, `CaptureSide`,
      and `DEFAULT_HEAD_CAPTURE_BYTES`. Give the lead buffer its own 256 MiB
      constant. Correct the doc of `compare_captured`, which names a build
      capture of the head.
- [x] Delete in `mokly-cli`: `CatalogueBuild::capture_head`,
      `PhasedChanges::capture_head`, `CaptureCounts` with `Pass`, the observer
      `RenderedDocuments`, `CountedComparison::capture_head` and
      `capture_base`, `CountedWorkers`, `Services.counts` with
      `capture_reporting`, the forward of `CancellableWorkers`, and the
      head-only branches of `static_build.rs`.
- [x] Delete in `mokly-graph`: `CaptureObserver`,
      `RenderWorkers::capture_observer`, and the observer of the capture jobs.
- [x] Delete in `mokly-static`: `Assembler::assemble` and
      `assembly_views::write` with `Reads` and `Writes`.
- [x] Delete the tests that cover only the removed behaviour, under the
      removal rule of the `testing` skill, with the reason of each:
      `build_capture_tests.rs` except its base preparation test,
      `head_capture_records_the_head_side`,
      `counted_workers_forward_prefetch_to_the_inner_workers`, the count tests
      of the base capture, the early base renders, the capture fallback, and
      the capture start, `a_failed_write_stops_reads_that_have_not_started`,
      `assembly_views_support.rs`, the equal-bound line of `bound_tests.rs`,
      and the head side of `tests/helpers/capture_timings.ts`.
- [x] Run the deletion audit of the `git-commit` skill. Save the searches that
      prove each deletion dead under `.context/head-only-builds-view-pass/`.

## Milestone 6: Docs, status lines, and follow-up items

Depends on: 5

The docs implementor finished on 2026-12-08, with a fresh check of the changed
items by a second-pass agent. It also renamed the capture page and section to
"Base Capture". Its records are in `.context/head-only-builds-view-pass/m6/`.

- [x] Update the READMEs of `mokly-cli`, `mokly-compare`, `mokly-static`, and
      `mokly-graph`, and `crates/mokly-graph/rendering.md`, `cache.md`, and
      `workers.md`.
- [x] Remove the parts of the status lines that link the follow-up item, on
      the pages that its **Done when** slot names.
- [x] Update each follow-up item that names the deleted code or the
      follow-up item. Delete each item that this change fixes. Run the fresh
      check of the `plans` skill over the changed items.
- [x] Delete `plans/follow-ups/head-only-builds-view-pass.md`.

## Milestone 7: Verification

Depends on: 5, 6

- [x] Run the targeted tests and `cargo xtask check --suite repository`.
- [x] Prove the same output bytes as `main`, as the measurement below says:
      Conductive #709 at `fa86dd8b1` with `--no-changes`, with
      `--base 9d94cdcc`, and with a base that makes Changes unavailable, and
      `examples/basic`.
- [x] Measure the peak memory, the lowest MemAvailable, and the render counts
      against the bars that the performance orchestrator fixes.
- [x] Run the complete gate, `cargo xtask check`.

The measurement. The performance orchestrator chose option A of this plan's
item 1 on 2026-12-07, with the changes below, and fixed the bars before any
data. The other options were E2B pairs run by this branch, and a local check
of the output alone with the memory checks on E2B.

- Arms: `main` at `678f5c307`, the merge base of the measured source, and the
  final source of this branch, each in its own worktree and Cargo target
  directory, with a release core and the built `packages/mokly/dist` installed
  over `node_modules/@mokly` of one Conductive checkout at `fa86dd8b1`.
- The unavailable base, which the performance orchestrator accepted on
  2026-12-07 for both arms: the base `U`, `db01732b0`, is `9d94cdcc` with
  `mokly.config.json` replaced by `{invalid`. The head `H′`, `b2599e0dd`, has
  the tree of `fa86dd8b1` and the parents `fa86dd8b1` and `U`, so the merge
  base is `U`. The build runs at `H′` with `--base` naming `U`. A build of
  `main` showed `Changes unavailable · base validation failed`. The parent of
  `1b50a5d43` did not serve, because a base with no Mokly configuration is an
  empty catalogue, so every entry is added.
- Each run is a cold build in a systemd user unit with `MemoryMax=6800M` and
  `MemorySwapMax=1500M`, one heavy job at a time. The unit reads its own
  `memory.peak`, and a sampler reads MemAvailable every 200 ms.
- Runs: three pairs with `--no-changes`, two pairs with `--base 9d94cdcc`, two
  pairs with the unavailable base, in alternating order, one
  `--debug-timings` run of each arm and scenario for the render counts, and
  `examples/basic` with `--no-changes --strict` and with Changes.
- Bars of the local proof:
  - B1: `diff -r --no-dereference` is empty, and a manifest of every path
    with its type, mode, size, and SHA-256 is equal, for every run of each
    scenario.
  - B2: stderr is equal byte for byte. Stdout is equal after masking the
    durations. Another line can be masked only when the same line also
    differs between two runs of `main`. The report lists each such line with
    that evidence. Any other difference fails.
  - B3: the mean `memory.peak` of the branch is at most 1.02 times the mean of
    `main`, for each scenario.
  - B4: in each pair, the lowest MemAvailable of the branch is at most
    200 MiB below the lowest of `main`.
  - B5: with `--base 9d94cdcc`, the `render.fragment` and `render.document`
    end records equal those of `main`. In a head-only scenario, the branch has
    one `render.document` end record for each document, and at most the
    `render.fragment` end records of `main`.
  - B6: a head-only run of the branch emits no `review.capture-side` and one
    `output.views` whose `headDocuments` equals the document count.
- The official check, which the performance orchestrator runs on E2B after
  this branch sends the final source SHA, builds Conductive at `fa86dd8b1` in
  six alternating untimed pairs, each pair in one sandbox:
  - O1: `mokly build --config mokly.config.json --no-changes`.
  - O2: `mokly build --config mokly.config.json --base 9d94cdcc`.
  - O3: the build at `H′` with `--base` naming `U`, as above. The performance
    orchestrator added it on 2026-12-08, before any O3 data, because the local
    times of that scenario were too noisy to read.
  - The bar for each: an equal output digest in six of six pairs, a mean time
    at most 1.0% slower than `main`, a mean peak at most 2% higher, and a
    lowest MemAvailable at most 200 MiB lower than `main` in each pair. The
    time gain and the memory gain are reported, not required.
- The pull request names the protocol section that each changed or removed
  test follows.

## Milestone 8: Commit, review, and pull request

Depends on: every other milestone

- [x] Commit with Conventional Commits and push the branch. Send the SHA to
      the performance orchestrator.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings, then
      apply the fix rule: fix the `fix now` findings, record follow-up items
      under `plans/follow-ups/` for the rest, re-review once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request into `main`. Its description gives the decisions
      and the design calls of this plan with their dates, a permalink to this
      plan, the follow-up items that the change adds or deletes, the
      protocol section that each changed or removed test follows, and the
      justifications of the merge of `main` at `c9e86a6cb`, which
      `.context/head-only-builds-view-pass/merge-c9e86a6cb/justifications.md`
      holds. Watch CI with `ci-wait.sh`. Do not merge.
