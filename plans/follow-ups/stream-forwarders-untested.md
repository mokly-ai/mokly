# No test catches a dropped ordered-stream forwarder

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  outside the scope of its review, from the check of finding 6.
- **Location:** `crates/mokly-graph/src/session.rs:181`,
  `crates/mokly-cli/src/capture_workers.rs:68`.
- **Reason:** Both forwarders existed before the branch that found them, and
  the comparison uses them too.

- **Terms:**
  - Ordered stream: `RenderGeneration::schedule_comparison_stream`. Its trait
    default runs every index on the calling thread
    (`crates/mokly-graph/src/types.rs:215`), and so does the default of
    `RenderWorkers::comparison_stream`
    (`crates/mokly-graph/src/workers.rs:141`). `ThreadWorkers` overrides it
    to run a window on the worker pool.
- **Background:** A build reaches the worker pool through a chain of
  forwarders: `Session::schedule_comparison_stream` (`session.rs:181`) calls
  its workers' `comparison_stream`, and the capture workers wrapper
  (`capture_workers.rs:68`) forwards to its inner workers. The comparison and,
  since 2026-11-30, the static output read all their views through this
  chain.
- **Problem:** No test checks that these two links forward. If a change removes
  either one, the sequential default runs every comparison and output read of
  a build on the calling thread, and no test fails.
- **Impact if no action:** Large builds can silently lose their parallel reads:
  on conductive, assembly took 93 to 110 s with parallel reads and 185 to
  193 s with serial reads on 4 vCPU.
- **Root question:** How do we make sure that a build's ordered stream reaches
  the worker pool?
- **Options:**
  - **A.** Add one test for each forwarder that passes a mock inner workers or
    generation and asserts that its `comparison_stream` receives the call.
    Effort: Small.
  - **B.** Remove the sequential defaults, so that each implementer must write
    the method and the compiler catches a missing forwarder. Cost: every test
    double must implement it, and it adds a build error, which the outcome
    rules block until the user approves it. Effort: Medium.
- **Left out:** An end-to-end overlap test through the CLI, because real
  sidecars do not overlap on every run.
- **Wider fix:** B, because a missing forwarder then fails to compile. It is
  blocked, because it adds a build error.
- **Previous examples:**
  `plans/follow-ups/projection-hint-forwarding-untested.md`, the same class of
  untested forwarder.
- **Related:**
  - `plans/follow-ups/projection-hint-forwarding-untested.md`: the
    same class, a wrapper duty that fails with no sign.
  - `plans/follow-ups/schedule-comparison-tasks-unused.md`: the same wrapper implementations and neighbouring trait defaults.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: both change `RenderWorkers::comparison_stream` and its wrapper forwards.
  - `plans/follow-ups/conductive-cloud-build-time-check.md`: a weaker link, the same measurement. Its step 2 records the `output.stage` span of conductive builds, which a dropped forwarder makes slower, so a slow span there can come from this defect.
- **Recommendation:** A. It is the best option that is not blocked. B removes
  the silent fallback, but it needs the user's approval first.
- **Action:** fix after merge, apply A, because the forwarders are outside the
  branch that found them.
