# No test catches a dropped scheduler forwarder

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  outside the scope of its review, from the check of finding 6. Widened on
  2026-12-02 by branch `calummoore/conductive-page-writes-at-full-cpu-998a`,
  a test finding of its review, to the indexed task forwards.
- **Location:** `crates/mokly-graph/src/session.rs:181` and `:188`,
  `crates/mokly-cli/src/capture_workers.rs:88` and `:85`,
  `crates/mokly-compare/src/capture_generation.rs:134`.
- **Reason:** The forwarders predate both branches that found them, and they
  live in three crates outside those branches' files.

- **Terms:**
  - Conductive: the repository `Firna-AI/conductive`, a large Mokly catalogue
    that the team uses to measure build time.
  - `mokly-build-v11`: the E2B sandbox template that runs Mokly Cloud builds,
    with 4 vCPU and 8,192 MiB of memory (`infra/e2b/build/e2b.toml`).
  - Ordered stream: `RenderGeneration::schedule_comparison_stream`. Its trait
    default runs every index on the calling thread
    (`crates/mokly-graph/src/types.rs:215`), and so does the default of
    `RenderWorkers::comparison_stream`
    (`crates/mokly-graph/src/workers.rs:150`). `ThreadWorkers` overrides it
    to run a window on the worker pool.
  - Indexed tasks: `RenderGeneration::schedule_comparison_tasks`. Its trait
    default also runs every index on the calling thread
    (`crates/mokly-graph/src/types.rs:208`), and so does the default of
    `RenderWorkers::comparison_tasks` (`crates/mokly-graph/src/workers.rs:143`).
    `ThreadWorkers` runs the indexes on the worker pool.
