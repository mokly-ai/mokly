# The interrupt rule does not name queued restores

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  outside the scope of its review, from the check of finding 1. Corrected on
  2026-12-02 after round 2 of the review of the branch
  `calummoore/comparison-copies-by-reference-nvrk`: the former head read of
  `same_document` ran on the calling thread. The comparison result now
  supplies the byte equality and the writer makes no head read.
- **Location:** `docs/protocol/mokly-terminal-errors.md:68-69`.
- **Reason:** The wording changes a requirement of a protocol doc, which needs
  the user's decision.

- **Terms:**
  - First interrupt: the first SIGINT, SIGTERM, or SIGHUP that `mokly build`
    or `mokly publish` receives (`crates/mokly-cli/src/interrupts.rs:121`).
  - Capture restore: a read of a view that the head or base capture kept. It
    decodes the stored view and does not render it. The capture is in
    `crates/mokly-compare/src/capture_generation.rs`.
  - Render-key job: `ExporterKeys::run` in
    `crates/mokly-graph/src/render_exporters.rs`, which computes the key of a
    module's inputs during graph preparation.
- **Background:** `docs/protocol/mokly-terminal-errors.md:68-69` says: "The first
  interrupt cancels source reads, graph preparation, and queued renders, then
  drains the sidecar pool." The queued jobs of a build and their checks today:
  `CancellableWorkers` (`crates/mokly-cli/src/cancelled_work.rs`) checks
  background, closure, document, stylesheet, and validation jobs. Queued
  restores check in their task: the comparison at
  `crates/mokly-compare/src/comparison_slots.rs:102-103`, and static assembly in
  `crates/mokly-static/src/assembly_views.rs` since commit `d2155653a`
  (#639, 2026-12-01).
  Collection jobs call `Session::input` at `crates/mokly-graph/src/collection_jobs.rs:92`.
  It checks cancellation at line 125. Prefetch jobs check at
  `crates/mokly-graph/src/session_prefetch.rs:26-29`. Render-key jobs have no
  check (`render_exporters.rs:49-63`). Graph preparation stops at its next
  checkpoint, such as `crates/mokly-graph/src/planning.rs:38`, so render-key
  jobs already in a batch still run.
- **Problem:** The rule names queued renders only. A queued restore is not a
  render, so the rule does not say whether it stops.
- **Impact if no action:** A later change can let queued restores run after
  the first interrupt and still meet the words of the rule.
- **Root question:** Which queued work must the first interrupt stop?
- **Options:**
  - **A.** Change "queued renders" to "queued renders and capture restores".
    Queued comparison and assembly restores already check cancellation.
    The comparison writer checks before each before document read, including
    a deferred read. The removed-detail reads in
    `crates/mokly-compare/src/projection_removed.rs` run on the calling
    thread and can start capture restores after the first interrupt. The
    base usage reads of removed screens and components, at
    `crates/mokly-compare/src/projection_inputs.rs:47`, also start with no
    check. They restore no capture. A kept view returns its retained usage, at
    `crates/mokly-compare/src/capture_generation.rs:108-113`, and another
    view reads the base session. So A waits for
    `plans/follow-ups/capture-restores-skip-cancel-check.md`, whose options
    each add the check to the restores. Effort: Small.
  - **B.** Change it to "every queued job that has not started". Cost: the code
    does not meet it today, because render-key jobs run without a check. It
    needs option C of `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`
    first. Effort: Small for the words, Medium with the code.
  - **C.** Keep the words. Effort: Small.
- **Left out:** A list of every job kind, because it goes stale with each new
  job kind and repeats the code.
- **Wider fix:** B, because it covers each new job kind without a doc change,
  once the schedulers check every job.
- **Previous examples:** Before commit `d2155653a` (#639, 2026-12-01), static
  assembly could start queued capture restores after the first interrupt, and
  the words of the rule allowed it.
- **Related:**
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: B waits for
    its option C.
  - `plans/follow-ups/build-sigterm-exit-delay.md`: the same interrupt rule and
    the same cause, build work that continues after a stop signal.
  - `plans/follow-ups/capture-restores-skip-cancel-check.md`: the same cause.
    The reads of `projection_removed::details` in
    `crates/mokly-compare/src/projection_removed.rs` can start capture
    restores after the first interrupt. Option A here waits for that item,
    whose options each add the check.
  - `plans/follow-ups/input-changes-from-view-comparison.md`: its option B
    removes the base usage reads at
    `crates/mokly-compare/src/projection_inputs.rs:47` that option A here
    names, and its option D skips them for removed views. Neither item waits
    for the other.
  - `plans/follow-ups/preparation-passes-skip-cancel-check.md`: the same
    interrupt rule. Two passes of graph preparation run on after the first
    interrupt, although the rule says that it cancels graph preparation. No
    option here changes those words. Neither item waits for the other.
- **Recommendation:** A, after
  `plans/follow-ups/capture-restores-skip-cancel-check.md`. It names the
  restores that the code stops once that fix checks the reads of
  `projection_removed::details`, and B can follow when the schedulers check
  every job.
- **Action:** ask the user, because the change rewords a requirement in a
  protocol doc.
