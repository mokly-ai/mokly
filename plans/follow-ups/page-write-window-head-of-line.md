# One slow view stops new page-write renders

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, option D of its second
  design call.
- **Location:** `crates/mokly-static/src/assembly_views.rs:45`,
  `crates/mokly-static/src/detail_files.rs:77`,
  `crates/mokly-graph/src/comparison_stream.rs:38-43` and `:54-66`,
  `crates/mokly-graph/src/workers.rs:207-210`,
  `docs/protocol/mokly-export.md:140-141`,
  the status line at `docs/protocol/mokly-build-pass.md:3`, and the section
  "Window" of the same page: lines 113-121 for a view pass with a base side,
  and lines 123-128 for a view pass with no base side.
- **Reason:** C and D add or change window rules of a protocol doc, B fixes
  only a stream that the chosen head-only work deletes, and the measured gain
  is small.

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
    `limit` views started and not consumed, a parameter that its caller
    gives. For the page writes, `ThreadWorkers::comparison_stream` gives
    twice the worker count (`crates/mokly-graph/src/workers.rs:207-210`).
    The worker count is one for each logical CPU
    (`crates/mokly-cli/src/render_runtime.rs:133-135`), so the window is 8 on
    4 CPUs.
  - **Capture window:** `capture_window::parallel` in
    `crates/mokly-graph/src/capture_window.rs`. It starts a new view when any
    render ends, up to the smaller of the worker count and the sidecar
    capacity (`crates/mokly-cli/src/capture_workers.rs:53-58`), and its caller
    decides when a finished view leaves.