- **Background:** A build reaches the worker pool through a chain of
  forwarders: `CapturedGeneration` (`capture_generation.rs:127` for the
  stream, `:134` for the tasks) forwards to its source; `Session`
  (`session.rs:181` and `:188`) calls its workers; `CancellableWorkers`
  (`crates/mokly-cli/src/cancelled_work.rs`) and the capture workers wrapper
  (`capture_workers.rs:88` and `:85`) forward to their inner workers. The
  comparison and, since 2026-12-01 (#639, `d2155653a`), the static page writes
  read their views through the stream. Since 2026-12-02, the static workspace projection
  (`crates/mokly-static/src/comparison_details.rs`) runs one task for each
  entry detail through the indexed tasks. Tests already cover some links:
  `crates/mokly-cli/src/_tests_/comparison_trace_tests.rs` covers
  `CancellableWorkers`, `crates/mokly-graph/src/_tests_/indexed_workers_tests.rs`
  covers `ThreadWorkers`, and
  `crates/mokly-compare/src/_tests_/scheduling/window_tests.rs:54-58` and
  `crates/mokly-compare/src/_tests_/scheduling/base_reader_tests.rs:70` assert
  the `CapturedGeneration` stream forward. The render-key jobs of
  `RenderKeys::build_with_workers` (`crates/mokly-graph/src/render_inputs.rs:81-87`)
  also run through `comparison_tasks` and the `CancellableWorkers` and capture
  workers forwards, also in builds without Changes.
- **Problem:** No test checks the `CapturedGeneration` task forward, or the
  `Session` and capture workers forwards of either method. If a change removes
  one, the sequential default runs that work of a build on the calling thread,
  and no test fails.
- **Impact if no action:** Large builds can silently lose their parallel reads:
  for Conductive at `3371d05f2`, `mokly build --no-changes` on 4 vCPU spent 93
  to 110 s in assembly with parallel view reads and 185 to 193 s with serial
  reads, in two alternating runs (`d2155653a`). On `mokly-build-v11`, the parallel
  workspace projection made the Conductive pull request #709 build 218 s
  shorter on the mean of three pairs.
- **Root question:** How do we make sure that every scheduler call of a build
  reaches the worker pool?
- **Options:**
  - **A.** Add one test for each untested link. Each double runs the indexes in
    reverse, so the sequential default fails an order assertion:
    - `CapturedGeneration`, the task forward: use `captured` in
      `crates/mokly-compare/src/_tests_/capture_usage/support.rs:31`, beside
      `source_tests.rs`.
    - `Session`, both methods: use `collection_support::probe` in
      `crates/mokly-graph/src/_tests_/collection_support.rs` and a
      `RenderWorkersMock::comparison_tasks` or `comparison_stream` clause on its
      workers, as `crates/mokly-graph/src/_tests_/render_parallel_tests.rs:133`
      sets a `comparison_tasks` clause.
    - The capture workers wrapper, both methods: a mock inner in
      `crates/mokly-cli/src/_tests_/capture_workers_tests.rs`, or the wrapper
      between `CancellableWorkers` and `ThreadWorkers` in
      `comparison_trace_tests.rs`, which already asserts that tasks run off the
      caller thread.

    Cost: it catches a dropped forward, not a new wrapper without one. Effort:
    Small.

  - **B.** Remove the sequential defaults of every scheduler method of
    `RenderGeneration` and `RenderWorkers`, as
    `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md` describes:
    the tasks, the stream, the capture window, the prefetch tasks, the
    background lookup, the stylesheets, the closure, the document, and the
    parallelism reads. Each implementer must then write the method, and the
    compiler catches a missing forwarder. Cost: it adds a build error, which needs the
    user's approval. Effort: Medium.
  - **C.** An ast-grep rule under `rules/rust` that rejects an
    `impl RenderGeneration for` or `impl RenderWorkers for` block outside the
    test folders without the scheduler forwards. Cost: it adds a lint, which
    needs the user's approval. Effort: Small.
- **Left out:**
  - An end-to-end overlap test through the CLI, because real sidecars do not
    overlap on every run.
  - A build-duration assertion, because tests must not assert elapsed time.
  - A static projection test over a captured generation with two real render
    workers and readiness signals, because `CapturedGeneration` is private to
    `mokly-compare`, so a test in `mokly-static` reaches only one link, and it
    repeats the overlap proof of `indexed_workers_tests.rs`.
  - Serve's `DeferredWorkers` forwards
    (`crates/mokly-cli/src/serve_eager_workers.rs:72` and `:69`), because they
    are not on the build path.
- **Wider fix:** B, because a missing forwarder then fails to compile, for
  every scheduler method and every new wrapper. It needs the user's approval,
  so `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md` holds it as
  an open decision. A branch that applies A keeps that item.
- **Previous examples:**
  `plans/follow-ups/projection-hint-forwarding-untested.md`, the same class of
  untested forwarder.
- **Related:**
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: the open
    decision on the wider fix B.
  - `plans/follow-ups/capture-totals-use-extra-handoff.md`: the same class, a trait default, `RenderWorkers::capture_observer`, that hides a dropped forward.
  - `plans/follow-ups/projection-hint-forwarding-untested.md`: the
    same class, a wrapper duty that fails with no sign.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: both change
    `RenderWorkers::comparison_stream` and `comparison_tasks` and their
    wrapper forwards.
  - `plans/follow-ups/page-write-window-head-of-line.md`: its recommended
    option moves the page writes off the ordered stream chain that A tests.
  - `plans/follow-ups/indexed-overlap-test-hangs-serially.md`: the test that
    covers the `ThreadWorkers` link of the indexed tasks hangs for 300 s when
    that override is lost, because the trait default runs both indexes on the
    calling thread.
  - On 2026-12-02 #662 replaced the unused scheduling path. The earlier
    `schedule-comparison-tasks-unused.md` item recorded the wrapper defaults.
  - `plans/follow-ups/conductive-cloud-build-time-check.md`: its step 2
    records the output stage span. A dropped forwarder can slow that span.
  - `plans/follow-ups/parallel-snapshot-renders.md`: its option B reads the
    before documents of the comparison writer through
    `schedule_comparison_stream` of the base capture, so it relies on the
    stream forwards that A tests. Neither item waits for the other.
- **Recommendation:** A. It is the best option that needs no approval. B
  removes the silent fallback, but it needs the user's approval first.
- **Action:** fix after merge, apply A, because the forwarders are outside the
  branches that found them, and one branch can test the stream and the task
  forwards with the same fixtures.
