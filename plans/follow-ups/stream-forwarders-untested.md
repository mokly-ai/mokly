# No test catches a dropped scheduler forwarder

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  outside the scope of its review, from the check of finding 6. Widened on
  2026-12-02 by branch `calummoore/conductive-page-writes-at-full-cpu-998a`,
  a test finding of its review, to the indexed task forwards. Widened on
  2026-12-06 by branch `calummoore/build-parallel-entry-details-qhxs`: its
  first review round added the entry detail stream, and finding 2 of its
  second round added option D.
- **Location:** `crates/mokly-graph/src/session.rs:204` and `:215`,
  `crates/mokly-graph/src/view_pass.rs:52-67`,
  `crates/mokly-cli/src/capture_workers.rs:68` and `:65` for
  `CaptureWorkers`, and the composition of the build worker chain
  at `crates/mokly-cli/src/render_runtime.rs:132-140` and `:191-194`.
- **Reason:** The forwards work today, and the tests reach `mokly-graph` and
  `mokly-cli`, outside the files of the branches that found the gap.

- **Terms:**
  - Conductive: the repository `Firna-AI/conductive`, a large Mokly catalogue
    that the team uses to measure build time.
  - `mokly-build-v11`: the E2B sandbox template that runs Mokly Cloud builds,
    with 4 vCPU and 8,192 MiB of memory (`infra/e2b/build/e2b.toml`).
  - Ordered stream: `RenderGeneration::schedule_comparison_stream`. Its trait
    default runs every index on the calling thread
    (`crates/mokly-graph/src/types.rs:211`), and so does the default of
    `RenderWorkers::comparison_stream`
    (`crates/mokly-graph/src/workers.rs:137`). `ThreadWorkers` overrides it
    to run a window on the worker pool.
  - Indexed tasks: `RenderGeneration::schedule_comparison_tasks`. Its trait
    default also runs every index on the calling thread
    (`crates/mokly-graph/src/types.rs:204`), and so does the default of
    `RenderWorkers::comparison_tasks` (`crates/mokly-graph/src/workers.rs:130`).
    `ThreadWorkers` runs the indexes on the worker pool.
  - View pass: the per-view pass of `mokly build` and `mokly publish`. With
    Changes, each slot of its ordered stream reads the head and then the base
    of one view, and the calling thread compares and writes that view. A
    build without Changes, and a build whose base preparation makes Changes
    unavailable, run the view pass with no base side, the head-only pass of
    `crates/mokly-compare/src/build_head_pass.rs`.
  - Changes: the comparison of the build's head catalogue with a base commit.
    A build has Changes unless it runs with `--no-changes` or its base side
    fails before the view pass.
  - Captured generation: the `CapturedGeneration` that Serve's base capture
    gives, when the capture fits its memory bound. No build captures a side.
