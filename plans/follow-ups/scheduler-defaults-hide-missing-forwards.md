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
- **Location:** `crates/mokly-graph/src/types.rs:192-223`,
  `crates/mokly-graph/src/workers.rs:112-177`,
  `crates/mokly-graph/workers.md:34-63`,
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
    builds, with 4 vCPU.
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
  `crates/mokly-graph`, and `CancellableWorkers` and `CaptureWorkers` in
  `crates/mokly-cli`, down to `ThreadWorkers`. Most scheduler methods have a
  default body that runs the work on the calling thread. Two defaults call
  other methods instead: `prefetch_tasks` asks `early_render_workers` for the
  workers of the batch and calls their `capture_window`
  (`workers.rs:129-136`), and both `capture_parallelism` defaults return
  `comparison_parallelism` (`types.rs:197-199`, `workers.rs:121-123`).
  `ThreadWorkers` relies on both. `CaptureWorkers` relies on the
  `prefetch_tasks` default and writes its own `early_render_workers`, which
  keeps the early renders of Serve on its capture pool and gives those of
  `build` and `publish` a short-lived pool. The
  "Wrapper forwards" section of `crates/mokly-graph/workers.md` lists the
  forwards that each wrapper must write. A wrapper that does not write one
  silently gets the default.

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
  hashes each kept stylesheet again, and nothing fails either. This class has
  three recorded cases: the ordered stream forwards and the indexed task
  forwards, both in `plans/follow-ups/stream-forwarders-untested.md`, and the
  `kept_stylesheet` forward.
- **Impact if no action:** A later change can silently lose a parallel phase
  of a build. On `mokly-build-v11`, the workspace projection on the render
  workers, added on 2026-12-02, made the Conductive pull request #709 build
  218 s shorter on the mean of three pairs. A lost `kept_stylesheet` forward
  costs each capture behind that wrapper about 0.3 s of CPU on #709, by the
  estimate of 2026-12-03, and a second compressed copy of about 12 MB.
- **Root question:** How does the code make sure that each scheduler call
  reaches the worker pool and each kept-text read reaches the generation?
- **Options:**
  - **A.** Keep the defaults, and test each forward. Option A of
    `plans/follow-ups/stream-forwarders-untested.md` tests the task and stream
    forwards. The `kept_stylesheet` forward of `FrozenResources` has had its
    test since 2026-12-03. The other scheduler methods keep untested
    forwards. Cost: it catches a dropped forward, not a new wrapper without
    one. Effort: Small.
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
      30 on 2026-12-02. A shared serial helper or explicit clauses must cover
      them.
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
    - On 2026-12-04 the orchestrator of the parent workspace W-440 of the
      element inspection work decided that a required method of an internal
      trait needs no approval. Such a method is a compile-time contract of the
      code, not a new build error, when each implementer of the trait lives in
      this repository. `RenderGeneration` and `RenderWorkers` are such traits.
      Their crate `mokly-graph` is not published, and on 2026-12-04 their 15
      implementations were in `mokly-cli`, `mokly-compare`, `mokly-graph`, and
      `mokly-server`. So B needs no approval. C and D each add a lint, which
      still needs the user.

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
- **Left out:** A runtime guard in the defaults, because a default cannot tell
  a dropped forward from a caller that wants the serial behaviour, such as a
  mock. A test that asserts build duration, because tests must not assert
  elapsed time. A `kept_stylesheet` default that forwards through an accessor
  of the inner generation, because a wrapper that checks or records reads
  would then skip its checks. A kept text that each capture call passes
  beside the generation, because a call site that passes none fails in the
  same silent way.
- **Wider fix:** B, because it removes the silent fallback for every
  scheduler method, for `kept_stylesheet`, and for every new wrapper.
- **Previous examples:** `plans/follow-ups/stream-forwarders-untested.md`, and
  `plans/follow-ups/projection-hint-forwarding-untested.md`, the same class of
  wrapper duty that fails with no sign.
- **Related:**
  - `plans/follow-ups/stream-forwarders-untested.md`: its forward tests are
    option A here, and B makes most of them redundant. That item recommends
    its wider fix B, which B here covers, so the branch that applies B here
    closes both items.
  - `plans/follow-ups/capture-totals-use-extra-handoff.md`: the same class and
    the same file. Its Impact names the `None` default of
    `RenderWorkers::capture_observer` (`crates/mokly-graph/src/workers.rs:108-110`),
    which B here keeps, and its option A changes that method and each of its
    forwards. No option of either item depends on the other.
  - `plans/follow-ups/page-write-window-head-of-line.md`: a weak link. Its
    option B moves the page writes off the ordered stream, whose forwards
    option A here tests and B here makes required. Neither item waits for the
    other.
  - `plans/follow-ups/parallel-snapshot-renders.md`: a weak link. Its option B
    reads the before documents of the comparison writer through
    `schedule_comparison_stream` of the base capture, so it relies on the
    stream forwards that B here makes required. Neither item waits for the
    other.
  - `plans/follow-ups/projection-hint-forwarding-untested.md`: the same class,
    and its option C is the same kind of fix, a default body removed from an
    internal trait.
  - `plans/follow-ups/early-base-capture-evicted-results.md`: its option A
    edits the `prefetch_tasks` default body that B deletes.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: its option C
    changes the same scheduler methods and their wrapper forwards.
  - `plans/follow-ups/indexed-overlap-test-hangs-serially.md`: a lost
    `ThreadWorkers` override of the indexed tasks hangs its test for 300 s
    today. B makes that override required, so the loss cannot compile.
  - `plans/follow-ups/indexed-results-helper.md`: its option C moves
    `ThreadWorkers::stylesheets` onto a new helper, and its stylesheet test
    uses the `Serial` double that B changes.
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
    its option F adds a new `RenderWorkers` call, the case that this item
    describes.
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
- **Recommendation:** B. A missing forward then cannot compile, so no wrapper
  can lose a parallel phase or the kept text of its capture in silence. D
  also fails the build on a dropped forward, but a new wrapper escapes it
  without a second rule, and each wrapper must write every default method,
  not only its forwards.
- **Action:** fix after merge, apply B, because it changes the two scheduler
  traits and their implementations in four crates, beyond the test finding of
  the branch that found it.
