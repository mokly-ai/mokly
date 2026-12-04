# Views that the head capture drops render twice

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`.
  Its plan, decision 1 of 2026-11-30, left the disk-backed capture for later.
- **Location:** `crates/mokly-compare/src/capture_weight.rs:12`,
  `crates/mokly-compare/src/comparison_capture.rs:44`,
  `crates/mokly-compare/src/capture_collection.rs:78`,
  `crates/mokly-static/src/assembly_views.rs:87`, and
  `docs/protocol/mokly-comparison-capture.md:5-17`, `:19-31`, and `:56-69`.
- **Reason:** Each fix changes requirements of a protocol doc, and on
  2026-11-30 the user chose a parallel second render first and left this fix
  for later.

- **Terms:**
  - **Conductive:** `Firna-AI/conductive`, a large Mokly catalogue in another
    repository, which the team uses to measure build time.
  - **Build check:** the step of `mokly build` and `mokly publish` that
    renders and validates every view before any output write, not the GitHub
    check of Mokly Cloud.
  - **Head capture:** the 256 MiB in-memory store of rendered head views that
    the build check fills once, set by `DEFAULT_HEAD_CAPTURE_BYTES` in
    `crates/mokly-compare/src/capture_weight.rs`.
  - **Render cache:** the separate 256 MiB cache of rendered documents, whose
    two tiers are both in memory, set by `RENDER_CACHE_BYTES` in
    `crates/mokly-cli/src/render_runtime.rs`.
  - **Assembly:** the step after the build check that writes every output
    file to the private stage, in `crates/mokly-static/src/assembly.rs`.
- **Background:**
  - Installation renames the private stage into the output directory, at
    `crates/mokly-static/src/transaction.rs:215`.
    `crates/mokly-static/src/assembly_views.rs` reads the views of assembly.
  - The render store is the disk store of rendered documents that only Serve
    uses, in `docs/protocol/mokly-render-store.md`.
  - The head capture renders every view in a sliding window. The smaller of
    the worker count and the sidecar capacity limits that window, at
    `crates/mokly-cli/src/capture_workers.rs:50-55`. At each view's turn in
    route order, the capture keeps the view while the view fits its bound,
    and skips it when it does not, at
    `crates/mokly-compare/src/capture_collection.rs:77-82`.
  - Assembly then reads each view again. A view that neither the capture nor
    the render cache holds renders a second time, at `assembly_views.rs:87`.
  - The user chose a parallel second render on 2026-11-30, and #639 merged it
    as commit `d2155653a` on 2026-12-01. Since then these second renders run
    in parallel, through a window of twice the worker count, at
    `crates/mokly-graph/src/comparison_stream.rs:48`. The number of sidecars
    that the pool can run limits how many of them render at once, and low
    free memory can lower that number. Assembly writes them in route order.
  - With Changes on, as in the pull request builds of Mokly Cloud with
    `--base`, the comparison also reads dropped head views, at
    `crates/mokly-compare/src/comparison_preparation.rs:128` and `:229-236`. So
    a dropped view can render a third time.
  - On 2026-12-02, #667 made the comparison writer read head views for the
    equal-byte check in `same_document`, in
    `crates/mokly-static/src/comparison_files.rs`. A dropped view could
    render again there. Later that day, #671 made the writer take byte
    equality from the comparison result. The writer now reads only before
    documents.
  - The runs of the **Problem** used release builds of the CLI from before
    and after the change of #639, in turn, on a 4 vCPU, 7.7 GiB computer.
    Before it, with one render at a time, assembly took 193 s and 185 s, of
    349 s and 330 s of build time. After it, 4 views rendered at once, and
    each second render took 43 to 49 ms, because 4 sidecars share 4 cores
    with the native process. All 11,031 output files had equal bytes in the
    four runs.
  - The assembly time also holds the file writes and the restore of the 986
    kept views.
- **Problem:** On a large catalogue most views render twice: for conductive at
  its commit `3371d05f2`, the capture keeps 986 of 6,884 views, so 5,898 views
  render a second time. On the branch of #639, before it merged on
  2026-12-01, two runs of `mokly build --no-changes` with the parallel second
  render measured the cost. Assembly still took 93 s and 110 s, of 255 s and
  272 s of build time.
  A cold `mokly build --base 9d94cdcc` of Conductive pull request #709 on
  2026-12-03 used packed views (`PackedView` in
  `crates/mokly-graph/src/packed_view.rs`). It kept 6,651 of 6,868 head
  views and rendered 152 views a second time during page writes. The
  256 MiB bound can still drop packed views. It fit about 6,650 views of
  this size in that run.
- **Impact if no action:** Large builds and publishes spend most of their
  assembly time on renders that already ran. The cost grows with the number
  of views beyond the capture bound. Pull request builds with Changes can
  render those views again during classification.
- **Root question:** How do `build` and `publish` render each head view only
  once, without memory that grows with the catalogue?
- **Options:**
  - **A.** Keep the parallel second render. No requirement changes. Effort:
    Small.
  - **B.** Let the head capture write each view that does not fit its memory
    bound to a private disk store, and let assembly and the comparison
    restore it from there. Each view renders once. Disk use grows with the
    catalogue. Nobody measured it for conductive. The store must not be
    inside the private stage, because installation renames the stage into
    the output. A store beside the stage needs a change to
    `docs/protocol/mokly-export-recovery.md:74-77`, which lets cleanup remove
    only the stage recursively. This store differs from the render store: it
    holds only the views of one build check and dies with the build, so it
    keeps no result across builds. In
    `docs/protocol/mokly-comparison-capture.md`, the rules for the bound,
    skipped views and reads from source change. A capture keeps every view,
    in memory or on disk. The separate capture protocol page leaves room
    for this rule under its 250-line cap. Effort: Large.
  - **C.** Let assembly write each head view to the private stage during the
    capture, at its turn in route order, so that assembly does not read the
    views again. The stage writer and its checkpoints then run during the
    build check. A build that fails validation, and a strict build that
    counts a preparation warning, then write the private stage before they
    fail. The strict rule allows that. Since commit `b513abd6d`,
    `docs/protocol/mokly-export.md:129` says that a warning fails the build
    before it writes its output directory, and the build already writes the
    private stage before it fails on an assembly warning, at
    `crates/mokly-cli/src/static_build.rs:192-211`. But C is the reordered
    build that the decision at
    `docs/protocol/mokly-comparison-capture.md:12-16` rejected, because a
    reorder changes the stage order of the build. So C changes that decision.
    Effort: Large.
- **Left out:** A larger in-memory capture bound, because memory then grows
  with the catalogue, and the bound that fits conductive does not fit a larger
  catalogue. A disk tier for the render cache, because the cache serves Serve
  too, and its eviction order does not follow the route order of assembly.
  The render store in `build` and `publish`, because
  `docs/protocol/mokly-render-store.md:28-30` rejected it: static output
  would keep stored results of unsupported inputs from earlier builds.
- **Wider fix:** B, because it removes every second render of a dropped head
  view, for every catalogue size, also in the comparison.
- **Previous examples:** Commit `a9dd1e815` (#220, 2026-10-27): a build
  rendered every head document five times. Its fix added the bounded head
  capture, which now drops the views that do not fit.
- **Related:**
  - `plans/follow-ups/conductive-cloud-build-time-check.md`: it measures the
    cloud cost that option A leaves.
  - `plans/follow-ups/sidecar-loaded-state-selection.md`: the same kind of
    cause in Serve's base capture, at the same `capture_weight.rs` file. A
    view outside that capture renders again. A disk store from option B could
    serve that capture too.
  - `plans/follow-ups/removed-detail-usage-restore.md`: it names
    `capture_with_bound` and `CapturedGeneration::render`, which option B
    changes.
  - `plans/follow-ups/asset-copies-retain-payloads.md`: it uses
    `assembly.rs` and the stage writer, which option C moves.
  - [parallel-snapshot-renders.md](./parallel-snapshot-renders.md): its
    option C waits for a store like option B here, applied to the base
    capture too, so that each before render of the comparison writer becomes
    a restore. Its option B does not wait for this item.
  - [capture-restores-skip-cancel-check.md](./capture-restores-skip-cancel-check.md):
    its option B adds a cancellation check at the start of
    `CapturedGeneration::comparison_document`, the read that option B here
    turns into a restore from disk for a dropped view. Neither item waits for
    the other.
  - `plans/follow-ups/equal-key-base-views-render.md`: it removes base renders
    of equal-key views. The head re-renders of this item stay under its options
    B to E. Its option A reads them back from the render store in `build` and
    `publish`, an approach that this item leaves out under
    `docs/protocol/mokly-render-store.md:28-30`. The open branch
    `calummoore/remote-cache-feature-jkjb` replaces that rule under Cal's
    decision of 2026-12-01.
  - [default-sidecar-count.md](./default-sidecar-count.md): a shared cost, the
    second renders of the JavaScript views that neither the head capture nor
    the render cache holds. Since #639, the number of sidecars that the pool
    can run now limits how many of them render at once. That item decides the
    default sidecar limit, which bounds that number.
  - [ordered-results-helper.md](./ordered-results-helper.md): the same code,
    the ordered stream that assembly reads its views through. Its option B
    moves those reads onto a shared helper, and option C here removes them.
    The change that lands second adapts.
  - [input-failures-discard-warnings.md](./input-failures-discard-warnings.md):
    the same code. Its options B and E move the strict decision after
    assembly in `Builder::prepare`, at
    `crates/mokly-cli/src/static_build.rs:161-219`, and option C here changes
    the stage order of the same function. Its option F reads every assembly
    document a second time before the stage opens, so F renders again each
    view that the head capture drops, 5,898 views for conductive. B here
    restores those views from disk, which also removes that cost of F. The
    change that lands second adapts.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    the same cause on the base side. The workspace projection composes a
    base view that the base capture dropped again. A disk store from option B
    here could serve those reads too. Neither item waits for the other.
  - `plans/follow-ups/capture-route-store-order-and-charge.md`: it rewrites the
    collector that this item cites at `capture_collection.rs:78-82`. Option B
    here changes where dropped views live, beside that store. Neither item
    waits for the other.
  - `plans/follow-ups/storybook-merge-small-costs.md`: a weak link, the same
    read path. Its render counts of a #709 build include the renders of the
    views that a capture did not keep, after both captures. Neither item
    waits for the other.
- **Recommendation:** B. It removes the second render for every catalogue
  size and keeps the build check before any output write.
- **Action:** ask the user, because each fix changes requirements in a
  protocol doc and the user chose on 2026-11-30 to leave this fix for later.
