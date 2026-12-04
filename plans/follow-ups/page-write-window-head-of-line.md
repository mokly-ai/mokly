# One slow view stops new page-write renders

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, option D of its second
  design call.
- **Location:** `crates/mokly-static/src/assembly_views.rs:45`,
  `crates/mokly-graph/src/comparison_stream.rs:48`,
  `docs/protocol/mokly-export.md:139-140`,
  `docs/protocol/mokly-comparison-capture.md:70-78`, and
  `docs/protocol/mokly-build-pass.md:71-75`.
- **Reason:** Every option that removes the block changes a window rule of a
  protocol doc, and the measured gain is small.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Conductive:** the repository `Firna-AI/conductive`, a large Mokly
    catalogue that the team uses to measure build time.
  - **Head-only build:** a build with `--no-changes`, a build without a base,
    or a build whose Changes became unavailable before the view pass
    (`crates/mokly-cli/src/build_prepare.rs:132-133`,
    `crates/mokly-cli/src/build_changes.rs:76-89`).
  - **Page-write stream:** `assembly_views::write` in
    `crates/mokly-static/src/assembly_views.rs`, which a head-only build
    runs. It reads every planned head view on the render workers and
    writes the views in route order. A view that the head capture keeps
    restores without a render. Each other view renders again unless the
    render cache holds it. Since 2026-12-03, a build with Changes writes each
    view in the view pass of `docs/protocol/mokly-build-pass.md` instead.
  - **Ordered window:** `comparison_stream::parallel` in
    `crates/mokly-graph/src/comparison_stream.rs`. It starts a new view only
    after the calling thread consumed the oldest one, and it keeps at most
    twice the worker count of views started and not consumed. The worker
    count is one for each logical CPU
    (`crates/mokly-cli/src/render_runtime.rs:136-137`), so the window is 8 on
    4 CPUs.
  - **Capture window:** `capture_window::parallel` in
    `crates/mokly-graph/src/capture_window.rs`. It starts a new view when any
    render ends, up to the smaller of the worker count and the sidecar
    capacity (`crates/mokly-cli/src/capture_workers.rs:53-58`), and its caller
    decides when a finished view leaves.
- **Background:**
  - `docs/protocol/mokly-export.md:139-140` holds at most twice the worker
    count of rendered views in the assembly of a head-only build.
  - `docs/protocol/mokly-comparison-capture.md:70-76` makes that output read
    the head views through a window of twice the worker count and write them
    in route order, "so its bytes and its first error do not depend on the
    window".
  - The view pass of a build with Changes reads, compares, and writes each
    view through the same ordered window, under
    `docs/protocol/mokly-build-pass.md:71-75`.
  - A base failure during the view pass keeps the head pages that the view
    pass wrote, so that build runs no page-write stream
    (`crates/mokly-cli/src/static_build.rs:217-219`).
  - In the view pass, the slot read permits give the base half the sidecar
    capacity, rounded down, and the head the rest, each at least one
    (`crates/mokly-compare/src/pass_read_limit.rs:20-30`,
    `crates/mokly-compare/src/build_comparison.rs:90-105`). The side read
    limit of the comparison also lets each side run at most half as many reads
    as the capture window, and at least one
    (`crates/mokly-compare/src/comparison_read_limit.rs:23-29`). So with four
    sidecars on 4 CPUs, at most two base reads and two head reads run at once.
  - The open branch `calummoore/conductive-serial-work-in-base-prepare-m8mn`
    deletes the side read limit, and options B and C of
    `plans/follow-ups/view-pass-root-limits.md` drop the slot read permits.
    `main` still has the side read limit.
  - E2B is the cloud sandbox of Mokly Cloud builds. On E2B, the first view
    pass measurement of Conductive pull request #709 found about 1.75 of 4
    sidecars busy on average. It measured commit `3dea0cd2c` on 2026-12-03.
  - That build still walked the resource graph of each view twice. Commit
    `b37b5e2b0` removed the second walk. No record splits the idle time by
    cause.
