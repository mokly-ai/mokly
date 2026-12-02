# One slow view stops new page-write renders

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, option D of its second
  design call.
- **Location:** `crates/mokly-static/src/assembly_views.rs:44`,
  `crates/mokly-graph/src/comparison_stream.rs:48`,
  `docs/protocol/mokly-export.md:131`, and
  `docs/protocol/mokly-comparison-capture.md:73`.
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
    comes from the render cache, then from the render store, the on-disk store
    of rendered documents. It renders again only when neither holds it.
  - **Ordered window:** `comparison_stream::parallel` in
    `crates/mokly-graph/src/comparison_stream.rs`. It starts a new view only
    after the calling thread consumed the oldest one, and it keeps at most
    twice the worker count of views started and not consumed. The worker
    count is one for each logical CPU
    (`crates/mokly-cli/src/render_runtime.rs:138-140`), so the window is 8 on
    4 CPUs.
  - **Capture window:** `capture_window::parallel` in
    `crates/mokly-graph/src/capture_window.rs`. It starts a new view when a
    slot frees. The limit is the smaller of the worker count and the sidecar
    capacity (`crates/mokly-cli/src/capture_workers.rs:64-69`). After a view
    completes, the capture frees its slot when it drops the encoded input of
    the view, or when the encoded inputs that wait for their turn fit in the
    bytes left in the capture bound (`Jobs::release` in
    `crates/mokly-graph/src/collection_jobs.rs:185`).
- **Background:** `docs/protocol/mokly-export.md:131` holds at most twice the
  worker count of rendered views in assembly.
  `docs/protocol/mokly-comparison-capture.md:73-79` makes the output read
  the head views through a window of twice the worker count and write them in
  route order, "so its bytes and its first error do not depend on the
  window". The view comparison uses the same ordered window. Stage 1 of
  `plans/remote-render-cache.md` made the page-write stream read a view that
  the head capture drops from the render store when the store holds it, so
  fewer of its views render. The measurements below were taken before
  stage 1. In another build of 2026-12-02, a cold
  `mokly build --no-changes` of conductive at `9c2f1198a` on a 4 vCPU
  development computer spent 30.9 s in `output.stage` with the stage 1 branch
  before its last fixes, against 98.9 s with mokly `main` at `0af02ed9a`.
- **Problem:** One slow view stops new starts until it finishes. Conductive
  pull request #709 at `fa86dd8b1` has 6,868 head views, of which the head
  capture keeps 986. Before stage 1, a timed
  `mokly build --base 9d94cdcc --debug-timings` on a 4 vCPU machine with 3
  sidecars rendered the other 5,882 in 99.9 s. No measurement of this build
  with stage 1 exists. A
  replay of the measured `render.document` durations, in start order, gives
  96 s with the window of 8 and 82 s with no window limit. The replay model:
  4 workers take views in route order from the window, and the calling thread
  writes view `i` after it finishes, then admits one more. It ignores sidecar
  contention, so the real gain is smaller. The calling thread used 0.04 CPU,
  so the write itself is not a limit.
- **Impact if no action:** The stream keeps the loss of each view that renders
  in it. Before stage 1, the replay put that loss at about 15% on Conductive.
  With the render store, fewer views render in the stream, so the loss can be
  smaller. Catalogues with slower outlier views lose more.
- **Root question:** How does the output keep every sidecar busy while one
  view renders slowly, within the memory bound of assembly?
- **Options:**
  - **A.** Keep the ordered window. It keeps the loss above. Effort: Small.
  - **B.** Schedule the page writes through the capture window, and write
    each view as soon as its render ends. The ownership marker and the
    deployment identity sort the files (`crates/mokly-static/src/stage_writer.rs:109`,
    `crates/mokly-static/src/identity.rs:55`), so the bytes do not change. On
    a failure, admission stops and the lowest failed index returns. No
    finished view waits, so assembly holds fewer views than today. Its window
    is the smaller of the worker count and the sidecar capacity, which the
    replay with no window limit does not model. It changes the two protocol
    sentences, and the route-order rule and its decision at
    `docs/protocol/mokly-comparison-capture.md:76-79`. Effort: Medium.
  - **C.** Keep route order in assembly, and let finished views wait for their
    turn within a fixed byte bound on waiting documents, as the head capture
    does. The option chooses the bound, and the protocol states it. It changes
    the same two sentences. Effort: Medium.
  - **D.** Do C inside the shared `comparison_stream::parallel`, so that the
    view comparison gains too. It changes the view comparison and its memory,
    which nobody measured. Effort: Large.
- **Left out:** A larger count window, because its memory grows with document
  size. A window counted in sidecars, because it keeps the head-of-line block.
  Moving the frame probe and the digest to the workers, because the writer
  thread is idle.
- **Wider fix:** D, because it removes the block for every ordered stream.
- **Previous examples:** `docs/protocol/mokly-comparison-capture.md:44-47`
  rejected a bound of twice the window on started views for the capture,
  "because one slow view then stops new starts". Commit `77021d88c` (#452)
  added the sliding capture window for that reason.
- **Related:**
  - `plans/follow-ups/ordered-results-helper.md`: it keeps index order in a
    shared stream helper, which conflicts with B's completion-order writes.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: it changes
    `comparison_stream::parallel` and `Reads::run`, the same code.
  - `plans/follow-ups/default-sidecar-count.md`: it sets the sidecar capacity
    that bounds these renders.
  - `plans/follow-ups/asset-copies-retain-payloads.md`: it copies the
    `mokly-export.md` bound that B and C change.
  - `plans/follow-ups/stream-forwarders-untested.md`: B leaves the ordered
    stream chain that it tests.
  - `plans/follow-ups/input-changes-from-view-comparison.md`: the same
    Conductive #709 build and the same kind of second read. After the page
    writes, the projection of `output.stage` reads again, for its usage, each
    base view that the base capture drops.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md`: the same
    kind of second read, in the view comparison of the same Conductive #709
    catalogue, for the views that neither capture keeps.
  - `plans/follow-ups/conductive-cloud-build-time-check.md`: a shared cost.
    Its step 2 records the `output.stage` span, which holds the page-write
    stream.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: it owns the
    second renders of this stream at `assembly_views.rs:87`, of the views that
    the render store does not hold. Its fixes remove some or all of them, so
    the loss here would shrink.
  - `plans/follow-ups/assembly-fallback-skips-closure-walk.md`: the same
    stream. `crates/mokly-static/src/assembly.rs:91` calls
    `assembly_views::write`, which reads each view through
    `CapturedGeneration::render` at `assembly_views.rs:87`. Option A of that
    item fails the build inside this stream when a view that renders again
    fails its closure walk. Option B here changes how the stream returns a
    failure, so the two changes must agree.
- **Recommendation:** B. It removes the block for the output with fewer held
  views and no byte budget. D also needs a view comparison measurement first.
- **Action:** ask the user, because each option that removes the block
  changes a requirement in two protocol docs.
