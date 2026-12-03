# Serial scheduler defaults hide missing forwards

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, the wider fix of a test
  finding of its review. The performance orchestrator passed it to Cal on
  2026-12-02.
- **Location:** `crates/mokly-graph/src/types.rs:191-221`,
  `crates/mokly-graph/src/workers.rs:112-177`, and
  `crates/mokly-graph/workers.md:34-63`.
- **Reason:** The fix adds a build error, which needs the user's approval.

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
  - **Forward:** a wrapper's own body for a scheduler method that calls its
    inner generation or workers.
- **Background:** A build reaches the render workers through wrappers:
  `CapturedGeneration` in `crates/mokly-compare`, `Session` in
  `crates/mokly-graph`, and `CancellableWorkers` and `CaptureWorkers` in
  `crates/mokly-cli`, down to `ThreadWorkers`. Most scheduler methods have a
  default body that runs the work on the calling thread. Two defaults call
  other methods instead: `prefetch_tasks` asks `early_render_workers` for the
  workers of the batch and calls their `capture_window`
  (`workers.rs:129-136`), and both `capture_parallelism` defaults return
  `comparison_parallelism` (`types.rs:195-197`, `workers.rs:121-123`).
  `ThreadWorkers` relies on both. `CaptureWorkers` relies on the
  `prefetch_tasks` default and writes its own `early_render_workers`, which
  keeps the early renders of Serve on its capture pool and gives those of
  `build` and `publish` a short-lived pool. The
  "Wrapper forwards" section of `crates/mokly-graph/workers.md` lists the
  forwards that each wrapper must write. A wrapper that does not write one
  silently gets the default.
- **Problem:** A wrapper that drops a forward, or a new wrapper that never had
  one, runs that work of a build serially, and nothing fails. This class has
  two recorded cases: the ordered stream forwards and the indexed task
  forwards, both in `plans/follow-ups/stream-forwarders-untested.md`.
- **Impact if no action:** A later change can silently lose a parallel phase
  of a build. On `mokly-build-v11`, the workspace projection on the render
  workers, added on 2026-12-02, made the Conductive pull request #709 build
  218 s shorter on the mean of three pairs.
- **Root question:** How does the code make sure that every scheduler call of
  a build reaches the worker pool?
- **Options:**
  - **A.** Keep the defaults, and test each forward. Option A of
    `plans/follow-ups/stream-forwarders-untested.md` tests the task and stream
    forwards. The other scheduler methods keep untested forwards. Cost: it
    catches a dropped forward, not a new wrapper without one. Effort: Small.
  - **B.** Remove the default bodies of the scheduler methods, so that a
    wrapper without a forward fails to compile:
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
    - Hand-written test doubles without scheduler bodies get them, such as
      `Generation` in `crates/mokly-compare/src/_tests_/scheduling/generation.rs`
      and `Serial` in `crates/mokly-graph/src/_tests_/stylesheet_workers_tests.rs`.
    - Unimock runs a trait's default body when a test sets no clause. Without
      defaults, a scheduler call with no clause panics when the test runs, not
      when it compiles. 91 test files use `RenderGenerationMock` and 30 use
      `RenderWorkersMock`, so a shared serial helper or explicit clauses must
      cover them.
    - Update the "Wrapper forwards" section of `crates/mokly-graph/workers.md`.

    Cost: a new build error, and the test doubles above change. Effort:
    Medium.

  - **C.** An ast-grep rule under `rules/rust` that rejects an
    `impl RenderGeneration for` or `impl RenderWorkers for` block outside the
    test folders without the scheduler forwards, with an inline ignore for an
    intentional serial implementation. Update the same `workers.md` section.
    Cost: a new lint to maintain. Effort: Small.
- **Left out:** A runtime guard in the defaults, because a default cannot tell
  a dropped forward from a caller that wants the serial behaviour, such as a
  mock. A test that asserts build duration, because tests must not assert
  elapsed time.
- **Wider fix:** B, because it removes the silent fallback for every
  scheduler method and every new wrapper.
- **Previous examples:** `plans/follow-ups/stream-forwarders-untested.md`, and
  `plans/follow-ups/projection-hint-forwarding-untested.md`, the same class of
  wrapper duty that fails with no sign.
- **Related:**
  - `plans/follow-ups/stream-forwarders-untested.md`: its forward tests are
    option A here, and B makes most of them redundant. That item can merge
    first.
  - `plans/follow-ups/projection-hint-forwarding-untested.md`: the same class,
    and its option C is the same kind of fix, a default body removed with the
    user's approval.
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
  - `plans/follow-ups/one-shot-root-bound-depends-on-wiring.md`: the same
    class and the same traits. Its option D adds a required root-bound method
    with no default body to `RenderGeneration` and `RenderWorkers`, the same
    kind of fix as B here. Both change every implementation of the two
    traits.
- **Recommendation:** B. A missing forward then cannot compile, so no wrapper
  can lose a parallel phase in silence.
- **Action:** ask the user, because B adds a build error, which only the user
  can approve.