- **Problem:** One slow view stops new starts until it finishes. Before the
  view pass, a timed `mokly build --base 9d94cdcc --debug-timings` of
  Conductive pull request #709 at `fa86dd8b1` measured the page-write stream
  on a 4 vCPU machine with 3 sidecars. Its head capture kept 986 of 6,868
  head views, and the stream rendered the other 5,882 in 99.9 s. A
  replay of the measured `render.document` durations, in start order, gives
  96 s with the window of 8 and 82 s with no window limit. The replay model:
  4 workers take views in route order from the window, and the calling thread
  writes view `i` after it finishes, then admits one more. It ignores sidecar
  contention, so the real gain is smaller. The calling thread used 0.04 CPU,
  so the write itself is not a limit.
- **Impact if no action:** A head-only build keeps a loss of about 15% of its
  page-write render time, and more on catalogues with slower outlier views.
  One slow view can stop the view pass of a build with Changes in the same
  way, and nobody measured that loss.
- **Root question:** How does the output keep every sidecar busy while one
  view renders slowly, within the memory bound of assembly?
- **Options:**
  - **A.** Keep the ordered window. It keeps the loss above. Effort: Small.
  - **B.** Schedule the page writes of a head-only build through the
    capture window, and write each view as soon as its render ends. The
    ownership marker and the deployment identity sort the files
    (`crates/mokly-static/src/stage_writer.rs:127-128`,
    `crates/mokly-static/src/identity.rs:49`), so the bytes do not change. On
    a failure, admission stops and the lowest failed index returns. No
    finished view waits, so assembly holds fewer views than today. Its window
    is the smaller of the worker count and the sidecar capacity, which the
    replay with no window limit does not model. B changes the window rules of
    `docs/protocol/mokly-export.md:139-140` and
    `docs/protocol/mokly-comparison-capture.md:70-76`. It also changes the
    decision at lines 76-78 of the capture page. B leaves the view pass of a
    build with Changes as it is. Effort: Medium.
  - **C.** Keep route order in assembly, and let finished views wait for their
    turn within a fixed byte bound on waiting documents, as the head capture
    does. The option chooses the bound, and the protocol states it. It changes
    the same window rules as B. Effort: Medium.
  - **D.** Do C inside the shared `comparison_stream::parallel`, so that the
    view comparison gains too. In a build with Changes, that is the view pass.
    D changes the window rules of C and the window rule of
    `docs/protocol/mokly-build-pass.md:71-75`. It also changes the view
    comparison and its memory, which nobody measured. While the side read
    limit holds, it still caps the reads of each side in the view pass.
    Effort: Large.
- **Left out:** A larger count window, because its memory grows with document
  size. A window counted in sidecars, because it keeps the head-of-line block.
  Moving the frame probe and the digest to the workers, because the writer
  thread is idle. A removal of the side read limit, because an open branch
  already deletes it, and the head-of-line block stays without it.
- **Wider fix:** D, because it removes the block for every ordered stream.
- **Previous examples:** `docs/protocol/mokly-comparison-capture.md:42-47`
  rejected a bound of twice the window on started views for the capture,
  "because one slow view then stops new starts". Commit `77021d88c` (#452)
  added the sliding capture window for that reason.
- **Related:**
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: it describes
    the same second renders at `assembly_views.rs:88`, and its fixes remove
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
    stream chain that it tests.
  - `plans/follow-ups/view-pass-root-limits.md`: the same limits. Its options
    B and C drop the slot read permits of the view pass, and give each side its
    own render workers.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same code. It moves
    head-only builds into the view pass, which replaces the page-write window
    at `assembly_views.rs:45` for those builds.
- **Recommendation:** B. It removes the block for the output of a head-only
  build, with fewer held views and no byte budget. D also needs a view
  comparison measurement first, and only D reaches the view pass of a build
  with Changes.
- **Action:** ask the user, because B changes the window rules of
  `docs/protocol/mokly-export.md` and `docs/protocol/mokly-comparison-capture.md`,
  and no recorded user decision covers that change.
