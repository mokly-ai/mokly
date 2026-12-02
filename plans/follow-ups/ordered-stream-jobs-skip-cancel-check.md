# Queued worker jobs skip unusable work only per task

- **Severity:** Low. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  the wider fixes that its review split off finding 1 (a cancel check) and
  finding 7 (a stop after a failed write).
- **Location:** `crates/mokly-cli/src/cancelled_work.rs:151`,
  `crates/mokly-graph/src/workers.rs:26`,
  `crates/mokly-graph/src/workers.rs:131`,
  `crates/mokly-graph/src/comparison_stream.rs:38`,
  `crates/mokly-graph/workers.md:25`.
- **Reason:** The fix changes shared schedulers in `mokly-graph` and
  `mokly-cli` and their contract, outside the files of the branch that found
  it, and that branch already fixed its own reads.

- **Terms:**
  - `ComparisonTask`: indexed work that a scheduler runs on the render
    workers, in `crates/mokly-graph/src/workers.rs`. Its rule says
    "Scheduling must call every index exactly once".
  - Ordered stream: `comparison_stream::parallel` in
    `crates/mokly-graph/src/comparison_stream.rs`. Workers run a window of
    twice the worker count of indices, and a consumer on the calling thread
    consumes each index in order. A `false` from `consume` stops new
    admission, but every admitted job still runs.
  - `CancellableWorkers`: the scheduler wrapper in
    `crates/mokly-cli/src/cancelled_work.rs`. It checks the command signal
    before a background, closure, document, stylesheet, or validation job.
    Its `capture_window`, `prefetch_tasks`, `comparison_tasks`, and
    `comparison_stream` methods pass the task on with no check (lines 151 to
    175). The same wrapper runs in Serve
    (`crates/mokly-cli/src/serve_eager_native.rs:166`,
    `crates/mokly-cli/src/serve_changes_native.rs:158`), where the signal is
    a base lifetime, not Ctrl+C.
- **Background:** The contract of the task schedulers leaves the checks to
  each task: `crates/mokly-graph/src/workers.rs:131-133` and
  `crates/mokly-graph/workers.md:25` say that the caller keeps "the
  cancellation checks". The tasks today: the comparison slots check
  generation cancellation before a restore
  (`crates/mokly-compare/src/comparison_slots.rs:98-99`); static assembly
  reads in `crates/mokly-static/src/assembly_views.rs` skip when the command
  signal is set or an earlier write failed (`Reads::run`, since commit
  `c742f15ea`); collection jobs check through `Session::input`
  (`crates/mokly-graph/src/collection_jobs.rs:35`); prefetch jobs check at
  `crates/mokly-graph/src/session_prefetch.rs:26-29`. Render-key jobs,
  `ExporterKeys::run` at `crates/mokly-graph/src/render_exporters.rs:49-63`,
  run through `comparison_tasks` with no check.
- **Problem:** Each task must remember two skips: one for a cancelled
  command, and one for a consumer that stopped. Static assembly reads had the
  stop skip from their first commit, `b2efc903e`, but no cancel skip until
  review finding 1 of 2026-12-01, and render-key jobs still have no cancel
  check.
- **Impact if no action:** A new task can do queued work after Ctrl+C or after
  its consumer failed, up to twice the worker count of jobs on the stream. The
  build still ends with the right error, but spends CPU and memory first.
- **Root question:** How does every queued job on the render workers skip work
  whose result can no longer be used, without each task repeating the check?
- **Options:**
  - **A.** Keep a check in each task. Add the missing cancel check to
    `ExporterKeys::run`. Cost: every new task can still forget it. Effort:
    Small.
  - **B.** In `CancellableWorkers::comparison_stream`, wrap the task so that
    each job checks the command signal before it starts. A skipped job stores
    no result, and the consumer's own cancellation check returns the error.
    Cost: covers only the stream, and it changes Serve's base lifetime too.
    Effort: Medium.
  - **C.** Do B for `comparison_stream`, `comparison_tasks`,
    `capture_window`, and `prefetch_tasks`, and let
    `comparison_stream::parallel` skip admitted jobs once `consume` returned
    `false`. Change the rule at `workers.rs:26` to "at most once, and a
    skipped index leaves no result", and the text at `workers.rs:131-133` and
    `workers.md:25`. Remove the task checks that this makes redundant: the
    stop flag and cancel check in `Reads::run` of `assembly_views.rs`, and the
    checks at `comparison_slots.rs:98-99`. Rewrite the stop tests in
    `crates/mokly-static/src/_tests_/assembly_views_stop_tests.rs`, which drive
    `Reads` through mock schedules, as scheduler tests, because they fail once
    `Reads::run` loses its checks. Cost: a skipped render-key job
    leaves its module on the whole-bundle key
    (`crates/mokly-graph/src/render_inputs.rs:146-148`), so show that no later
    work uses that key after a cancel. Test the cancel skip in
    `crates/mokly-cli/src/_tests_/comparison_cancellation_tests.rs` and the
    stop skip beside `crates/mokly-graph/src/_tests_/stream_workers_tests.rs`.
    Effort: Medium.
- **Left out:** A cancelling wrapper of the whole generation, because it must
  forward every trait method and covers no job that C misses. A check in
  `Session::schedule_comparison_stream`, because it reads the same signal as B
  and only moves the wrapper.
- **Wider fix:** C, because the shared schedulers then cover every task, for
  both skips.
- **Previous examples:** Review finding 1 of 2026-12-01 on branch
  `calummoore/cpu-performance-issue-59gf`, fixed in commit `c742f15ea` for
  static assembly only. Review finding 7 found no test of the stop skip, and
  commit `408c86561` added one.
- **Related:**
  - `plans/follow-ups/terminal-interrupt-names-no-restores.md`: its broad
    wording becomes true only after C.
  - `plans/follow-ups/build-sigterm-exit-delay.md`: the same cause, build work
    that continues after a stop signal.
  - `plans/follow-ups/projection-hint-forwarding-untested.md`: the same file,
    `cancelled_work.rs`, and the same class, a wrapper duty that fails with no
    sign.
  - `plans/follow-ups/early-base-capture-evicted-results.md`: it changes
    `prefetch_tasks`, which C wraps.
  - `plans/follow-ups/ordered-results-helper.md`: its helper owns the stream
    results, so it can host the stop skip of C.
  - `plans/follow-ups/marker-reads-head-twice.md`: its options C and E rely on
    a cancellation check before each read of static assembly. C here moves
    the check of `Reads::run` into the shared scheduler, so that check stays.
    Neither item waits for the other.
  - `plans/follow-ups/stream-forwarders-untested.md`: both change `RenderWorkers::comparison_stream` and its wrapper forwards.
  - `plans/follow-ups/schedule-comparison-tasks-unused.md`: both edit the comparison task text of `crates/mokly-graph/workers.md`.
- **Recommendation:** C. The checks then live once in the schedulers, and a
  new task cannot forget them.
- **Action:** fix after merge, apply C, because it changes shared schedulers
  and a graph contract outside the branch that found it.