- **Background:**
  - A build reaches the worker pool through a chain of forwarders, for the
    ordered stream and for the indexed tasks:
    - `CapturedGeneration` (`crates/mokly-compare/src/capture_generation.rs:134`
      for the stream, `:141` for the tasks) forwards to its source. No build
      reads through it, because no build captures a side.
    - `Session` (`session.rs:204` and `:215`) calls its workers. Its stream
      has two paths. A session of the view pass goes through
      `ViewPass::schedule`, at `crates/mokly-graph/src/view_pass.rs:52-67`.
      When that session has slot reads, as the base pass session of every
      build with Changes has (`crates/mokly-compare/src/build_comparison.rs:131-133`),
      it runs the stream on its own `ThreadWorkers` pool
      (`view_pass.rs:41-43` and `:58-63`), so it never reaches the workers
      or their CLI wrappers. A pass session without slot reads forwards to
      its workers at `view_pass.rs:65`, and no build stream uses such a
      session. Another session forwards at `session.rs:212`.
    - `CancellableWorkers` (`crates/mokly-cli/src/cancelled_work.rs:170-175`)
      and the capture workers wrapper `CaptureWorkers`
      (`capture_workers.rs:65-70`) forward to their inner workers.
  - The comparison and, since 2026-12-01 (#639, `d2155653a`), the static page
    writes read their views through the stream. Since 2026-12-03, a build
    with Changes captures no side. Its view pass reads both sides through the
    stream of the base `Session`, at
    `crates/mokly-compare/src/comparison_views.rs:221`. The head-only pass of
    a build without Changes reads its views through the stream of the head
    `Session`, at `crates/mokly-compare/src/build_head_pass.rs:74`. That
    session has no view pass, so it forwards to its workers at
    `session.rs:212`.
  - Since 2026-12-02, the static workspace projection runs one task for each
    entry detail through the indexed tasks. It is `comparison_details::project`
    in `crates/mokly-static/src/comparison_details.rs:19-50`, which projects
    the workspace of each entry detail of a build with Changes.
  - Since 2026-12-03, that projection runs on the head `Session`, at
    `comparison_details.rs:38-40`. So no build reaches the task forward of
    `CapturedGeneration`.
  - Since 2026-12-06, every build streams the entry detail files, one JSON
    file for each catalogue entry, through the head generation, just before
    it writes the index (`crates/mokly-static/src/identity.rs:37` and
    `crates/mokly-static/src/detail_files.rs:48`). In every build that
    generation is the head `Session` without a view pass
    (`crates/mokly-cli/src/build_changes.rs:121` with Changes,
    `crates/mokly-cli/src/build_head.rs:42` without), which forwards at
    `session.rs:212`. So a dropped stream forward of the `Session`, or of
    `CancellableWorkers` or `CaptureWorkers` (`capture_workers.rs:68-70`, on
    the build chain at `crates/mokly-cli/src/render_runtime.rs:135-139`),
    also makes that encoding serial, and the head-only pass reads one view at
    a time. One timed run each of
    `mokly build --base 9d94cdcc --debug-timings` for Conductive pull request
    #709 at `fa86dd8b1`, on a 4 vCPU machine on 2026-12-06, spent 5.64 s on
    the detail ids and files with the serial code of `ddb4bd310` and 2.53 s
    with the stream.
  - Tests already cover some links:
    `crates/mokly-cli/src/_tests_/comparison_trace_tests.rs` covers
    `CancellableWorkers`, `crates/mokly-graph/src/_tests_/indexed_workers_tests.rs`
    covers `ThreadWorkers`, and
    `crates/mokly-compare/src/_tests_/scheduling/window_tests.rs:54-58` and
    `crates/mokly-compare/src/_tests_/scheduling/base_reader_tests.rs:72`
    assert the `CapturedGeneration` stream forward. Since the head-only view
    pass, `head_pass_starts_the_second_read_before_the_first_read_ends`
    (`crates/mokly-compare/tests/head_pass_tests.rs:67`) runs the head-only
    pass on two real `ThreadWorkers` threads through a head `Session` without
    a view pass, and it asserts that two reads overlap. So it covers the
    stream forward of that `Session`, and the sequential default fails it.
  - The render-key jobs of `RenderKeys::build_with_workers`
    (`crates/mokly-graph/src/render_inputs.rs:81-87`) also run through
    `comparison_tasks` and the `CancellableWorkers` and capture workers
    forwards, also in builds without Changes.
- **Problem:** No test checks the task forward of `Session`, the stream
  forward of a pass session with slot reads, or the capture workers forwards
  of either method. Only the stream forward of a `Session` without a view
  pass has a test. If a change removes one, the sequential
  default runs that work of a build on the calling thread, and no test fails.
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
    - `Session`, both methods: use `collection_support::probe` in
      `crates/mokly-graph/src/_tests_/collection_support.rs` and a
      `RenderWorkersMock::comparison_tasks` or `comparison_stream` clause on its
      workers, as `crates/mokly-graph/src/_tests_/render_parallel_tests.rs:133`
      sets a `comparison_tasks` clause. `probe` builds its workers with fixed
      clauses (`collection_support.rs:116-140`), so extend it, or replace
      `state.workers` as
      `crates/mokly-graph/src/_tests_/overlap_root/persistent_offer_tests.rs:234-237`
      does. The stream forward of a session without a view pass already has
      its test, as the Background says. For a pass session with slot reads,
      test that its stream runs on its own pool, because it never reaches the
      workers' forward.
    - The capture workers wrapper, both methods: a mock inner in
      `crates/mokly-cli/src/_tests_/capture_workers_tests.rs`, or the wrapper
      between `CancellableWorkers` and `ThreadWorkers` in
      `comparison_trace_tests.rs`, which already asserts that tasks run off
      the caller thread.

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
  - **D.** Move the composition of the build worker chain into one function:
    today `crates/mokly-cli/src/render_runtime.rs:132-139` wraps
    `ThreadWorkers` in `CaptureWorkers`, and `runtime` at `:191-194` adds
    `CancellableWorkers`. Test that a stream task and an indexed task through
    the composed chain run off the calling thread, as
    `indexed_comparison_tasks_keep_parent_timing_through_cli_worker_wrappers`
    in `crates/mokly-cli/src/_tests_/comparison_trace_tests.rs:17` does for
    `CancellableWorkers` over `ThreadWorkers`. The lines that D moves are in
    `Services::with_profile`, which Serve calls too
    (`crates/mokly-cli/src/serve_services.rs:121-131`). The test gives the
    chain a capture capacity double, as
    `crates/mokly-cli/src/_tests_/capture_workers_tests.rs:23-27` does for
    `PoolCaptureCapacity`.
    Cost: it changes runtime code of `build`, `publish`, and Serve, and it
    does not reach the `Session` forward, which still needs the `Session`
    test of A. It also catches a wrapper that the composition adds later
    without a forward, which A misses. Effort: Medium.
- **Left out:**
  - An end-to-end overlap test through the CLI, because real sidecars do not
    overlap on every run.
  - A build-duration assertion, because tests must not assert elapsed time.
  - A test of the task forward of `CapturedGeneration`, with `captured` in
    `crates/mokly-compare/src/_tests_/capture_usage/support.rs:40`, because no
    build reaches that forward since 2026-12-03.
  - A static projection test over a captured generation with two real render
    workers and readiness signals. No build runs the projection over a
    captured generation since 2026-12-03. `CapturedGeneration` is private to
    `mokly-compare`, so a test in `mokly-static` reaches only one link, and it
    repeats the overlap proof of `indexed_workers_tests.rs`.
  - Serve's `DeferredWorkers` forwards
    (`crates/mokly-cli/src/serve_eager_workers.rs:68` and `:65`), because they
    are not on the build path.
- **Wider fix:** B, because a missing forwarder then fails to compile, for
  every scheduler method and every new wrapper. It needs the user's approval,
  so `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md` holds it as
  an open decision. A branch that applies A keeps that item. B would also
  catch a new wrapper of the composition, which only D catches otherwise.
  So a branch that applies A while B is still open narrows this item to D
  instead of deleting it.
- **Previous examples:**
  `plans/follow-ups/projection-hint-forwarding-untested.md`, the same class of
  untested forwarder. `plans/follow-ups/sidecar-heap-growth-startup-untested.md`
  and `plans/follow-ups/api-worker-pause-wiring-untested.md`, the same wider
  class: wiring that a change can remove while every test still passes. On
  2026-12-06 a review of branch `calummoore/build-parallel-entry-details-qhxs`
  found the same silent loss of parallel work one level up: no test of its
  new entry detail stream ran real workers, so a move of the encoding off the
  workers passed every test. That branch added
  `encodes_each_detail_on_a_render_worker_and_not_on_the_writing_thread` in
  `crates/mokly-static/src/_tests_/detail_files_tests.rs`. It streams the
  details through one `ThreadWorkers` pool with two threads and checks that
  no `detail.build` span starts on the writing thread. It covers the detail
  module, not the forwards of this item.
- **Related:**
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: the open
    decision on the wider fix B.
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
  - `plans/follow-ups/ordered-results-helper.md`: a weak link. Its option B
    adds a layer on `schedule_comparison_stream`, whose forwards A here tests.
  - `plans/follow-ups/indexed-results-helper.md`: a weak link. Its option C
    moves `comparison_details::project` onto a typed helper over the indexed
    tasks, whose forwards A here tests for that projection.
- **Recommendation:** A. It is the best option that needs no approval and
  no runtime change, and B, which removes the silent fallback, waits for the
  user's approval first.
- **Action:** fix after merge, apply A, because the forwarders are outside the
  branches that found them, and one branch can test the stream and the task
  forwards with the same fixtures.
