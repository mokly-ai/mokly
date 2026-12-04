# One slow view stops new page-write renders

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, option D of its second
  design call.
- **Location:** `crates/mokly-static/src/assembly_views.rs:44`,
  `crates/mokly-graph/src/comparison_stream.rs:48`,
  `docs/protocol/mokly-export.md:135-136`, and
  `docs/protocol/mokly-comparison-capture.md:71-77`.
- **Reason:** Every option that removes the block changes the window rule of
  two protocol docs, and the measured gain is small.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Conductive:** the repository `Firna-AI/conductive`, a large Mokly
    catalogue that the team uses to measure build time.
  - **Page-write stream:** `assembly_views::write` in
    `crates/mokly-static/src/assembly_views.rs`. It reads every planned head
    view on the render workers and writes the views in route order. A view
    that the head capture keeps restores without a render. Each other view
    renders again unless the render cache holds it.
  - **Ordered window:** `comparison_stream::parallel` in
    `crates/mokly-graph/src/comparison_stream.rs`. It starts a new view only
    after the calling thread consumed the oldest one, and it keeps at most
    twice the worker count of views started and not consumed. The worker
    count is one for each logical CPU
    (`crates/mokly-cli/src/render_runtime.rs:138-139`), so the window is 8 on
    4 CPUs.
  - **Capture window:** `capture_window::parallel` in
    `crates/mokly-graph/src/capture_window.rs`. It starts a new view when any
    render ends, up to the smaller of the worker count and the sidecar
    capacity (`crates/mokly-cli/src/capture_workers.rs:64-69`), and its caller
    decides when a finished view leaves.
- **Background:** `docs/protocol/mokly-export.md:135-136` holds at most twice the
  worker count of rendered views in assembly.
  `docs/protocol/mokly-comparison-capture.md:71-77` makes the output read
  the head views through a window of twice the worker count and write them in
  route order, "so its bytes and its first error do not depend on the
  window". The view comparison uses the same ordered window.
- **Problem:** One slow view stops new starts until it finishes. Conductive
  pull request #709 at `fa86dd8b1` has 6,868 head views, of which the head
  capture keeps 986. A timed `mokly build --base 9d94cdcc --debug-timings` on
  a 4 vCPU machine with 3 sidecars rendered the other 5,882 in 99.9 s. A
  replay of the measured `render.document` durations, in start order, gives
  96 s with the window of 8 and 82 s with no window limit. The replay model:
  4 workers take views in route order from the window, and the calling thread
  writes view `i` after it finishes, then admits one more. It ignores sidecar
  contention, so the real gain is smaller. The calling thread used 0.04 CPU,
  so the write itself is not a limit.
- **Impact if no action:** The stream keeps a loss of about 15% on Conductive,
  and more on catalogues with slower outlier views.
- **Root question:** How does the output keep every sidecar busy while one
  view renders slowly, within the memory bound of assembly?
- **Options:**
  - **A.** Keep the ordered window. It keeps the loss above. Effort: Small.
  - **B.** Schedule the page writes through the capture window, and write
    each view as soon as its render ends. The ownership marker and the
    deployment identity sort the files (`crates/mokly-static/src/stage_writer.rs:112-113`,
    `crates/mokly-static/src/identity.rs:55`), so the bytes do not change. On
    a failure, admission stops and the lowest failed index returns. No
    finished view waits, so assembly holds fewer views than today. Its window
    is the smaller of the worker count and the sidecar capacity, which the
    replay with no window limit does not model. B changes the window rules of
    `docs/protocol/mokly-export.md:135-136` and
    `docs/protocol/mokly-comparison-capture.md:71-75`. It also changes the
    decision at lines 75-77 of the capture page. Effort: Medium.
  - **C.** Keep route order in assembly, and let finished views wait for their
    turn within a fixed byte bound on waiting documents, as the head capture
    does. The option chooses the bound, and the protocol states it. It changes
    the same window rules as B. Effort: Medium.
  - **D.** Do C inside the shared `comparison_stream::parallel`, so that the
    view comparison gains too. It changes the view comparison and its memory,
    which nobody measured. Effort: Large.
- **Left out:** A larger count window, because its memory grows with document
  size. A window counted in sidecars, because it keeps the head-of-line block.
  Moving the frame probe and the digest to the workers, because the writer
  thread is idle.
- **Wider fix:** D, because it removes the block for every ordered stream.
- **Previous examples:** `docs/protocol/mokly-comparison-capture.md:43-48`
  rejected a bound of twice the window on started views for the capture,
  "because one slow view then stops new starts". Commit `77021d88c` (#452)
  added the sliding capture window for that reason.
- **Related:**
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: it describes
    the same second renders at `assembly_views.rs:87`, and its fixes remove
    most of them, so this loss would shrink.
  - `plans/follow-ups/ordered-results-helper.md`: it keeps index order in a
    shared stream helper, which conflicts with B's completion-order writes.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: it changes
    `comparison_stream::parallel` and `Reads::run`, the same code.
  - `plans/follow-ups/default-sidecar-count.md`: it sets the sidecar capacity
    that bounds these renders.
  - `plans/follow-ups/asset-copies-retain-payloads.md`: it copies the
    `mokly-export.md` bound that B and C change.
  - `plans/follow-ups/stream-forwarders-untested.md`: B leaves the ordered
    stream chain whose forwards that item covers.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: a weak
    link. B here leaves the ordered stream chain, whose forwards option B
    there makes required. Neither item waits for the other.
  - `plans/follow-ups/parallel-snapshot-renders.md`: its option B reads the
    before documents of the comparison writer through the same ordered
    window, so one slow document stops new reads there too. It consumes in
    route order, for the first error and the deferral of the writer. Neither
    item waits for the other.
- **Recommendation:** B. It removes the block for the output with fewer held
  views and no byte budget. D also needs a view comparison measurement first.
- **Action:** ask the user, because each option that removes the block
  changes a requirement in two protocol docs.
