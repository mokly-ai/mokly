# Queued jobs skip unusable work only per task

- **Severity:** Low. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  the wider fixes that its review split off finding 1 (a cancel check) and
  finding 7 (a stop after a failed write). Updated 2026-12-06 from branch
  `calummoore/build-parallel-entry-details-qhxs`, review finding 1: the new
  entry detail task skips after a cancel but not after a failed write.
- **Location:** `crates/mokly-cli/src/cancelled_work.rs:156-180`,
  `crates/mokly-graph/src/workers.rs:26-28`,
  `crates/mokly-graph/src/workers.rs:133-144`,
  `crates/mokly-graph/src/types.rs:202-203`,
  `crates/mokly-graph/src/comparison_stream.rs:38`,
  `crates/mokly-graph/workers.md:30-31`, the view pass task at
  `crates/mokly-compare/src/pass_slot_reads.rs:92-119`, and the entry detail
  task and its consumer at `crates/mokly-static/src/detail_files.rs:96-117`
  and `:161-196`.
- **Reason:** The fix changes shared schedulers in `mokly-graph` and
  `mokly-cli` and their contract, and neither branch that found it could make
  that change: the first branch fixed only its own reads, and the second
  branch, which added the entry detail task, had to keep its runtime code at
  commit `2797e9670` until its merge.

- **Terms:**
  - `ComparisonTask`: indexed work that a scheduler runs on the render
    workers, in `crates/mokly-graph/src/workers.rs`. Its rule says
    "Scheduling must call every index exactly once".
  - Ordered stream: `comparison_stream::parallel` in
    `crates/mokly-graph/src/comparison_stream.rs`. Workers run a window of
    twice the worker count of indices, and a consumer on the calling thread
    consumes each index in order. The view pass runs it on its own pass
    threads, twice the worker count, with a window of four indices for each
    pass thread: 32 on 4 CPUs (`crates/mokly-graph/src/view_pass.rs:27-45`).
    A `false` from `consume` stops new admission, but every admitted job
    still runs.
  - `CancellableWorkers`: the scheduler wrapper in
    `crates/mokly-cli/src/cancelled_work.rs` that checks a stop signal before some jobs.
  - View pass: the per-view pass of `mokly build` and `mokly publish` with
    Changes. Each slot of its ordered stream reads the head and then the base
    of one view, and the consumer compares and writes that view.
  - Head-only build: a build with `--no-changes`, a build without a base, or
    a build whose Changes became unavailable before the view pass.
