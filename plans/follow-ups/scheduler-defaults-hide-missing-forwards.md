# Serial scheduler and kept-text defaults hide missing forwards

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, the wider fix of a test
  finding of its review. The performance orchestrator passed it to Cal on
  2026-12-02.
  Updated on 2026-12-03 from the branch
  `calummoore/conductive-stylesheet-compilations-once-3nk2`, review round 2,
  finding 9, "Tests miss stylesheet sharing through Serve": the
  `kept_stylesheet` case.
  Updated on 2026-12-04 from the branch
  `calummoore/element-inspection-windows-base-names-kku0`, Milestone 29 of
  `plans/element-inspection.md`, after a decision on the required methods of
  internal traits. That decision removed the reason to ask Cal, so the item no
  longer waits for his answer.
  Merged on 2026-12-04, on the branch `calummoore/json-data-views-mm0d`, with
  [`plans/follow-ups/stream-forwarders-untested.md`](https://github.com/mokly-ai/mokly/blob/49416ef4873c5648458dbefff2734fd3fad049a7/plans/follow-ups/stream-forwarders-untested.md),
  which recommended the same fix for the stream and task forwards. That item
  came on 2026-12-01 from the branch `calummoore/cpu-performance-issue-59gf`,
  outside the scope of its review, from the check of finding 6. On 2026-12-02
  the branch `calummoore/conductive-page-writes-at-full-cpu-998a` widened it to
  the indexed task forwards, with a test finding of its review.
- **Location:** `crates/mokly-graph/src/types.rs:192-223`,
  `crates/mokly-graph/src/workers.rs:112-177`,
  `crates/mokly-graph/workers.md:34-63`,
  `crates/mokly-graph/src/session.rs:184-190` and `:191-193` (the stream and
  task forwards of `Session`),
  `crates/mokly-cli/src/capture_workers.rs:88` and `:85` (the stream and task
  forwards of `CaptureWorkers`) and `:150` and `:147` (those of
  `CountedWorkers`),
  `crates/mokly-compare/src/capture_generation.rs:137-139` (the task forward of
  `CapturedGeneration`),
  `crates/mokly-graph/src/types.rs:258-261` (the `kept_stylesheet` default),
  `crates/mokly-server/src/comparison_graph.rs:96-98` (its forward),
  `crates/mokly-compare/src/capture_styles.rs:96` (its reader), and
  `crates/mokly-graph/README.md:101-106`.
- **Reason:** B changes the two scheduler traits and their implementations in
  four crates, beyond the test finding of the branch that found it.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Conductive:** the repository `Firna-AI/conductive`, a large Mokly
    catalogue that the team uses to measure build time.
  - **`mokly-build-v11`:** the E2B sandbox template that runs Mokly Cloud
    builds, with 4 vCPU and 8,192 MiB of memory (`infra/e2b/build/e2b.toml`).
  - **Scheduler methods:** the methods of the `RenderGeneration` and
    `RenderWorkers` traits in `crates/mokly-graph` that place work on the
    render workers or report their capacity: the indexed tasks, the ordered
    stream, the capture window, the prefetch tasks, the early-render
    workers, the background lookup, the stylesheets, the closure, the
    document, and the parallelism reads.
  - **Forward:** a wrapper's own body for a scheduler method or for
    `kept_stylesheet` that calls its inner generation or workers.
  - **Kept text:** the compressed CSS and SHA-256 digest of each generated
    stylesheet that a render generation keeps, which
    `RenderGeneration::kept_stylesheet` shares with the comparison capture.
- **Background:** A build reaches the render workers through wrappers:
  `CapturedGeneration` in `crates/mokly-compare`, `Session` in
  `crates/mokly-graph`, and `CancellableWorkers`, `CountedWorkers`, and
  `CaptureWorkers` in `crates/mokly-cli`, down to `ThreadWorkers`. Most
  scheduler methods have a default body that runs the work on the calling
  thread. Two defaults call other methods instead: `prefetch_tasks`, which
  runs a batch of early document renders, asks `early_render_workers` for the
  workers of the batch and calls their `capture_window`
  (`workers.rs:129-136`), and both `capture_parallelism` defaults return
  `comparison_parallelism` (`types.rs:197-199`, `workers.rs:121-123`).
  `ThreadWorkers` relies on both. `CaptureWorkers` relies on the
  `prefetch_tasks` default and writes its own `early_render_workers`. That
  keeps the early renders of Serve, the development server of Mokly, on its
  capture pool, and gives those of `build` and `publish` a short-lived pool.
  The "Wrapper forwards" section of `crates/mokly-graph/workers.md` lists the
  forwards that each wrapper must write. A wrapper that does not write one
  silently gets the default.

  The ordered stream is `RenderGeneration::schedule_comparison_stream`, and
  the indexed tasks are `RenderGeneration::schedule_comparison_tasks`. Their
  trait defaults run every index on the calling thread
  (`crates/mokly-graph/src/types.rs:217` and `:210`). So do the defaults of
  `RenderWorkers::comparison_stream` and `comparison_tasks`
  (`crates/mokly-graph/src/workers.rs:150` and `:143`). `ThreadWorkers`
  overrides both: it runs a window of the stream, and the indexes of the
  tasks, on the worker pool.

  `CapturedGeneration` forwards the stream and the tasks to its source
  (`crates/mokly-compare/src/capture_generation.rs:130-136` and `:137-139`).
  `Session` calls its workers (`crates/mokly-graph/src/session.rs:184-190` and
  `:191-193`). `CancellableWorkers` (`crates/mokly-cli/src/cancelled_work.rs`)
  and `CaptureWorkers` (`crates/mokly-cli/src/capture_workers.rs:88` and
  `:85`) forward both to their inner workers. These forwards predate the two
  branches that found them untested: `calummoore/cpu-performance-issue-59gf`
  and `calummoore/conductive-page-writes-at-full-cpu-998a`. They lie in three
  crates outside the files of those branches. Commit `cb60de072` (#647) of
  2026-12-02 added `CountedWorkers`, which forwards both too
  (`crates/mokly-cli/src/capture_workers.rs:150` and `:147`). For `build` and
  `publish`, it wraps `CaptureWorkers` below `CancellableWorkers`, because
  `crates/mokly-cli/src/one_shot_runtime.rs:41` always gives the progress
  phases to `capture_reporting` (`crates/mokly-cli/src/render_runtime.rs:161-175`).

  The comparison and, since 2026-12-01 (#639, `d2155653a`), the static page
  writes read their views through the stream. Since 2026-12-02, the static
  workspace projection (`crates/mokly-static/src/comparison_details.rs`) runs
  one task for each entry detail through the indexed tasks. The render-key
  jobs of `RenderKeys::build_with_workers`
  (`crates/mokly-graph/src/render_inputs.rs:81-87`) also run through
  `comparison_tasks` and the `CancellableWorkers` and `CaptureWorkers`
  forwards, also in builds without Changes, the comparison of Mokly with a
  base commit.

  Tests already cover some links of the stream and the tasks.
  `crates/mokly-cli/src/_tests_/comparison_trace_tests.rs` covers
  `CancellableWorkers`, and
  `crates/mokly-graph/src/_tests_/indexed_workers_tests.rs` covers
  `ThreadWorkers`. `crates/mokly-compare/src/_tests_/scheduling/window_tests.rs:54-58`
  and `crates/mokly-compare/src/_tests_/scheduling/base_reader_tests.rs:72`
  assert the `CapturedGeneration` stream forward. The one test of
  `CountedWorkers`, `counted_workers_forward_early_render_worker_selection`
  in `crates/mokly-cli/src/_tests_/capture_workers_tests.rs:21`, checks only
  its `early_render_workers` forward.

  `RenderGeneration::kept_stylesheet`, at
  `crates/mokly-graph/src/types.rs:258-261`, has a default body that gives no
  kept text. `Session` gives the kept text of its generation, at
  `crates/mokly-graph/src/session.rs:244-246`. The comparison capture, the
  bounded store of the inputs of one side of Changes, asks its source for
  that text before each stylesheet read, at
  `crates/mokly-compare/src/capture_styles.rs:96`. When the call gives none,
  the capture reads, compresses, and hashes the CSS again, and nothing fails.
  Serve passes its base to the capture through `FrozenResources`, which
  forwards the method, at `crates/mokly-server/src/comparison_graph.rs:96-98`.
  Since 2026-12-03,
  `base_preparation_forwards_the_kept_stylesheet_buffer_and_digest` in
  `crates/mokly-cli/src/_tests_/serve_changes_base_tests.rs` tests that
  forward.

  `CapturedGeneration`, `BaseReader`, and `RecordingGeneration` in
  `crates/mokly-compare/src` keep the default. So do the test doubles
  `CompleteGeneration`, in
  `crates/mokly-compare/tests/byte_equal_support/complete_generation.rs`, and
  `Generation`. No capture reads through those three wrappers today. A new
  capture of a `CapturedGeneration` reads its source instead, at
  `crates/mokly-compare/src/comparison_capture.rs:94-107`. Classification
  wraps the captured base in `BaseReader`, and each view in
  `RecordingGeneration`, after the capture, at
  `crates/mokly-compare/src/base_classification.rs:202-206` and
  `crates/mokly-compare/src/comparison_preparation.rs:96-105` and lines
  188-197.

- **Problem:** A wrapper that drops a forward, or a new wrapper that never had
  one, runs that work of a build serially, and nothing fails. Without the
  `kept_stylesheet` forward, the capture behind the wrapper compresses and
  hashes each kept stylesheet again, and nothing fails either. No test checks
  the `CapturedGeneration` task forward, or the `Session`, `CountedWorkers`,
  and `CaptureWorkers` forwards of the stream and the tasks.
- **Impact if no action:** A later change can silently lose a parallel phase
  of a build, or the kept text of a capture:
  - For Conductive at `3371d05f2`, `mokly build --no-changes` on 4 vCPU spent
    93 to 110 s in assembly with parallel view reads and 185 to 193 s with
    serial reads, in two alternating runs (`d2155653a`).
  - On `mokly-build-v11`, the workspace projection on the render workers,
    added on 2026-12-02, made the Conductive pull request #709 build 218 s
    shorter on the mean of three pairs.
  - A lost `kept_stylesheet` forward costs each capture behind that wrapper
    about 0.3 s of CPU on #709, by the estimate of 2026-12-03, and a second
    compressed copy of about 12 MB.
- **Root question:** How does the code make sure that each scheduler call
  reaches the worker pool and each kept-text read reaches the generation?
- **Options:**
  - **A.** Keep the defaults, and test each forward. For the stream and the
    tasks, add one test for each untested link. Each double runs the indexes
    in reverse, so the sequential default fails an order assertion:
    - `CapturedGeneration`, the task forward: use `captured` in
      `crates/mokly-compare/src/_tests_/capture_usage/support.rs:40`, beside
      `source_tests.rs`.
    - `Session`, both methods: use `collection_support::probe` in
      `crates/mokly-graph/src/_tests_/collection_support.rs` and a
      `RenderWorkersMock::comparison_tasks` or `comparison_stream` clause on
      its workers, as
      `crates/mokly-graph/src/_tests_/render_parallel_tests.rs:133` sets a
      `comparison_tasks` clause.
    - `CaptureWorkers`, both methods: a mock inner in
      `crates/mokly-cli/src/_tests_/capture_workers_tests.rs`, or the wrapper
      between `CancellableWorkers` and `ThreadWorkers` in
      `comparison_trace_tests.rs`, which already asserts that tasks run off
      the caller thread.
    - `CountedWorkers`, both methods: a mock inner in
      `crates/mokly-cli/src/_tests_/capture_workers_tests.rs`, beside
      `counted_workers_forward_early_render_worker_selection`.

    The `kept_stylesheet` forward of `FrozenResources` has had its test since
    2026-12-03. The other scheduler methods keep untested forwards. B makes
    most of these tests redundant. Cost: it catches a dropped forward, not a
    new wrapper without one. Effort: Small.

  - **B.** Remove the default bodies of the scheduler methods and of
    `kept_stylesheet`, so that a wrapper without a forward fails to compile:
    - `ThreadWorkers` gets explicit bodies for `prefetch_tasks` and
      `capture_parallelism`, and `CaptureWorkers` for `prefetch_tasks`. They
      take these bodies from the defaults today. Every implementation also
      writes `early_render_workers`. `CaptureWorkers` already writes its own
      `early_render_workers` and `capture_parallelism`
      (`crates/mokly-cli/src/capture_workers.rs:64-69` and `:79-84`).
    - Intentional serial implementations get explicit serial bodies: for
      example `RecordingGeneration` in
      `crates/mokly-compare/src/reuse_generation.rs` and `SerialStylesheets`
      in `crates/mokly-cli/src/serial_stylesheets.rs`.
    - Hand-written test doubles get the scheduler bodies that they lack, such
      as `Generation` in
      `crates/mokly-compare/src/_tests_/scheduling/generation.rs`, which writes
      only `comparison_parallelism` and `schedule_comparison_stream`, at lines
      57 and 60, and `Serial` in
      `crates/mokly-graph/src/_tests_/stylesheet_workers_tests.rs`.
    - For `kept_stylesheet`, `Session` and `FrozenResources` already write a
      body. `CapturedGeneration`, `BaseReader`, and `RecordingGeneration` get
      explicit bodies. Each can give `None`, because no capture reads through
      it. A forward there must keep the checks or the read records of that
      wrapper. The test doubles `CompleteGeneration` and `Generation` get a
      `None` body.
    - Unimock runs a trait's default body when a test sets no clause. Without
      defaults, a scheduler call with no clause panics when the test runs, not
      when it compiles. On 2026-12-03, 101 test files used
      `RenderGenerationMock` and 33 used `RenderWorkersMock`, against 91 and
      30 on 2026-12-02. At commit `49416ef48`, on 2026-12-04, the counts were
      105 and 33. Each new mock test and test double adds work to B. A
      shared serial helper or explicit clauses must cover them. To count
      again, run
      `grep -rl --include='*.rs' RenderGenerationMock crates | grep -cv '^crates/mokly-graph/src/types.rs$'`
      and
      `grep -rl --include='*.rs' RenderWorkersMock crates | grep -cv '^crates/mokly-graph/src/workers.rs$'`.
    - Each mock test whose capture reads a stylesheet route then needs a
      `kept_stylesheet` clause. A search on 2026-12-03 found four test files
      that reach the method on a mock, and each already sets a clause:
      `crates/mokly-compare/src/_tests_/capture_styles_tests.rs`,
      `crates/mokly-compare/src/_tests_/comparison_capture_tests.rs`,
      `crates/mokly-compare/src/_tests_/capture_engine/support.rs`, and
      `crates/mokly-cli/src/_tests_/serve_changes_base_tests.rs`.
    - Update the "Wrapper forwards" section of `crates/mokly-graph/workers.md`,
      and the `kept_stylesheet` sentence under "Key Code" in
      `crates/mokly-graph/README.md`, which names its default.
    - B keeps two default bodies of `RenderWorkers`, because neither places
      work on the render workers: `capture_observer`, which gives no observer
      (`crates/mokly-graph/src/workers.rs:108-110`), and `cancelled`, which
      gives `false` (lines 158-160). A wrapper that drops either forward still
      gets the default with no sign.
      `plans/follow-ups/capture-totals-use-extra-handoff.md` holds the case of
      `capture_observer`.
    - On 2026-12-04 the orchestrator of the element inspection work decided that
      a required method of an internal trait needs no approval. Such a method is
      a compile-time contract of the code, not a new build error, when each
      implementer of the trait lives in this repository. `RenderGeneration` and
      `RenderWorkers` are such traits. Their crate `mokly-graph` is not
      published, and on 2026-12-04 their 15 implementations were in `mokly-cli`,
      `mokly-compare`, `mokly-graph`, and `mokly-server`. So B needs no
      approval. C and D each add a lint, which still needs the user.
    - The 15 implementations, which
      `grep -rn 'impl RenderWorkers for\|impl RenderGeneration for' crates --include='*.rs'`
      lists:
      - `RenderWorkers`: `ThreadWorkers`
        (`crates/mokly-graph/src/workers.rs:201`), `Serial`
        (`crates/mokly-graph/src/_tests_/stylesheet_workers_tests.rs:93`),
        `SelectingWorkers`
        (`crates/mokly-graph/src/_tests_/comparison_workers_tests.rs:154`),
        `DeferredWorkers` (`crates/mokly-cli/src/serve_eager_workers.rs:48`),
        `CaptureWorkers` and `CountedWorkers`
        (`crates/mokly-cli/src/capture_workers.rs:60` and `:123`),
        `CancellableWorkers` (`crates/mokly-cli/src/cancelled_work.rs:156`),
        and `SerialStylesheets` (`crates/mokly-cli/src/serial_stylesheets.rs:25`).
      - `RenderGeneration`: `Session` (`crates/mokly-graph/src/session.rs:97`),
        `FrozenResources` (`crates/mokly-server/src/comparison_graph.rs:92`),
        `CompleteGeneration`
        (`crates/mokly-compare/tests/byte_equal_support/complete_generation.rs:56`),
        `BaseReader` (`crates/mokly-compare/src/base_reader.rs:123`),
        `CapturedGeneration` (`crates/mokly-compare/src/capture_generation.rs:67`),
        `RecordingGeneration` (`crates/mokly-compare/src/reuse_generation.rs:45`),
        and `Generation`
        (`crates/mokly-compare/src/_tests_/scheduling/generation.rs:41`).

    Cost: the implementations and the test doubles above change. Effort:
    Medium.

  - **C.** An ast-grep rule under `rules/rust` that rejects an
    `impl RenderGeneration for` or `impl RenderWorkers for` block outside the
    test folders without the scheduler forwards, with an inline ignore for an
    intentional serial implementation. The rule also rejects an
    `impl RenderGeneration for` block there without a `kept_stylesheet` body.
    `CapturedGeneration`, `BaseReader`, and `RecordingGeneration` then need a
    `kept_stylesheet` body or an inline ignore. Update the same `workers.md`
    section. Cost: a new lint to maintain. Effort: Small.
  - **D.** Deny `clippy::missing_trait_methods` on the impl blocks of each
    wrapper. Each wrapper then writes every trait method that has a default
    body, so a dropped forward fails the lint. `FrozenResources` needs about
    nine new bodies: seven of `RenderGeneration` and two of
    `GeneratedResources`. Nobody counted the bodies of the other wrappers. A
    new wrapper escapes the lint, unless a rule in the
    form of C requires the attribute on it. Cost: a new lint, and more bodies
    to keep in step with each trait. Effort: Medium.
- **Left out:**
  - A runtime guard in the defaults, because a default cannot tell a dropped
    forward from a caller that wants the serial behaviour, such as a mock.
  - A test that asserts build duration, because tests must not assert elapsed
    time.
  - An end-to-end overlap test through the CLI, because real sidecars do not
    overlap on every run.
  - A static projection test over a captured generation with two real render
    workers and readiness signals, because `CapturedGeneration` is private to
    `mokly-compare`. So a test in `mokly-static` reaches only one link, and it
    repeats the overlap proof of `indexed_workers_tests.rs`.
  - Tests of Serve's `DeferredWorkers` forwards
    (`crates/mokly-cli/src/serve_eager_workers.rs:72` and `:69`) in A, because
    they are not on the build path.
  - A `kept_stylesheet` default that forwards through an accessor of the inner
    generation, because a wrapper that checks or records reads would then skip
    its checks.
  - A kept text that each capture call passes beside the generation, because a
    call site that passes none fails in the same silent way.
- **Wider fix:** B, because it removes the silent fallback for every
  scheduler method, for `kept_stylesheet`, and for every new wrapper. A branch
  that applies only A keeps this item.
- **Previous examples:**
  `plans/follow-ups/projection-hint-forwarding-untested.md`, the same class of
  wrapper duty that fails with no sign.
- **Related:**
  - `plans/follow-ups/capture-totals-use-extra-handoff.md`: the same class and
    the same file. Its Impact names the `None` default of
    `RenderWorkers::capture_observer` (`crates/mokly-graph/src/workers.rs:108-110`),
    which B here keeps, and its option A changes that method and each of its
    forwards. Its recommended option D removes that method, each of its
    forwards, and `CountedWorkers`, whose stream and task forwards option A
    here tests. No option of either item depends on the other.
  - `plans/follow-ups/page-write-window-head-of-line.md`: a weak link. Its
    option B, which it recommends, moves the page writes off the ordered
    stream, whose forwards option A here tests and B here makes required.
    Neither item waits for the other.
  - `plans/follow-ups/parallel-snapshot-renders.md`: its option B
    reads the before documents of the comparison writer through
    `schedule_comparison_stream` of the base capture, so it relies on the
    stream forwards that option A here tests and B here makes required.
    Neither item waits for the other.
  - `plans/follow-ups/projection-hint-forwarding-untested.md`: the same class,
    a wrapper duty that fails with no sign, and its option C is the same kind
    of fix, a default body removed from an internal trait.
  - `plans/follow-ups/early-base-capture-evicted-results.md`: its option A
    edits the `prefetch_tasks` default body that B deletes.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: its option C
    changes the same scheduler methods, among them
    `RenderWorkers::comparison_stream` and `comparison_tasks`, and their
    wrapper forwards.
  - `plans/follow-ups/indexed-overlap-test-hangs-serially.md`: its test covers
    the `ThreadWorkers` link of the indexed tasks. A lost `ThreadWorkers`
    override hangs that test for 300 s today, because the trait default runs
    both indexes on the calling thread. B makes that override required, so the
    loss cannot compile.
  - `plans/follow-ups/indexed-results-helper.md`: its option C moves
    `ThreadWorkers::stylesheets` onto a new helper, and its stylesheet test
    uses the `Serial` double of
    `crates/mokly-graph/src/_tests_/stylesheet_workers_tests.rs`, which B
    gives the scheduler bodies that it lacks.
  - `plans/follow-ups/css-bundling-global-pool.md`: it names
    `SerialStylesheets` (`crates/mokly-cli/src/serial_stylesheets.rs:20`),
    which bundles on the calling thread through the `stylesheets` default. B
    gives that struct an explicit serial body.
  - `plans/follow-ups/background-base-render-pool.md`: it names
    `CaptureWorkers`, whose early renders in Serve reach the capture pool
    through the `prefetch_tasks` default. B gives `CaptureWorkers` an explicit
    `prefetch_tasks` body.
  - `plans/follow-ups/serve-preparation-compresses-stylesheets.md`: its
    option E keeps the serial `stylesheets` default that B here removes, and
    its option F adds a new `RenderWorkers` call, whose forward a wrapper can
    miss, the case that this item describes. Neither item waits for the other.
  - `plans/follow-ups/capture-own-stylesheet-charge-untested.md`: a lost
    `kept_stylesheet` forward sends every stylesheet of the capture to the
    self-compressed path at `crates/mokly-compare/src/capture_styles.rs:102`.
    No test checks the charge of that path, and option A of that item adds
    one. Neither item waits for the other.
  - `plans/follow-ups/preparation-passes-skip-cancel-check.md`: its option E
    adds a stage on the render workers and changes their wrappers. A new
    scheduler call with a default body is the case that this item describes.
    Neither item waits for the other.
  - `plans/follow-ups/capture-style-buffers-charge-length.md`: a weak link.
    Its option C changes the type of `KeptStylesheet::encoded`, which the
    `kept_stylesheet` forward of `FrozenResources` passes. Neither item waits
    for the other.
  - `plans/follow-ups/retained-evidence-decodes-closure-twice.md`: the same
    class. Its option C adds a retained closure read to `RenderGeneration`
    with a `None` default, and a wrapper that keeps that default loses the
    fast path without an error. B here does not cover that read. Neither item
    waits for the other.
  - `plans/follow-ups/serve-early-render-selection-unused.md`: a weak link,
    the same code. Its Background relies on the `prefetch_tasks` default,
    which asks the outer wrapper for the workers of each batch. Its option B
    changes the early-render selection of `CaptureWorkers` at
    `crates/mokly-cli/src/render_runtime.rs:145-148`. B here gives
    `CaptureWorkers` an explicit `prefetch_tasks` body in place of that
    default. Neither item waits for the other.
- **Recommendation:** B. A missing forward then cannot compile, so no wrapper
  can lose a parallel phase or the kept text of its capture in silence. D
  also fails the build on a dropped forward, but a new wrapper escapes it
  without a second rule, and each wrapper must write every default method,
  not only its forwards.
- **Action:** fix after merge, apply B, because it changes the two scheduler
  traits and their implementations in four crates, beyond the test finding of
  the branch that found it.
