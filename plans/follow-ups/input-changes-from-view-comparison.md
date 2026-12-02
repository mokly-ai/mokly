# Input changes read each dropped base view again

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, option E of its first
  design call.
- **Location:** `crates/mokly-compare/src/projection_inputs.rs:39`,
  `crates/mokly-compare/src/comparison_consumer.rs:213`,
  `crates/mokly-compare/src/comparison_types.rs:77`, and
  `crates/mokly-static/src/comparison_details.rs:25`.
- **Reason:** The fix keeps derived props in the comparison result, which a
  recorded call of 2026-11-16 rejected for a usage copy because of memory, so
  its memory cost, and the time of the reads that the render store changed,
  need a measurement and a decision first.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Conductive:** the repository `Firna-AI/conductive`, a large Mokly
    catalogue that the team uses to measure build time.
  - **Base usage read:** `result.before.comparison_usage(route)` in
    `crates/mokly-compare/src/projection_inputs.rs:39`. It returns the
    component instances and props of one base view.
  - **Counterpart component:** a current component entry that the comparison
    paired with a base component entry
    (`crates/mokly-compare/src/projection_context.rs:34-38`).
  - **Entry-owned instance:** a component instance whose props the entry
    itself supplies (`ComponentInputOwner::Entry`), not an enclosing
    component.
  - **View comparison:** the `review.compare-views` step, declared at
    `crates/mokly-compare/src/comparison.rs:39` and
    `crates/mokly-compare/src/comparison_reuse.rs:120`. It reads both sides of
    every paired view.
- **Background:**
  - With Changes, `mokly build` and `mokly publish` project the workspace of
    every entry detail after the page writes, in
    `crates/mokly-static/src/comparison_details.rs`. The projection runs one
    task for each detail on the render workers. For each paired view whose
    head usage is ready, it reads the base usage to list the caller props
    that changed, the `inputChanges` of the detail.
  - This read gets a base view that the 256 MiB base capture does not keep
    from the render cache, then from the render store, the on-disk store of
    rendered documents. It renders the view again only when neither holds it.
    Stage 1 of `plans/remote-render-cache.md` added the render store read to
    `build` and `publish`. Before stage 1, such a view rendered again unless
    the render cache held it.
  - Serve projects its details through the same code, at
    `crates/mokly-server/src/changes_detail.rs:82` and
    `crates/mokly-server/src/comparison_metadata.rs:55`. The view comparison
    already holds every usage of both sides, from
    `crates/mokly-compare/src/comparison_consumer.rs:213-228` to
    `affected::collect` at `crates/mokly-compare/src/comparison.rs:219`.
  - Another build measured the stage 1 branch before its last fixes, on
    2026-12-02: conductive at `9c2f1198a` with Changes against `3371d05f2`,
    with an empty render store, on a development computer with 4 vCPU and
    7.76 GiB. It made 15,114 sidecar renders, against 47,158 with mokly
    `main` at `0af02ed9a`. That record gives no count for the base usage
    reads alone.
  - A CLI contains stage 1 when its `mokly build --debug-timings` writes
    `render.store` records.
  - No span of `docs/protocol/mokly-timings.md` times these reads alone.
    `comparison_details::current` runs them inside the `output.stage` span,
    after the page writes (`crates/mokly-static/src/assembly.rs:151`). #652,
    which recorded the 96.2 s below, does not name the span that timed them.
    So a new time measurement needs its own timer around
    `comparison_details::current`.
- **Problem:** The projection reads again each base view that the base capture
  dropped, although the view comparison already read its usage.
  Conductive pull request #709 at `fa86dd8b1` with the base `9d94cdcc` has
  6,868 views on each side, and each capture keeps 986. Before stage 1, a
  timed `mokly build --base 9d94cdcc --debug-timings` on a 4 vCPU, 7.9 GB
  machine with 4 sidecars spent 96.2 s on these reads, with 5,882 base
  documents and 4,687 sidecar calls. With stage 1, a store hit replaces such a
  render with a disk read. No measurement of this build with stage 1 exists.
- **Impact if no action:** Every large pull-request build and publish reads
  thousands of base views a second time, from the render store or with a
  render when the store does not hold them, and Serve's Changes publications
  read them too.