- **Background:**
  - `CancellableWorkers` checks the command signal before a background,
    closure, document, stylesheet, or validation job. Its `capture_window`,
    `prefetch_tasks`, `comparison_tasks`, and `comparison_stream` methods pass
    the task on with no check (`cancelled_work.rs:156-180`). The same wrapper
    runs in Serve (`crates/mokly-cli/src/serve_eager_native.rs:166`,
    `crates/mokly-cli/src/serve_changes_native.rs:159`), where the signal is
    a base lifetime, not Ctrl+C.
  - The contract of the task schedulers leaves the checks to each task:
    `crates/mokly-graph/src/workers.rs:133-134`,
    `crates/mokly-graph/src/types.rs:202-203`, and
    `crates/mokly-graph/workers.md:30-31` say that the task or its caller
    keeps the cancellation checks.
  - The comparison slots check generation cancellation before they prepare a
    view (`crates/mokly-compare/src/comparison_slots.rs:102-103`). Only in
    Serve does that preparation restore a view from a capture.
  - The view pass task, `SlotReads::run` at
    `crates/mokly-compare/src/pass_slot_reads.rs:92-119`, reads the head, or
    takes the packed lead read of the head, then reads the base of each slot,
    and then runs the comparison slots. Each read checks cancellation
    (`crates/mokly-graph/src/view_validation.rs:260-262`). A failed read on
    either side stops the later reads
    (`crates/mokly-graph/src/view_validation.rs:101-103`).
  - A failed stage write of the view pass makes `consume` return `false`
    (`crates/mokly-compare/src/comparison_pipeline.rs:123-127` and
    `:154-157`). The reads of the slots that the stream already admitted have
    no skip for it.
  - The view pass does not reach `CancellableWorkers`. `ViewPass::schedule`
    runs `comparison_stream::parallel` on its own `ThreadWorkers`, at
    `crates/mokly-graph/src/view_pass.rs:58-63`. So a check in the
    `CancellableWorkers` wrapper never sees a job of the view pass. Only a
    stop skip inside `comparison_stream::parallel` reaches it.
  - Static assembly reads in `crates/mokly-static/src/assembly_views.rs` skip
    when the command signal is set or an earlier write failed (`Reads::run`,
    since commit `d2155653a`, #639). Since 2026-12-03, only a head-only build
    runs them.
  - Static workspace projections in
    `crates/mokly-static/src/comparison_details.rs` skip when the command
    signal is set or an earlier path failed (`Projections::run`).
  - Since 2026-12-06, the last output step of every `mokly build` and
    `mokly publish` encodes the current detail files, one JSON file for each
    current family under `mokly-viewer/entries/`. Both assembly paths call
    `identity::finalize` (`crates/mokly-static/src/assembly.rs:257`), which
    runs them through the ordered stream of the head generation
    (`crates/mokly-static/src/identity.rs:36` and
    `crates/mokly-static/src/detail_files.rs:76`). Its task, `Encodings::run`
    at lines 96-117, skips when the command signal is set (lines 105-108), but
    it has no stop skip. The doc comment of `Encodings`, at lines 89-90,
    states this cancel skip. A failed write of a detail file makes
    `Writes::consume` return `false` (lines 161-168), and the tasks that the
    stream already admitted still encode their families. Its consumer,
    `Writes::file` at lines 172-196, returns `Error::Cancelled` for a slot
    whose task saw the signal, and `InternalError::IncompleteDetails` for a
    slot that no task filled (line 184).
  - Collection jobs check through `Session::input`
    (`crates/mokly-graph/src/collection_jobs.rs:91`).
  - Prefetch jobs check at `crates/mokly-graph/src/session_prefetch.rs:26-29`.
    Since 2026-12-03, only Serve starts them.
  - Render-key jobs, `ExporterKeys::run` at
    `crates/mokly-graph/src/render_exporters.rs:49-63`, run through
    `comparison_tasks` with no check.
- **Problem:** Each task must remember two skips: one for a cancelled
  command, and one for a consumer that stopped. Render-key jobs still have no
  cancel check. The view pass task has no stop skip after a failed stage
  write. The entry detail task has no stop skip after a failed write of a
  detail file. Each new task copies these checks, as the entry detail task
  did on 2026-12-06, and option C must remove each copy again, so the fix
  grows with each new task.
- **Impact if no action:** A new task can do queued work after Ctrl+C or after
  its consumer failed, up to twice the worker count of jobs on the stream, and
  up to eight times the worker count in the view pass: 32 on 4 CPUs. The
  build still ends with the right error, but spends CPU and memory first.
- **Root question:** How does every queued job on the render workers skip work
  whose result can no longer be used, without each task repeating the check?
- **Options:**
  - **A.** Keep a check in each task. Add the missing cancel check to
    `ExporterKeys::run`, a stop skip after a failed stage write to the view
    pass task, and a stop flag to the entry detail task that
    `Writes::consume` sets when a write fails. Cost: every new task can still
    forget them. Effort: Small.
  - **B.** In `CancellableWorkers::comparison_stream`, wrap the task so that
    each job checks the command signal before it starts. A skipped job stores
    no result, and the consumer's own cancellation check returns the error.
    The entry detail consumer, `Writes::file` at
    `crates/mokly-static/src/detail_files.rs:172-196`, has no such check: a
    skipped slot stays `Waiting`, line 184 returns
    `InternalError::IncompleteDetails`, and a cancelled build then reports
    `BuildError::Interrupted` with that error as its cause, because the
    assembly runs inside `pre_installation::settle`
    (`crates/mokly-cli/src/static_build.rs:143-146`,
    `crates/mokly-cli/src/pre_installation.rs:19-25`). So B also needs the
    checkpoint change that C gives `Writes::file`.
    Cost: covers only the stream, does not reach the view pass, and changes
    Serve's base lifetime too.
    Effort: Medium.
  - **C.** Do B for `comparison_stream`, `comparison_tasks`,
    `capture_window`, and `prefetch_tasks`, and let
    `comparison_stream::parallel` skip admitted jobs once `consume` returned
    `false`. The view pass task then also skips after a failed stage write.
    Change the rule at `crates/mokly-graph/src/workers.rs:27` to
    "at most once, and a skipped index leaves no result". Change the same rule
    at `workers.rs:133-134`, `workers.md:11-12`, `workers.md:30-31`, and
    `crates/mokly-graph/src/types.rs:202-203`. Remove the task checks that
    this makes redundant: the
    stop flag and cancel check in `Reads::run` of `assembly_views.rs`, and the
    checks at `comparison_slots.rs:102-103`. Rewrite the stop tests in
    `crates/mokly-static/src/_tests_/assembly_views_stop_tests.rs`, which drive
    `Reads` through mock schedules, as scheduler tests, because they fail once
    `Reads::run` loses its checks. In the static workspace projection
    (`crates/mokly-static/src/comparison_details.rs`), the result loop of
    `project`, at lines 42-48, then finds a skipped index still waiting, in
    the `Waiting` arm at line 46, and reports
    `InternalError::IncompleteProjections`. Make that loop report
    `Error::Cancelled` for a waiting index when the command is cancelled, as
    the page-write stream does through its writer checkpoint
    (`checkpoint` at `crates/mokly-static/src/stage_writer.rs:167-169`, called
    at `crates/mokly-static/src/assembly_views.rs:120`), and remove the
    projection's own cancel check in `Projections::run`, at lines 70-73,
    which the scheduler check makes redundant. Rewrite the projection test
    `a_cancellation_stops_every_projection_that_has_not_started` in
    `crates/mokly-static/src/_tests_/comparison_details_tests.rs` as a
    scheduler test, because it drives `Projections::run` through a mock
    schedule and fails once the task check is gone. In the entry detail
    stream, remove the cancel check of `Encodings::run`
    (`crates/mokly-static/src/detail_files.rs:105-108`), which the scheduler
    check makes redundant. The doc comment of `Encodings`
    (`crates/mokly-static/src/detail_files.rs:89-90`) states that cancel skip
    of the task, so rewrite it to say that the scheduler skips the job. The
    detail stream reaches that check:
    `crates/mokly-cli/src/build_changes.rs:74` gives the assembler the head
    `Session` with no view pass, its stream forwards to its workers at
    `crates/mokly-graph/src/session.rs:212`, and
    `crates/mokly-cli/src/render_runtime.rs:210` wraps those workers in
    `CancellableWorkers`. In a build without Changes, the head capture
    forwards the stream at `crates/mokly-compare/src/capture_generation.rs:139`.
    A skipped index then leaves its slot `Waiting`, and `Writes::file` would
    fail a cancelled build with `InternalError::IncompleteDetails` (line 184).
    So make `Writes::file` call `StageWriter::checkpoint` first, which returns
    `Error::Cancelled` when the command signal is set, as the head-only page
    writes do at `crates/mokly-static/src/assembly_views.rs:120`. No code then
    builds the `Cancelled` states of the detail task and of the projection
    task, so remove those variants and their match arms
    (`crates/mokly-static/src/detail_files.rs:137-138` and `:183`, and
    `crates/mokly-static/src/comparison_details.rs:45` and `:106-107`),
    because the gate runs Clippy with `-D warnings`
    (`xtask/src/check/rust_commands.rs:168`). Rewrite
    `a_cancelled_command_encodes_no_detail_and_returns_cancelled` in
    `crates/mokly-static/src/_tests_/detail_files_tests.rs` as a scheduler
    test, because it drives `Encodings::run` through a mock schedule and
    fails once the task check is gone. Cost: a skipped render-key
    job leaves its module on the whole-bundle key
    (`crates/mokly-graph/src/render_inputs.rs:153-155`), so show that no later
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
- **Previous examples:** The missing cancel skip of static assembly reads,
  which a review of branch `calummoore/cpu-performance-issue-59gf` found on
  2026-12-01 and that branch fixed for static assembly only. Those reads had
  the stop skip from their first commit on that branch, but no cancel skip
  until that fix.
  The same review found no test of the stop skip, and that branch added
  `a_failed_write_stops_reads_that_have_not_started`. Commit `d2155653a`
  (#639) squashed both fixes onto `main`. On 2026-12-02 a review of branch
  `calummoore/conductive-page-writes-at-full-cpu-998a` found no test that
  cancels during the workspace projection, and that branch added one. On
  2026-12-06 a review of branch `calummoore/build-parallel-entry-details-qhxs`
  found that its new entry detail task skips after a cancel but not after a
  failed write. At most twice the worker count, less one, of short detail
  jobs run after such a write, and the output stays correct. On 2026-12-06,
  the agent session that runs the official performance checks and the
  merges for Cal, the maintainer of Mokly, held the runtime code of that
  branch at commit `2797e9670` until the merge, because its timed check in
  the E2B cloud build sandbox measured that commit. So that branch added the
  task without the stop skip, and the skip waits for this item.
- **Related:**
  - `plans/follow-ups/consumer-thread-css-analysis.md`: the same slot jobs. Under the option A of that item, those jobs also run the CSS analysis.
  - `plans/follow-ups/cancelled-capture-advances-render-count.md`: the same class, capture work that goes on after an interrupt, in the same file, `cancelled_work.rs`.
  - `plans/follow-ups/terminal-interrupt-names-no-restores.md`: its broad
    wording becomes true only after C.
  - `plans/follow-ups/build-sigterm-exit-delay.md`: the same class, build work
    that continues after a stop signal. Its cause is not known, and the
    queued jobs here are one possible cause.
  - `plans/follow-ups/projection-hint-forwarding-untested.md`: the same file,
    `cancelled_work.rs`, and the same class, a wrapper duty that fails with no
    sign.
  - `plans/follow-ups/early-base-capture-evicted-results.md`: it changes
    `prefetch_tasks`, which C wraps.
  - `plans/follow-ups/ordered-results-helper.md`: its helper owns the stream
    results of the consumers that use it, so it can host the stop skip for
    them. The view pass calls `comparison_stream::parallel` directly
    (`crates/mokly-graph/src/view_pass.rs:63`) and keeps its own slots, so C
    keeps the stop skip in that function.
  - `plans/follow-ups/capture-totals-use-extra-handoff.md`: the same file,
    `crates/mokly-cli/src/cancelled_work.rs`. Its option A changes the
    `capture_observer` forward of every wrapper, at `cancelled_work.rs:154`
    here, and C wraps the scheduler methods of the same wrapper. A branch
    that does one should check the other.
  - `plans/follow-ups/comparison-reads-bypass-side-permits.md`: the same
    code, the slot reads of the view pass at
    `crates/mokly-compare/src/pass_slot_reads.rs:92-119`. Option A here gives
    them a stop skip and C makes their queued jobs skip, and its option D
    adds reads inside them.
  - `plans/follow-ups/pass-writer-repeats-equality-check.md`: a weak link. It
    changes the stage write hand-off of the view pass, at
    `crates/mokly-compare/src/comparison_pipeline.rs:119-128`, whose failure
    is the failed stage write that makes `consume` return `false` here.
  - `plans/follow-ups/stream-forwarders-untested.md`: both change
    `RenderWorkers::comparison_stream` and `comparison_tasks` and their
    wrapper forwards.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: its
    option B removes the default bodies of the same scheduler methods. Until
    then, a wrapper above `CancellableWorkers` that drops a forward runs the
    jobs serially and skips the check that C adds.
  - `plans/follow-ups/indexed-results-helper.md`: its helper would own the
    projection's failure skip, and it leaves the cancel skip to C. Until C
    lands, the helper runs the caller's check before each job, and C removes
    that check with the other task checks. C also changes the "exactly once"
    rule that its Left out line relies on. Design both together.
  - `plans/follow-ups/page-write-window-head-of-line.md`: it changes
    `comparison_stream::parallel` and `Reads::run`, the same code.
  - `plans/follow-ups/input-changes-from-view-comparison.md`: it changes the
    projection code in `comparison_details.rs` that C adapts.
  - `plans/follow-ups/preparation-passes-skip-cancel-check.md`: the same class
    of cause, work that starts after a stop signal. Its two passes of graph
    preparation run on the preparing thread, not as scheduler jobs, so C here
    does not cover them. Neither item waits for the other.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same code. It moves head-only builds into the view pass, which removes the assembly reads whose job skips this item names.
  - `plans/follow-ups/failed-read-serializes-recovery-reads.md`: the same stop. A failed read of the view pass makes `consume` return `false`. Option C there keeps the stream reading in a validation-only mode after that failure, and option C here skips the admitted jobs once `consume` returns `false`. So a branch that does one must keep the rule of the other.
  - `plans/follow-ups/oversized-family-loses-size-warning.md`: the same function, `Writes::file` of `crates/mokly-static/src/detail_files.rs`. Its option A sends the `detail-size` warning before `Writes::file` returns an encode error. C here adds a checkpoint to the same function. The options do not conflict. The change that lands second adapts. Neither item waits for the other.
  - `plans/follow-ups/follow-up-text-errors-2026-12-08.md`: it records text problems of this item that a later branch fixes. Neither item waits for the other.
  - `plans/follow-ups/failed-stage-spans-report-ok.md`: the same function, `Encodings::run` of `crates/mokly-static/src/detail_files.rs`. Its options change the `detail.build` span there, and C here removes the cancel check of the same function. The change that lands second adapts. Neither item waits for the other.
  - `plans/follow-ups/size-warning-subject-and-message.md`: the same functions. Its options change the `detail-size` warning of `Writes::file` at `crates/mokly-static/src/detail_files.rs:186-192` and the flag callback of `Encodings::run` at `:111-113`. C here adds a checkpoint to `Writes::file` and removes the cancel check of `Encodings::run`. The change that lands second adapts. Neither item waits for the other.
  - `plans/follow-ups/input-failures-discard-warnings.md`: a weak link, the same producer. Its **Location** names `Writes::file`, the `detail-size` producer, and its options change when `build` collects and prints that warning. C here adds a checkpoint to `Writes::file`. The change that lands second keeps the warning of the first. Neither item waits for the other.
- **Recommendation:** C. The checks then live once in the schedulers, and a
  new task cannot forget them.
- **Action:** fix after merge, apply C, because it changes shared schedulers
  and a graph contract outside the branches that found it, and the second
  branch could change no runtime code before its merge.
