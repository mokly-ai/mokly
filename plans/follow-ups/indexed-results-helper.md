# Parallel callers write their own failure stop

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, the wider fix that its
  review split off two test and docs findings.
- **Location:** `crates/mokly-static/src/comparison_details.rs:58`,
  `crates/mokly-graph/src/workers.rs:239`,
  `crates/mokly-graph/src/_tests_/stylesheet_workers_tests.rs:113`, and
  `crates/mokly-graph/workers.md:11`.
- **Reason:** The fix is a new public module in `mokly-graph` that moves the
  stylesheet scheduler too, which is larger than the review fixes of the branch
  that found it.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Indexed tasks:** `RenderGeneration::schedule_comparison_tasks` and
    `RenderWorkers::comparison_tasks` in `crates/mokly-graph`. They run a
    `ComparisonTask` once for each index on the render workers and pass no
    result back.
  - **Failure stop:** the rule that work for an index that has not started
    skips after an earlier index failed, while earlier indexes still run, so
    that the earliest failure in index order returns.
- **Background:** Two parallel callers keep the earliest failure in index
  order. The static workspace projection runs one `ComparisonTask`
  (`Projections` in `crates/mokly-static/src/comparison_details.rs`) through
  the indexed tasks. It keeps a result slot for each entry detail, an
  `AtomicUsize` of the earliest failed index updated with `fetch_min`, a skip
  check before each task, and a cancellation skip. Its result loop then
  returns the first failed or cancelled slot in path order
  (`comparison_details.rs:47-53`). `ThreadWorkers::stylesheets`
  (`crates/mokly-graph/src/workers.rs:239-264`) runs `par_iter` on its own
  pool and repeats the same index and skip for stylesheet roots. Its
  cancellation check comes from `CancellableWorkers::stylesheets`
  (`crates/mokly-cli/src/cancelled_work.rs:198-210`), which wraps each job.
- **Problem:** A caller can get the stop wrong in ways that its tests miss.
  Replacing `fetch_min` with a plain `store` lets a later failure overwrite an
  earlier one, so a path between them still runs. Since 2026-12-02 the
  projection has a test with an overlapping failure,
  `a_failed_path_stops_every_projection_of_a_later_path_that_has_not_started`
  in `crates/mokly-static/src/_tests_/comparison_details_tests.rs:97`. The
  stylesheet test (`stylesheet_workers_tests.rs:113`) has one failing root on a
  one-worker pool, so the same break passes every stylesheet test.
- **Impact if no action:** Each new parallel caller repeats the stop, and a
  wrong copy does more work after a failure than serial code did, with no
  failing test.
- **Root question:** How does every parallel caller keep one result per index
  and stop after its earliest failure without writing that stop itself?
- **Options:**
  - **A.** Keep the stop in each caller, and add an overlapping-failure case to
    the stylesheet test. Cost: every new caller still writes and tests its own
    stop. Effort: Small.
  - **B.** Share a type for the earliest failed index, with an update that can
    only move the index earlier, between the projection and the stylesheets.
    Cost: it prevents only the overwrite, not a missing or reversed skip
    check. Effort: Medium.
  - **C.** Add a typed helper in a new module of `mokly-graph` beside
    `ComparisonTask` (`workers.rs` has 291 of 300 lines):
    - It takes the scheduler (`&dyn RenderGeneration` or
      `&dyn RenderWorkers`), one input for each index, a fallible job, and a
      cancellation check as a closure, because `mokly-graph` cannot name the
      `mokly-static` trait `transaction::Cancellation`.
    - It keeps one result for each index until it returns, skips indexes after
      the earliest failure or a cancellation, and returns the results in index
      order or the earliest error.
    - Move the projection and `ThreadWorkers::stylesheets` onto it. Keep the
      projection's error priority: the first failed or cancelled index in path
      order returns. Keep each stylesheet root inside the render pool.
    - Test the overlap once beside
      `crates/mokly-graph/src/_tests_/indexed_workers_tests.rs`. The projection
      test
      `a_failed_path_stops_every_projection_of_a_later_path_that_has_not_started`
      can then move to the helper under the removal rule of the `testing`
      skill. The moved test keeps the start sender that its held thread owns
      and the release sender that the test owns, so a skipped job still fails
      at once.
    - Leave the cancellation check where option C of
      `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md` puts it: in
      the scheduler wrappers, before each job. Until that item lands, the
      helper runs the caller's check before each job, and that item then
      removes the helper's check with the other task checks. An index that a
      scheduler skipped returns `Cancelled` when the caller's check holds.
      That item also owns the cancellation test that
      `a_cancellation_stops_every_projection_that_has_not_started` becomes.
    - State in `crates/mokly-graph/workers.md` that the helper keeps one
      result for each index until it returns.

    Cost: a new public API and a change to the stylesheet scheduler. Effort:
    Medium.
- **Left out:** A model checker such as `loom`, because it is a new dependency
  and a test for the class. A stop signal returned by `ComparisonTask::run`,
  because it changes the "every index exactly once" contract that every
  scheduler forwarder shares, and C protects the same without that change.
- **Wider fix:** C, because callers then write no stop at all.
- **Previous examples:** `plans/follow-ups/comparison-error-order-one-schedule.md`,
  a finish order that hides a change to error priority.
- **Related:**
  - `plans/follow-ups/stream-forwarders-untested.md`: a weak link. Its option
    A tests the indexed task forwards that `comparison_details::project` uses,
    and option C here moves that projection onto the helper.
  - `plans/follow-ups/ordered-results-helper.md`: the same kind of typed
    helper, for the ordered stream. Design both together.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: its option C
    moves the cancellation skip into the schedulers and changes the "exactly
    once" rule to "at most once", which changes the reason in this item's Left
    out line. Design both together.
  - `plans/follow-ups/input-changes-from-view-comparison.md`: its option B
    removes the projection's base reads, so the projection tasks become cheap
    and the stylesheet scheduler stays the main caller.
  - `plans/follow-ups/postcss-request-order-varies.md`: its options order the
    stylesheet roots inside the same scheduler and use the same "first in root
    order" error rule, which the helper must keep.
  - `plans/follow-ups/css-bundling-global-pool.md`: it depends on
    `ThreadWorkers::stylesheets` running each root inside the render pool,
    which C moves.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: its option
    B removes the serial default bodies of the same schedulers, `stylesheets`
    included. It also changes the `Serial` double of
    `crates/mokly-graph/src/_tests_/stylesheet_workers_tests.rs`, which the
    stylesheet failure test uses.
  - `plans/follow-ups/threaded-test-waits-without-exit.md`: the projection
    overlap test that C moves is a recorded case of that class.
  - `plans/follow-ups/indexed-overlap-test-hangs-serially.md`: the overlap test
    of the helper goes beside its test file and can use its deadline.
  - `plans/follow-ups/serve-preparation-compresses-stylesheets.md`: its
    option E compresses each stylesheet text in the root jobs that
    `ThreadWorkers::stylesheets` schedules, which C here moves.
  - `plans/follow-ups/preparation-passes-skip-cancel-check.md`: the same root
    jobs. Its options D and E change the root jobs that
    `ThreadWorkers::stylesheets` schedules and their scheduler, which C here
    moves. Its option A checks only the loop after the jobs and the
    watch-rules walk. Neither item waits for the other.
- **Recommendation:** C. One helper owns the slots and the stop, and its tests
  cover the overlap for every caller.
- **Action:** fix after merge, apply C, because it adds a public API in
  `mokly-graph` and moves the stylesheet scheduler, beyond the review fixes of
  the branch that found it.