- **Root question:** How does the output get the base props that
  `inputChanges` compares, without a second read of the base views?
- **Options:**
  - **A.** Keep the parallel base usage reads. Cost: each dropped base view
    is read a second time, from the render store or with a render. Before
    stage 1, the measurement gave 96.2 s and 5,882 base documents for these
    reads. Effort: Small.
  - **B.** Compute each paired view's input changes at the view comparison,
    from the two usages that it already holds, and carry them in
    `ComparisonResult`. The projection copies them. Serve's reuse already
    reads the base usage of each reused view at the comparison
    (`crates/mokly-compare/src/reuse_usage.rs:29-39`), so Serve's views get
    them too. The carried props stay in the result until the end of
    `output.stage`, and in Serve for each kept classification. Measure their
    size on Conductive first. Add a test that compares the carried changes
    with the read-based result. Effort: Large.
  - **C.** Skip the base read when no entry-owned instance of the head view
    has a counterpart component, because the projection then lists no change.
    On Conductive, 1,238 of 6,868 head views have no entry-owned instance of
    any component, so C skips at least their reads. Effort: Small.
- **Left out:**
  - A larger base capture, because keeping every Conductive view needs about
    256 MiB × 6,868 / 986, about 1.75 GiB.
  - A usage-only sidecar call, because the JavaScript render was most of the
    cost before stage 1, and a store hit needs no sidecar call.
  - Reading every base usage first and giving the projection a copy of the
    result that serves them, because it reads the same views as A.
  - Reading the base usage inside the page-write stream, because it reads the
    same views and mixes head and base sidecar roots.
  - Running the base half of the snapshot capture before the projection and
    projecting from its usages, because it reorders `output.stage` and keeps
    usages that grow with the catalogue, while B keeps only the changed props.
- **Wider fix:** B, because it removes the second read of every base view for
  this read, for every catalogue size and every state of the render store.
- **Previous examples:** `plans/follow-ups/removed-detail-usage-restore.md`,
  where removed details restore base documents for usage.
- **Related:**
  - `plans/follow-ups/removed-detail-usage-restore.md`: the same kind of
    second read, for removed details. Its recorded call of 2026-11-16
    rejected a retained usage copy in the comparison result for memory, which
    B must weigh.
  - `plans/follow-ups/detail-view-match-copies.md`: it changes the view match
    at `projection_inputs.rs:28-32`, in the loop that B and C change.
  - `plans/follow-ups/shared-component-counterpart-map.md`: it changes the
    counterpart map that C reads and B needs at the comparison.
  - `plans/follow-ups/changes-detail-revision-copies.md`: it makes Serve's
    projection cheaper, which B also affects.
  - `plans/follow-ups/skip-equal-before-snapshots.md`: it changes
    `Consumer::consume` in `comparison_consumer.rs`, which B extends.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md`: the same
    cause, a base view that the base capture drops and that a later step reads
    again. There, the view comparison reads the base document of each view
    that neither capture keeps, on the same Conductive #709 catalogue.
  - `plans/follow-ups/page-write-window-head-of-line.md`: the same Conductive
    #709 build and the same kind of second read. Its page-write stream reads
    each head view that the head capture drops in `output.stage`, before the
    projection of this item.
  - `plans/follow-ups/indexed-results-helper.md`: with B, the projection reads
    no base view, so its tasks become cheap, and the helper keeps the
    stylesheet scheduler as its main caller.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: its option C
    adapts the same projection code in `comparison_details.rs`.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the same cause,
    a capture that drops views, for the head side. A dropped view renders
    again there when the render store does not hold it.
  - `plans/follow-ups/serve-skips-offers-of-rerendered-views.md`: the same
    cause in Serve. Serve's projection reads each base view that its capture
    dropped through the same code, and Serve never offers a view that renders
    again outside a capture. So such a view can render again in each later
    classification. Its option A offers the view after its checks, and B here
    removes the read.
- **Recommendation:** B. It removes the second read of each dropped base view,
  5,882 base documents in the measurement before stage 1, and the comparison
  already holds both usages, so only the changed props stay longer.
- **Action:** ask the user, because B keeps derived props in the comparison
  result, which a recorded call of 2026-11-16 rejected for a usage copy, so no
  option is clearly best before a memory measurement and a new time
  measurement with stage 1.