- **Background:**
  - Since #746 of 2026-12-07, no protocol page states the window of the
    page-write stream. Only the code holds its bound, at
    `crates/mokly-graph/src/workers.rs:207-210`.
  - The status lines at line 3 of `docs/protocol/mokly-export.md` and
    `docs/protocol/mokly-build-pass.md` say that a head-only build does not
    run the view pass yet and still writes its views after a head capture.
    So a head-only build still writes its pages through the page-write
    stream, with a window of twice the worker count in route order. The work
    of `plans/follow-ups/head-only-builds-view-pass.md` moves such a build
    into the view pass. Cal chose that work on 2026-12-05.
  - The pages state the rules of that view pass now.
    `docs/protocol/mokly-export.md:140-141` says that output assembly holds its
    views in the window of the view pass. The section "Window" of
    `docs/protocol/mokly-build-pass.md`, at lines 123-128, gives a view pass
    with no base side the same bound as the page-write stream: at most twice
    the worker count of views, which enter it in route order. Its decision,
    at `:126-128`, keeps such a pass in a window and rejects one view at a
    time.
  - No page now requires that the output writes its views in route order, or
    names the first error of those writes. The section "Writes" of
    `docs/protocol/mokly-build-pass.md` says, at lines 239-240, that the bytes
    of the output do not depend on the order of the writes.
  - The view pass of a build with Changes reads, compares, and writes each
    view through `comparison_stream::parallel` too, but on its own pass
    threads, twice the worker count, and with a window of four views for each
    pass thread: 32 views on 4 CPUs, under
    `docs/protocol/mokly-build-pass.md#window`
    (`crates/mokly-graph/src/view_pass.rs:27-31` and `:39-45`).
  - A base failure during the view pass keeps the head pages that the view
    pass wrote, so that build runs no page-write stream
    (`crates/mokly-cli/src/static_build.rs:226-228`).
  - In the view pass, each read holds a permit of its side, under the slot
    read limits of `docs/protocol/mokly-build-pass.md#slot-read-limits`
    (`crates/mokly-compare/src/pass_read_state.rs`). With four sidecars on 4
    CPUs, at most two base reads and two head reads run at once, until one
    side has no reads left to start. Then the other side gets one more read
    for each whole 220 reads that it still has to start, up to four. With one
    sidecar, the sides take turns. The side read limit of the comparison
    (`crates/mokly-compare/src/comparison_read_limit.rs:23-29`) no longer
    applies inside the view pass since 2026-12-04.
  - The open branch `calummoore/conductive-serial-work-in-base-prepare-m8mn`
    deletes the side read limit. `main` still has it.
  - E2B is the cloud sandbox of Mokly Cloud builds. On E2B, the first view
    pass measurement of Conductive pull request #709 found about 1.75 of 4
    sidecars busy on average. It measured commit `3dea0cd2c` on 2026-12-03.
  - That build still walked the resource graph of each view twice. Commit
    `b37b5e2b0` removed the second walk. No record splits the idle time by
    cause.
  - Since 2026-12-06, the last output step of every `mokly build` and
    `mokly publish` also streams the entry detail files, one JSON file for
    each family of a parent entry and its variants, through
    `comparison_stream::parallel` with the window of twice the worker count
    (`crates/mokly-static/src/detail_files.rs:77`), and writes them in path
    order. For Conductive pull request #709 at `fa86dd8b1`, a commit of
    Conductive, with one detail file for each entry (1,746 detail files,
    415 MB, the largest 12.2 MB), that stream took 2.53 s on a 4 vCPU
    machine. A replay of the detail sizes in path order spreads an estimated
    6.3 s of worker time over the details by size: the 2.99 s that the byte
    encoding took on the workers, and the 2.73 s that the ids took on one
    thread, raised by the same 23% that the byte encoding slowed on the
    workers. It gives 2.23 s with the window of 8 and 1.59 s with no window
    limit. The largest detail blocks the window at its turn.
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
  so the write itself is not a limit. Since commit `406de1f5f` (#681), a
  #709 head capture keeps about 6,650 of its 6,868 views, so the page writes
  of one such build rendered only 152 views again. Nobody measured the
  page-write render time since then.
- **Impact if no action:** A head-only build keeps a loss of about 15% of its
  page-write render time, and more on catalogues with slower outlier views.
  Since #681 that render time is much smaller on #709, so the loss there is
  small too.
  One slow view can stop the view pass of a build with Changes in the same
  way, and nobody measured that loss. The entry detail stream of every build
  loses about 0.6 s of its 2.5 s on #709 in the same way, by the replay.
- **Root question:** How does the output keep every sidecar and worker busy
  while one view renders slowly or one entry detail encodes slowly, within
  the memory bound of assembly?
- **Options:**
  - **A.** Keep the ordered window. It keeps the loss above. Effort: Small.
  - **B.** Schedule the page writes of a head-only build through the
    capture window, and write each view as soon as its render ends. The
    ownership marker and the deployment identity sort the files
    (`crates/mokly-static/src/stage_writer.rs:127-128`,
    `crates/mokly-static/src/identity.rs:46`), so the bytes do not change. On
    a failure, admission stops and the lowest failed index returns. No
    finished view waits, so assembly holds fewer views than today. Its window
    is the smaller of the worker count and the sidecar capacity, which the
    replay with no window limit does not model. No page states the window or
    the write order of the page-write stream of today, so B changes no rule
    of a protocol page while head-only builds keep that stream. If its window
    carries over to the view pass that head-only builds move into, B changes
    the window rule of a view pass with no base side, at
    `docs/protocol/mokly-build-pass.md:123-128`, and the window decision at
    `:126-128`. B leaves the view pass of a build with Changes as it is.
    Effort: Medium.
  - **C.** Keep route order in assembly, and let finished views wait for their
    turn within a fixed byte bound on waiting documents, as the head capture
    does. The option chooses the bound, and the protocol states it as a new
    window rule. Effort: Medium.
  - **D.** Do C inside the shared `comparison_stream::parallel`, so that the
    view comparison and the entry detail stream gain too. In a build with
    Changes, the view comparison is the view pass.
    D adds the window rule of C. It changes the window rules of the view pass
    at `docs/protocol/mokly-build-pass.md:113-128`, under which only the view
    count bounds the window. It also changes the view
    comparison and its memory, which nobody measured. The slot read limits
    still cap the reads of each side in the view pass. Effort: Large.
- **Left out:** A larger count window, because its memory grows with document
  size. A window counted in sidecars, because it keeps the head-of-line block.
  Moving the frame probe and the digest to the workers, because the writer
  thread is idle. A removal of the side read limit, because the view pass no
  longer applies it, an open branch deletes it, and the head-of-line block
  stays without it.
- **Wider fix:** D, because it removes the block for every ordered stream.
- **Previous examples:** `docs/protocol/mokly-comparison-capture.md:40-45`
  rejected a bound of twice the window on started views for the capture,
  "because one slow view then stops new starts". Commit `77021d88c` (#452)
  added the sliding capture window for that reason.
- **Related:**
  - `plans/follow-ups/consumer-thread-css-analysis.md`: the same ordered stream. That item moves the CSS analysis off the consumer, so a slow consumer holds the window less.
  - `plans/follow-ups/ordered-results-helper.md`: it keeps index order in a
    shared stream helper, which conflicts with B's completion-order writes.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: it changes
    `comparison_stream::parallel` and `Reads::run`, the same code.
  - `plans/follow-ups/default-sidecar-count.md`: it sets the sidecar capacity
    that bounds these renders.
  - `plans/follow-ups/asset-copies-retain-payloads.md`: the same memory bound.
    It copies the memory rule of `docs/protocol/mokly-export.md`, whose lines
    140-141 hold the views of assembly in the window of the view pass, which
    every build gets. C and D add or change the window rules that bound those
    views. Neither item waits for the other.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: B leaves
    the ordered stream chain whose forwards option A of that item tests.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same code. It moves
    head-only builds into the view pass, which replaces the page-write window
    at `assembly_views.rs:45` for those builds. It describes the same second
    renders at `assembly_views.rs:88`, and its work removes them. Only the two
    `assemble` calls at `crates/mokly-cli/src/static_build.rs:231` and `:235`
    reach that window, through `crates/mokly-static/src/assembly.rs:175`, and
    a build with Changes already skips it. So after that work no `build` or
    `publish` reaches the page-write window, and the page-write loss ends.
    The entry detail stream keeps its own loss. Cal, the maintainer of Mokly,
    chose that work on 2026-12-05.
  - `plans/follow-ups/failed-read-serializes-recovery-reads.md`: the same
    question of write order. Its option D writes each recovered head page of
    the view pass when its read ends, so it decides this question for those
    pages before the user answers here. Its option B keeps route order.
  - `plans/follow-ups/view-pass-progress-and-timings.md`: the same measure.
    Its work emits the timing records that Cal chose for the view pass on
    2026-12-04, with the time that the window stayed full on the new
    `output.views` span. That time shows the loss of the view pass that the
    Impact here says nobody measured. Neither item waits for the other.
  - `plans/follow-ups/comparison-reads-bypass-side-permits.md`: a weak link.
    Its option D keeps embed bytes with each view in the window of the view
    pass, and option D here puts a byte bound on the views that wait in that
    window.
  - [oversized-family-loses-size-warning.md](./oversized-family-loses-size-warning.md): a weak link, the same file. This item names the window of the detail file stream in `crates/mokly-static/src/detail_files.rs`, and option A of that item keeps the stored size warning with each encode result that the stream hands to `Writes::file`. Neither item waits for the other.
  - [build-error-static-converted-by-hand.md](./build-error-static-converted-by-hand.md):
    a weak link, the same file. Its option D changes the calls at
    `crates/mokly-cli/src/build_changes.rs:63` and `:128`, near the lines that
    this item cites. The change that lands second re-anchors the other's
    lines. Neither item waits for the other.
- **Recommendation:** B. It removes the block for the output of a head-only
  build, with fewer held views and no byte budget. D also needs a view
  comparison measurement first, and only D reaches the view pass of a build
  with Changes. B leaves the entry detail stream as it is, and only D removes
  its loss. After the head-only work that Cal chose on 2026-12-05, B has
  nothing left to fix, so weigh D again when that work lands.
- **Action:** decide after merge, because no option is clearly best: B fixes
  only a stream that the chosen head-only work deletes, and its
  completion-order writes conflict with option B of
  `plans/follow-ups/ordered-results-helper.md`.
