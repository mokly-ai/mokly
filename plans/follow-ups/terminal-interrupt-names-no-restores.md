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
  - View pass: the per-view pass of `mokly build` and `mokly publish` with
    Changes. It reads, compares, and writes each view in turn, and it keeps
    no capture.
- **Background:**
  - `docs/protocol/mokly-terminal-errors.md:68-69` says: "The first interrupt
    cancels source reads, graph preparation, and queued renders, then drains
    the sidecar pool."
  - `CancellableWorkers` (`crates/mokly-cli/src/cancelled_work.rs`) checks
    background, closure, document, stylesheet, and validation jobs.
  - A build without Changes restores views from its head capture in static
    assembly. `Reads::run` checks cancellation before each read, at
    `crates/mokly-static/src/assembly_views.rs:80-90`, since commit
    `d2155653a` (#639, 2026-12-01).
  - Since 2026-12-03, a build with Changes makes no capture restore. Its view
    pass checks cancellation before each read, at
    `crates/mokly-graph/src/view_validation.rs:260-262`, and its writer reads
    no document.
  - The comparison slots check cancellation at
    `crates/mokly-compare/src/comparison_slots.rs:102-103`. Only Serve
    restores views there, from its base capture. In a build, that check
    guards no restore.
  - Collection jobs call `Session::input` at
    `crates/mokly-graph/src/collection_jobs.rs:91`. It checks cancellation at
    line 124.
  - Since 2026-12-03, a build starts no prefetch jobs. In Serve, they check at
    `crates/mokly-graph/src/session_prefetch.rs:26-29`.
  - Render-key jobs have no check (`render_exporters.rs:49-63`). Graph
    preparation stops at its next checkpoint, such as
    `crates/mokly-graph/src/planning.rs:38`, so render-key jobs already in a
    batch still run.
- **Problem:** The rule names queued renders only. A queued restore is not a
  render, so the rule does not say whether it stops.
- **Impact if no action:** A later change can let queued restores run after
  the first interrupt and still meet the words of the rule.
- **Root question:** Which queued work must the first interrupt stop?
- **Options:**
  - **A.** Change "queued renders" to "queued renders and capture restores".
    In a build, the only queued restores are the assembly reads of a build
    without Changes, and they already check cancellation. Since 2026-12-03,
    a build with Changes captures no side. Its removed details and its
    workspace projection read the base usage that the view pass kept, so they
    start no base read after the first interrupt. Before that date, those
    reads could start capture restores with no check. So A needs no other fix
    first. Cost: the rule then names one more kind of queued work, and a new
    kind can still fall outside its words. Effort: Small.
  - **B.** Change it to "every queued job that has not started". Cost: the code
    does not meet it today, because render-key jobs run without a check. It
    needs option C of `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`
    first. That option makes the shared schedulers check the command signal
    before each queued job starts, and lets the ordered stream skip the jobs
    that it admitted once its consumer stops. Effort: Small for the words,
    Medium with the code.
  - **C.** Keep the words. Cost: the gap of the Problem stays. Effort: Small.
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
    the same class, build work that continues after a stop signal. The cause
    of its late exit is not known.
  - `plans/follow-ups/input-changes-from-view-comparison.md`: its option B
    removes the base usage read of Serve's projection, at
    `crates/mokly-compare/src/projection_inputs.rs:52`. A build reads the
    usage that the view pass kept, so that read does not reach the interrupt
    rule here. Neither item waits for the other.
  - `plans/follow-ups/preparation-passes-skip-cancel-check.md`: the same
    interrupt rule. Two passes of graph preparation run on after the first
    interrupt, although the rule says that it cancels graph preparation. No
    option here changes those words. Neither item waits for the other.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same code. Its work deletes the head capture, whose queued restores this item names.
  - [ordered-results-helper.md](./ordered-results-helper.md): a weak link, the
    same code. Its option B moves the `Reads` task of
    `crates/mokly-static/src/assembly_views.rs`, whose cancel check this item
    cites, onto a shared stream helper. Neither item waits for the other.
- **Recommendation:** A. It names the restores that the code already stops,
  and B can follow when the schedulers check every job.
- **Action:** decide after merge, because A rewords a requirement of
  `docs/protocol/mokly-terminal-errors.md:68-69`, and no recorded decision
  covers it.
