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
  [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-29-windows-base-names-under-the-path-rule), after a decision on the required methods of
  internal traits. That decision removed the reason to ask Cal, so the item no
  longer waits for his answer.
  Merged on 2026-12-04, on the branch `calummoore/json-data-views-mm0d`, with
  [`plans/follow-ups/stream-forwarders-untested.md`](https://github.com/mokly-ai/mokly/blob/49416ef4873c5648458dbefff2734fd3fad049a7/plans/follow-ups/stream-forwarders-untested.md),
  which recommended the same fix for the stream and task forwards. That item
  came on 2026-12-01 from the branch `calummoore/cpu-performance-issue-59gf`,
  outside the scope of its review, from the check of finding 6. On 2026-12-02
  the branch `calummoore/conductive-page-writes-at-full-cpu-998a` widened it to
  the indexed task forwards, with a test finding of its review.
  `main` kept that item until the branch `calummoore/json-data-views-mm0d`
  merged `main` on 2026-12-07. On 2026-12-06, #734 updated it for the view
  pass, and #744, from the branch `calummoore/build-parallel-entry-details-qhxs`,
  widened it: its first review round added the entry detail stream, and
  finding 2 of its second round added the option of one composed worker
  chain, E here. The merges moved those facts here from
  [the last version of that item on `main`](https://github.com/mokly-ai/mokly/blob/49a2337066b3d479f12334dff3e3f75e2ef828a0/plans/follow-ups/stream-forwarders-untested.md).
- **Location:** `crates/mokly-graph/src/types.rs:186-217`,
  `crates/mokly-graph/src/workers.rs:112-169`,
  `crates/mokly-graph/workers.md:38-66`,
  `crates/mokly-graph/src/session.rs:204` and `:215` (the stream and task
  forwards of `Session`),
  `crates/mokly-graph/src/view_pass.rs:52-67` (the stream of a view pass
  session),
  `crates/mokly-cli/src/capture_workers.rs:71` and `:68` (the stream and task
  forwards of `CaptureWorkers`) and `:130` and `:127` (those of
  `CountedWorkers`),
  `crates/mokly-compare/src/capture_generation.rs:134` and `:141` (the stream
  and task forwards of `CapturedGeneration`),
  `crates/mokly-cli/src/render_runtime.rs:133-167` and `:211-214` (the
  composition of the build worker chain),
  `crates/mokly-graph/src/types.rs:252-255` (the `kept_stylesheet` default),
  `crates/mokly-server/src/comparison_graph.rs:100-102` (its forward),
  `crates/mokly-compare/src/capture_styles.rs:96` (its reader), and
  `crates/mokly-graph/README.md:102-107`.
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
    stream, the capture window, the prefetch tasks, the background lookup, the
    stylesheets, the closure, the document, and the parallelism reads.
    **Background** names them.
  - **Forward:** a wrapper's own body for a scheduler method or for
    `kept_stylesheet` that calls its inner generation or workers.
  - **Kept text:** the compressed CSS and SHA-256 digest of each generated
    stylesheet that a render generation keeps, which
    `RenderGeneration::kept_stylesheet` shares with the comparison capture.
  - **Ordered stream:** `RenderGeneration::schedule_comparison_stream`. Its
    trait default runs every index on the calling thread
    (`crates/mokly-graph/src/types.rs:211`), and so does the default of
    `RenderWorkers::comparison_stream`
    (`crates/mokly-graph/src/workers.rs:142`). `ThreadWorkers` overrides it to
    run a window on the worker pool.
  - **Indexed tasks:** `RenderGeneration::schedule_comparison_tasks`. Its trait
    default also runs every index on the calling thread
    (`crates/mokly-graph/src/types.rs:204`), and so does the default of
    `RenderWorkers::comparison_tasks` (`crates/mokly-graph/src/workers.rs:135`).
    `ThreadWorkers` runs the indexes on the worker pool.
  - **View pass:** the per-view pass of `mokly build` and `mokly publish` with
    Changes. Each slot of its ordered stream reads the head and then the base
    of one view, and the calling thread compares and writes that view.
  - **Changes:** the comparison of the build's head catalogue with a base
    commit. A build has Changes unless it runs with `--no-changes` or its base
    side fails before the view pass.
  - **Head capture:** the `CapturedGeneration` that a build without Changes
    renders its head into, when the capture fits its memory bound.
- **Background:**
  - The scheduler methods of `RenderGeneration` are `comparison_parallelism`,
    `capture_parallelism`, `schedule_capture_window`,
    `schedule_comparison_tasks`, and `schedule_comparison_stream`
    (`crates/mokly-graph/src/types.rs:186-217`).
  - The scheduler methods of `RenderWorkers` are `capture_window`,
    `capture_parallelism`, `prefetch_tasks` for the prefetch tasks,
    `background` for the background lookup, `comparison_tasks`,
    `comparison_stream`, `comparison_parallelism`, `closure`, `document`, and
    `stylesheets` (`crates/mokly-graph/src/workers.rs:111-169`).
  - A build reaches the render workers through wrappers. A build without
    Changes reads through its head capture, `CapturedGeneration` in
    `crates/mokly-compare`, and a build with Changes reads through no
    capture. Then come `Session` in `crates/mokly-graph`, and
    `CancellableWorkers`, `CountedWorkers`, and `CaptureWorkers` in
    `crates/mokly-cli`, down to `ThreadWorkers`.
  - The forwards of the ordered stream and the indexed tasks on that chain:
    - `CapturedGeneration` (`crates/mokly-compare/src/capture_generation.rs:134`
      for the stream, `:141` for the tasks) forwards to its source. Only a
      build without Changes reads through it, as its head capture.
    - `Session` (`crates/mokly-graph/src/session.rs:204` and `:215`) calls its
      workers. Its stream has two paths. A session of the view pass goes
      through `ViewPass::schedule`, at
      `crates/mokly-graph/src/view_pass.rs:52-67`. When that session has slot
      reads, as the base pass session of every build with Changes has
      (`crates/mokly-compare/src/build_comparison.rs:132-134`), it runs the
      stream on its own `ThreadWorkers` pool (`view_pass.rs:41-43` and
      `:58-63`), so it never reaches the workers or their CLI wrappers. A pass
      session without slot reads forwards to its workers at `view_pass.rs:65`,
      and no build stream uses such a session. Another session forwards at
      `session.rs:212`.
    - `CancellableWorkers` (`crates/mokly-cli/src/cancelled_work.rs:179-184`),
      `CountedWorkers` (`crates/mokly-cli/src/capture_workers.rs:127-132`), and
      `CaptureWorkers` (`capture_workers.rs:68-73`) forward both to their inner
      workers.
    - These forwards predate the two branches that found them untested:
      `calummoore/cpu-performance-issue-59gf` and
      `calummoore/conductive-page-writes-at-full-cpu-998a`. They lie in three
      crates outside the files of those branches. Commit `cb60de072` (#647) of
      2026-12-02 added `CountedWorkers`.
  - `build` and `publish` always add `CountedWorkers`
    (`crates/mokly-cli/src/capture_workers.rs:98-155`), which wraps
    `CaptureWorkers` below `CancellableWorkers`, because they report progress:
    `crates/mokly-cli/src/one_shot_runtime.rs:42` always gives them phases,
    and `capture_reporting` at `crates/mokly-cli/src/render_runtime.rs:153-167`
    adds the wrapper when phases are set.
  - The comparison and, since 2026-12-01 (#639, `d2155653a`), the static page
    writes read their views through the stream. Since 2026-12-03, a build
    with Changes captures no side. Its view pass reads both sides through the
    stream of the base `Session`, at
    `crates/mokly-compare/src/comparison_views.rs:226`. The page writes of a
    build without Changes read through the stream of the head capture.
  - Since 2026-12-02, the static workspace projection runs one task for each
    entry detail through the indexed tasks. It is `comparison_details::project`
    in `crates/mokly-static/src/comparison_details.rs:19-50`, which projects
    the workspace of each entry detail of a build with Changes. Since
    2026-12-03, that projection runs on the head `Session`, at
    `comparison_details.rs:38-40`. So no build reaches the task forward of
    `CapturedGeneration`.
  - Since 2026-12-06, every build streams the entry detail files, one JSON
    file for each catalogue entry, through the head generation, just before
    it writes the index (`crates/mokly-static/src/identity.rs:36` and
    `crates/mokly-static/src/detail_files.rs:76`). In a build with Changes
    that generation is the head `Session` without a view pass
    (`crates/mokly-cli/src/build_changes.rs:74`), which forwards at
    `session.rs:212`. In a build without Changes
    (`crates/mokly-cli/src/build_prepare.rs:132-133` for `--no-changes`,
    `build_changes.rs:79-80` for Changes unavailable before the view pass), it
    is the head capture, which forwards to the head `Session` at
    `capture_generation.rs:139`, or the head `Session` itself when the capture
    does not fit its bound
    (`crates/mokly-compare/src/comparison_capture.rs:117-119`). So a dropped
    stream forward of either one, or of `CancellableWorkers`, `CountedWorkers`,
    or `CaptureWorkers` (`capture_workers.rs:71-73`, on the build chain at
    `crates/mokly-cli/src/render_runtime.rs:136-140`), also makes that
    encoding serial. One timed run each of
    `mokly build --base 9d94cdcc --debug-timings` for Conductive pull request
    #709 at `fa86dd8b1`, on a 4 vCPU machine on 2026-12-06, spent 5.64 s on
    the detail ids and files with the serial code of `ddb4bd310` and 2.53 s
    with the stream.
  - The render-key jobs of `RenderKeys::build_with_workers`
    (`crates/mokly-graph/src/render_inputs.rs:82-88`) also run through
    `comparison_tasks` and the `CancellableWorkers`, `CountedWorkers`, and
    `CaptureWorkers` forwards, also in builds without Changes.
  - Tests already cover some links of the stream and the tasks.
    `crates/mokly-cli/src/_tests_/comparison_trace_tests.rs` covers
    `CancellableWorkers`, and
    `crates/mokly-graph/src/_tests_/indexed_workers_tests.rs` covers
    `ThreadWorkers`. `crates/mokly-compare/src/_tests_/scheduling/window_tests.rs:54-58`
    and `crates/mokly-compare/src/_tests_/scheduling/base_reader_tests.rs:72`
    assert the `CapturedGeneration` stream forward.
    `counted_workers_forward_prefetch_to_the_inner_workers`, at
    `crates/mokly-cli/src/_tests_/capture_workers_tests.rs:22`, tests only the
    `prefetch_tasks` forward of `CountedWorkers`. The 8 tests of
    `crates/mokly-cli/src/_tests_/render_counts_tests.rs` run through the chain
    that `Command::with_capacity` builds in
    `crates/mokly-cli/src/_tests_/render_count_support.rs:54-89`:
    `CancellableWorkers` over `CountedWorkers` over `CaptureWorkers` over
    `ThreadWorkers`, with a `CaptureCapacityMock` and a `PhasesMock` for
    `CaptureCounts::new`. None of them asserts a stream or task forward.
  - Most scheduler methods have a default body that runs the work on the
    calling thread. Two defaults call other methods instead: `prefetch_tasks`
    calls `capture_window` with the limit of `capture_parallelism`
    (`workers.rs:125-128`), and both `capture_parallelism` defaults return
    `comparison_parallelism` (`types.rs:191-193`, `workers.rs:121-123`).
  - `ThreadWorkers` relies on both. `CaptureWorkers` relies on the
    `prefetch_tasks` default, which runs the early renders of Serve on its
    capture pool through its own `capture_window`. Since 2026-12-03, `build`
    and `publish` start no early renders, and the `early_render_workers`
    method is gone.
  - The "Wrapper forwards" section of `crates/mokly-graph/workers.md` lists
    the forwards that each wrapper must write. A wrapper that does not write
    one silently gets the default.
  - `RenderGeneration::kept_stylesheet`, at
    `crates/mokly-graph/src/types.rs:252-255`, has a default body that gives
    no kept text. `Session` gives the kept text of its generation, at
    `crates/mokly-graph/src/session.rs:262-264`.
  - The comparison capture, the bounded store of the inputs of one side of
    Changes, asks its source for that text before each stylesheet read, at
    `crates/mokly-compare/src/capture_styles.rs:96`. When the call gives
    none, the capture reads, compresses, and hashes the CSS again, and
    nothing fails.
  - Only Serve and a build without Changes make a capture. Only Serve's base
    capture reads through a wrapper today. Serve passes its base to the
    capture through `FrozenResources`, which forwards the method, at
    `crates/mokly-server/src/comparison_graph.rs:100-102`. Since 2026-12-03,
    `base_preparation_forwards_the_kept_stylesheet_buffer_and_digest` in
    `crates/mokly-cli/src/_tests_/serve_changes_base_tests.rs` tests that
    forward.
  - On 2026-12-03, the branch
    `calummoore/conductive-stylesheet-compilations-once-3nk2` estimated that
    the compression and the hash take about 0.5 ms for each stylesheet root.
    Conductive pull request #709 has 632 head stylesheet roots. So a lost
    `kept_stylesheet` forward costs each capture of #709 about 0.3 s of CPU,
    and a second compressed copy of about 12 MB.
  - `CapturedGeneration`, `BaseReader`, and `RecordingGeneration` in
    `crates/mokly-compare/src` keep the default. So do the test doubles
    `CompleteGeneration`, in
    `crates/mokly-compare/tests/byte_equal_support/complete_generation.rs`,
    and `Generation`. No capture reads through those three wrappers today.
  - A new capture of a `CapturedGeneration` reads its source instead, at
    `crates/mokly-compare/src/comparison_capture.rs:94-107`. Serve's
    classification wraps the captured base in `BaseReader`, and each view in
    `RecordingGeneration`, after the capture, at
    `crates/mokly-compare/src/base_classification.rs:214-218` and
    `crates/mokly-compare/src/comparison_preparation.rs:95-105` and lines
    188-198.
- **Problem:** A wrapper that drops a forward, or a new wrapper that never had
  one, runs that work of a build serially, and nothing fails. Without the
  `kept_stylesheet` forward, the capture behind the wrapper compresses and
  hashes each kept stylesheet again, and nothing fails either. The class has
  four recorded cases, which **Previous examples** gives. No test checks the
  `CapturedGeneration` task forward, or the `Session`, `CountedWorkers`, and
  `CaptureWorkers` forwards of the stream and the tasks.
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
    - `Session`, both methods: use `collection_support::probe` in
      `crates/mokly-graph/src/_tests_/collection_support.rs` and a
      `RenderWorkersMock::comparison_tasks` or `comparison_stream` clause on
      its workers, as
      `crates/mokly-graph/src/_tests_/render_parallel_tests.rs:139` sets a
      `comparison_tasks` clause. `probe` builds its workers with fixed
      clauses (`collection_support.rs:116-142`), so extend it, or replace
      `state.workers` as
      `crates/mokly-graph/src/_tests_/overlap_root/persistent_offer_tests.rs:234-237`
      does. Test the stream forward of a session without a view pass. For a
      pass session with slot reads, test that its stream runs on its own pool,
      because it never reaches the workers' forward.
    - `CaptureWorkers`, both methods: a mock inner in
      `crates/mokly-cli/src/_tests_/capture_workers_tests.rs`, or the wrapper
      between `CancellableWorkers` and `ThreadWorkers` in
      `comparison_trace_tests.rs`, which already asserts that tasks run off
      the caller thread.
    - `CountedWorkers`, both methods: a mock inner in
      `crates/mokly-cli/src/_tests_/capture_workers_tests.rs`, beside
      `counted_workers_forward_prefetch_to_the_inner_workers`, or both
      wrappers between `CancellableWorkers` and `ThreadWorkers` in
      `comparison_trace_tests.rs`, or the chain of `Command::with_capacity`
      that **Background** names.

    The `kept_stylesheet` forward of `FrozenResources` has had its test since
    2026-12-03. The other scheduler methods keep untested forwards. B makes
    most of these tests redundant. Cost: it catches a dropped forward, not a
    new wrapper without one. Effort: Small.

  - **B.** Remove the default bodies of the scheduler methods and of
    `kept_stylesheet`, so that a wrapper without a forward fails to compile:
    - `ThreadWorkers` gets explicit bodies for `prefetch_tasks` and
      `capture_parallelism`, and `CaptureWorkers` for `prefetch_tasks`. They
      take these bodies from the defaults today. `CaptureWorkers` already
      writes its own `capture_parallelism`
      (`crates/mokly-cli/src/capture_workers.rs:53-58`).
    - Intentional serial implementations get explicit serial bodies: for
      example `RecordingGeneration` in
      `crates/mokly-compare/src/reuse_generation.rs` and `SerialStylesheets`
      in `crates/mokly-cli/src/serial_stylesheets.rs`.
    - Hand-written test doubles get the scheduler bodies that they lack, such
      as `Generation` in
      `crates/mokly-compare/src/_tests_/scheduling/generation.rs`, which writes
      only `comparison_parallelism` and `schedule_comparison_stream`, at lines
      61 and 64, `Serial` in
      `crates/mokly-graph/src/_tests_/stylesheet_workers_tests.rs`, and
      `SharedSlots` in `crates/mokly-compare/tests/build_pass_tests/support.rs`,
      which writes only `comparison_parallelism`, `capture_parallelism`, and
      `run`.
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
      gives `false` (lines 150-152). A wrapper that drops either forward still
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
        (`crates/mokly-graph/src/workers.rs:193`), `Serial`
        (`crates/mokly-graph/src/_tests_/stylesheet_workers_tests.rs:94`),
        `SharedSlots`
        (`crates/mokly-compare/tests/build_pass_tests/support.rs:57`),
        `DeferredWorkers` (`crates/mokly-cli/src/serve_eager_workers.rs:47`),
        `CaptureWorkers` and `CountedWorkers`
        (`crates/mokly-cli/src/capture_workers.rs:49` and `:106`),
        `CancellableWorkers` (`crates/mokly-cli/src/cancelled_work.rs:156`),
        and `SerialStylesheets` (`crates/mokly-cli/src/serial_stylesheets.rs:25`).
      - `RenderGeneration`: `Session` (`crates/mokly-graph/src/session.rs:100`),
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
  - **E.** Move the composition of the build worker chain into one function:
    today `crates/mokly-cli/src/render_runtime.rs:133-142` wraps
    `ThreadWorkers` in `CaptureWorkers`, `capture_reporting` at `:153-167`
    adds `CountedWorkers`, and `runtime` at `:211-214` adds
    `CancellableWorkers`. Test that a stream task and an indexed task through
    the composed chain run off the calling thread, as
    `indexed_comparison_tasks_keep_parent_timing_through_cli_worker_wrappers`
    in `crates/mokly-cli/src/_tests_/comparison_trace_tests.rs:17` does for
    `CancellableWorkers` over `ThreadWorkers`. The lines that E moves are in
    `Services::with_profile`, which Serve calls too, with no phases and so
    with no `CountedWorkers` (`crates/mokly-cli/src/serve_services.rs:121-131`),
    so the function keeps that difference. The test gives the chain a
    capture capacity double, as
    `crates/mokly-cli/src/_tests_/capture_workers_tests.rs:41-45` does for
    `PoolCaptureCapacity`, and a phases double for `CaptureCounts::new`.
    `Command::with_capacity` in
    `crates/mokly-cli/src/_tests_/render_count_support.rs:54-89` already
    composes that chain in a test, with both doubles.
    Cost: it changes runtime code of `build`, `publish`, and Serve, and it
    does not reach the `Session` forward, which still needs the `Session`
    test of A. It also catches a wrapper that the composition adds later
    without a forward, which A misses. Effort: Medium.
- **Left out:**
  - A runtime guard in the defaults, because a default cannot tell a dropped
    forward from a caller that wants the serial behaviour, such as a mock.
  - A test that asserts build duration, because tests must not assert elapsed
    time.
  - An end-to-end overlap test through the CLI, because real sidecars do not
    overlap on every run.
  - A test of the task forward of `CapturedGeneration`, with `captured` in
    `crates/mokly-compare/src/_tests_/capture_usage/support.rs:40`, beside
    `source_tests.rs`, because no build reaches that forward since 2026-12-03.
  - A static projection test over a captured generation with two real render
    workers and readiness signals. No build runs the projection over a
    captured generation since 2026-12-03. `CapturedGeneration` is private to
    `mokly-compare`, so a test in `mokly-static` reaches only one link, and it
    repeats the overlap proof of `indexed_workers_tests.rs`.
  - Tests of Serve's `DeferredWorkers` forwards
    (`crates/mokly-cli/src/serve_eager_workers.rs:68` and `:65`) in A, because
    they are not on the build path.
  - A `kept_stylesheet` default that forwards through an accessor of the inner
    generation, because a wrapper that checks or records reads would then skip
    its checks.
  - A kept text that each capture call passes beside the generation, because a
    call site that passes none fails in the same silent way.
- **Wider fix:** B, because it removes the silent fallback for every
  scheduler method, for `kept_stylesheet`, and for every new wrapper. That
  includes a new wrapper of the composition of the build worker chain, which
  only E catches otherwise. A branch that applies only A keeps this item.
- **Previous examples:**
  `plans/follow-ups/projection-hint-forwarding-untested.md` records the same
  class of wrapper duty that fails with no sign.
  `plans/follow-ups/sidecar-heap-growth-startup-untested.md` and
  `plans/follow-ups/api-worker-pause-wiring-untested.md` record the same wider
  class: wiring that a change can remove while every test still passes. On
  2026-12-06 a review of the branch
  `calummoore/build-parallel-entry-details-qhxs` found the same silent loss of
  parallel work one level up: no test of its new entry detail stream ran real
  workers, so a move of the encoding off the workers passed every test. That
  branch added
  `encodes_each_detail_on_a_render_worker_and_not_on_the_writing_thread` in
  `crates/mokly-static/src/_tests_/detail_files_tests.rs`. It streams the
  details through one `ThreadWorkers` pool with two threads and checks that
  no `detail.build` span starts on the writing thread. It covers the detail
  module, not the forwards of this item. The four recorded cases of the class
  here are:
  - The ordered stream forwards and the indexed task forwards, from the item
    that the **Added** line names.
  - The `kept_stylesheet` forward of `FrozenResources`, from the review of
    2026-12-03 that the **Added** line names.
  - The two retained reads of the per-view pass session, the session that
    the per-view pass of a build with Changes reads through:
    - Before commit `b37b5e2b0`, that session kept the `None` defaults of
      `retained_document_evidence` and `retained_comparison_input`
      (`crates/mokly-graph/src/types.rs:140-150`). Nothing failed.
    - In the E2B sandbox, the #709 comparison then spent 125.6 s in
      `review.resource-graph`, and it admitted only 4,140 of 6,868 views by
      their identity.
    - That commit added both bodies, at
      `crates/mokly-graph/src/session.rs:138-145`. A local #709 build then
      spent 1.7 s in `review.resource-graph` and admitted all 6,868 views.
    - No option here would have caught this case at compile time. The
      per-view pass is a mode of `Session`, and `Session` needs a body for
      both reads in its plain mode too. So B and D only make that `None` body
      explicit.
- **Related:**
  - `plans/follow-ups/capture-totals-use-extra-handoff.md`: the same class and
    the same file. Its Impact names the `None` default of
    `RenderWorkers::capture_observer` (`crates/mokly-graph/src/workers.rs:108-110`),
    which hides a dropped forward and drops the render count with no error.
    B here keeps that default, because the method places no work, and the
    option A of that item changes that method and each of its forwards. Its
    recommended option D removes that method, each of its forwards, and
    `CountedWorkers`, whose stream and task forwards option A here tests. No
    option of either item depends on the other.
  - `plans/follow-ups/page-write-window-head-of-line.md`: a weak link. Its
    option B, which it recommends, moves the page writes off the ordered
    stream, whose forwards option A here tests and B here makes required.
    Neither item waits for the other.
  - [`plans/follow-ups/parallel-snapshot-renders.md`](https://github.com/mokly-ai/mokly/blob/ac82da15f7eb9d74fc464f12f39d95536855a5ab/plans/follow-ups/parallel-snapshot-renders.md): #734 deleted the item on 2026-12-06 after its facts moved into the view pass. Its option B reads the before documents of the comparison writer through `schedule_comparison_stream`, so it relies on the stream forwards that option A here tests and B here makes required. Neither item waits for the other.
  - `plans/follow-ups/removed-detail-usage-restore.md`: the same class. Its option C adds a usage read to `RenderGeneration` with a default that reads `render`, and `BaseReader` must forward it. Neither item waits for the other.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same class and the same wrappers. Its new pass method of `Comparison` or `RenderGeneration` has no default body, so every decorator must forward it. Its work also removes the head capture, whose `CapturedGeneration` stream forward this item names, from the reads of a build without Changes. Serve's base capture keeps that forward. Neither item waits for the other.
  - `plans/follow-ups/projection-hint-forwarding-untested.md`: the same class,
    a wrapper duty that fails with no sign, and its option C is the same kind
    of fix, a default body removed from an internal trait.
  - `plans/follow-ups/retained-evidence-decodes-closure-twice.md`: the same
    class. Its option C adds a retained closure read to `RenderGeneration`
    with no default body, so that each wrapper forwards it or declines it in
    its own body. The per-view pass session must answer that read too, as the
    fourth recorded case shows. Neither item waits for the other.
  - `plans/follow-ups/comparison-identity-copies-metadata.md`: the same class.
    Its option D adds a `RenderGeneration` read for the view pass, with no
    default body. Neither item waits for the other.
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
    gives the scheduler bodies that it lacks. Its option C also moves
    `comparison_details::project` onto a typed helper over the indexed tasks,
    whose forwards A here tests for that projection, a weak link.
  - `plans/follow-ups/ordered-results-helper.md`: a weak link, the same
    code. Its option B adds a typed helper on top of
    `schedule_comparison_stream`, whose forwards A here tests and whose
    serial default the **Location** here names. Neither item waits for the
    other.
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
  - [`plans/follow-ups/serve-early-render-selection-unused.md`](https://github.com/mokly-ai/mokly/blob/ac82da15f7eb9d74fc464f12f39d95536855a5ab/plans/follow-ups/serve-early-render-selection-unused.md): #734 deleted the item on 2026-12-06 after the view-pass change removed early renders from build and publish. Its Background relied on the `prefetch_tasks` default, which asks the outer wrapper for the workers of each batch. Its option B changed the early-render selection of `CaptureWorkers`. B here gives `CaptureWorkers` an explicit `prefetch_tasks` body in place of that default. Neither item waits for the other.
  - `plans/follow-ups/threaded-test-waits-without-exit.md`: a weak link, the
    same test file and one shared cause. One of its recorded waits is the
    barrier of `indexed_tasks_overlap_once_on_the_existing_pool`, at
    `crates/mokly-graph/src/_tests_/indexed_workers_tests.rs:20`, the test of
    the `ThreadWorkers` link here. A lost `ThreadWorkers::comparison_tasks`
    override hangs that wait for 300 s, because the trait default runs both
    indexes on the calling thread. B here makes that override required. The
    rule of that item covers the other waits. Neither item waits for the
    other.
  - `plans/follow-ups/rebuild-rehashes-unchanged-resources.md`: the same kept
    digest and the same file. Its Background relies on the capture that takes
    the kept digest through `kept_stylesheet`, at
    `crates/mokly-compare/src/capture_styles.rs:96-100`, in place of a second
    hash. A lost forward of that method brings the second hash back, the case
    here. Its Location names the digest reads of `FrozenResources` in
    `crates/mokly-server/src/comparison_graph.rs`, the wrapper whose
    `kept_stylesheet` forward, at lines 100-102, this item names. Neither item
    waits for the other.
  - `plans/follow-ups/cancelled-capture-advances-render-count.md`: a weak link,
    the same wrapper and the same test chain. Its option C wraps the observer
    in `CancellableWorkers::capture_observer`, in the impl of
    `crates/mokly-cli/src/cancelled_work.rs` that also holds the stream and
    task forwards that this item names. B here keeps the `capture_observer`
    default, so a wrapper that drops that forward still loses the count, and
    the filter of that option C, with no sign. Its interrupt test, at
    `crates/mokly-cli/src/_tests_/render_counts_tests.rs:91`, runs through the
    chain of `Command::with_capacity`, which A here can use. Neither item
    waits for the other.
  - `plans/follow-ups/default-sidecar-count.md`: a weak link, the same code.
    The view pass takes its read capacity from the `capture_parallelism` of
    its session, at `crates/mokly-compare/src/pass_slot_reads.rs:54-60`. That
    call reaches `CaptureWorkers::capture_parallelism`, at
    `crates/mokly-cli/src/capture_workers.rs:53-58`, the smaller of the worker
    count and the sidecar capacity. On the way, it passes the forwards of
    `Session`, `CancellableWorkers`, and `CountedWorkers`. A dropped forward
    returns the worker count by default, so the sidecar capacity, which that
    item sizes, would no longer bound the slot read limits. B here makes
    those forwards required. E here moves the worker chain at
    `crates/mokly-cli/src/render_runtime.rs:133-142`, where that item reads
    the worker count. Neither item waits for the other.
  - `plans/follow-ups/scripts-off-flag-record.md`: a weak link, the same
    class. There a base provider wrapper can drop the scripts-off flag, and
    no test fails, as a wrapper here can drop a forward. The fixes share no
    code. Neither item waits for the other.
  - On 2026-12-02 #662 replaced the unused scheduling path. The earlier
    `schedule-comparison-tasks-unused.md` item recorded the wrapper defaults.
  - `plans/follow-ups/conductive-cloud-build-time-check.md`: its step 2
    records the output stage span. A dropped forwarder can slow that span.
  - [oversized-family-loses-size-warning.md](./oversized-family-loses-size-warning.md): a weak link, the same file. This item names the stream of `crates/mokly-static/src/detail_files.rs` that writes the detail files, and option A of that item keeps the size warning flag with each encode result that the stream hands to `Writes::file`. Neither item waits for the other.
- **Recommendation:** B. A missing forward then cannot compile, so no wrapper
  can lose a parallel phase or the kept text of its capture in silence. D
  also fails the build on a dropped forward, but a new wrapper escapes it
  without a second rule, and each wrapper must write every default method,
  not only its forwards. E catches a new wrapper of the build worker chain,
  but it changes runtime code of `build`, `publish`, and Serve, and B catches
  that wrapper too.
- **Action:** fix after merge, apply B, because it changes the two scheduler
  traits and their implementations in four crates, beyond the test finding of
  the branch that found it.
