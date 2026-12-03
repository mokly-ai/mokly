# Input changes render each base view again

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, option E of its first
  design call.
- **Location:** `crates/mokly-compare/src/projection_inputs.rs:39`,
  `crates/mokly-compare/src/comparison_consumer.rs:224-240`,
  `crates/mokly-compare/src/comparison_types.rs:82`, and
  `crates/mokly-static/src/comparison_details.rs:25`.
- **Reason:** The fix keeps derived props in the comparison result, which a
  recorded call of 2026-11-16 rejected for a usage copy because of memory, so
  its memory cost needs a measurement and a decision first.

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
    `crates/mokly-compare/src/comparison.rs:39-40` and
    `crates/mokly-compare/src/comparison_reuse.rs:121`. It reads both sides of
    every paired view.
- **Background:** With Changes, `mokly build` and `mokly publish` project the
  workspace of every entry detail after the page writes, in
  `crates/mokly-static/src/comparison_details.rs`. The projection runs one
  task for each detail on the render workers. For each paired view whose head
  usage is ready, it reads the base usage to list the caller props that
  changed, the `inputChanges` of the detail. A base view that the 256 MiB base
  capture does not keep renders again for this read, unless the render cache
  holds it. Serve projects its details through the same code, at
  `crates/mokly-server/src/changes_detail.rs:82` and
  `crates/mokly-server/src/comparison_metadata.rs:55`. The view comparison
  reads the usages of both sides in
  `crates/mokly-compare/src/comparison_consumer.rs:224-240`. It keeps
  their instance links for `affected::collect` at
  `crates/mokly-compare/src/comparison.rs:215`.
- **Problem:** Conductive pull request #709 at `fa86dd8b1` with the base
  `9d94cdcc` has 6,868 views on each side, and each capture keeps 986. A timed
  `mokly build --base 9d94cdcc --debug-timings` on a 4 vCPU, 7.9 GB machine
  with 4 sidecars spent 96.2 s on these reads, with 5,882 base documents and
  4,687 sidecar calls.
- **Impact if no action:** Every large pull-request build and publish renders
  thousands of base views a second time, and Serve's Changes publications
  read them too.
- **Root question:** How does the output get the base props that
  `inputChanges` compares, without rendering the base views again?
- **Options:**
  - **A.** Keep the parallel base usage reads. It keeps the 96.2 s and the
    5,882 base documents of the measurement. Effort: Small.
  - **B.** Compute each paired view's input changes at the view comparison,
    from the two usages that it already holds, and carry them in
    `ComparisonResult`. The projection copies them. Serve's reuse already
    reads the base usage of each reused view at the comparison
    (`crates/mokly-compare/src/reuse_usage.rs:29-39`), so Serve's views get
    them too. The carried props stay in the result until the end of
    `output.stage`, and in Serve for each kept classification. Measure their
    size on Conductive first. Add a test that compares the carried changes
    with the read-based result. B extends `Consumer::consume` in
    `crates/mokly-compare/src/comparison_consumer.rs`. Commit `916e7997d`
    added two facts of each document there in the same way. Lines 185-189
    set `same_document` and `before_embed_markup`. The second fact was first
    named `before_frames`. Effort: Large.
  - **C.** Skip the base read when no entry-owned instance of the head view
    has a counterpart component, because the projection then lists no change.
    On Conductive, 1,238 of 6,868 head views have no entry-owned instance of
    any component, so C skips at least their reads. Effort: Small.
- **Left out:**
  - A larger base capture, because keeping every Conductive view needs about
    256 MiB × 6,868 / 986, about 1.75 GiB.
  - A usage-only sidecar call, because the JavaScript render is most of the
    cost.
  - Reading every base usage first and giving the projection a copy of the
    result that serves them, because it renders the same views as A.
  - Reading the base usage inside the page-write stream, because it renders
    the same views and mixes head and base sidecar roots.
  - Running the base half of the snapshot capture before the projection and
    projecting from its usages, because it reorders `output.stage` and keeps
    usages that grow with the catalogue, while B keeps only the changed props.
- **Wider fix:** B, because it removes the second render of every base view
  for this read, for every catalogue size.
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
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the same cause,
    a capture that drops views, for the head side.
  - `plans/follow-ups/indexed-results-helper.md`: with B, the projection reads
    no base view, so its tasks become cheap, and the helper keeps the
    stylesheet scheduler as its main caller.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: its option C
    adapts the same projection code in `comparison_details.rs`.
  - `plans/follow-ups/capture-restores-skip-cancel-check.md`: its option A
    adds a cancellation check before the base usage read at
    `projection_inputs.rs:39`, which B removes and C skips for some views.
    Its recommended option D checks that read through a checking reader of
    the base. Neither item waits for the other.
- **Recommendation:** B. It removes the 5,882 base documents of the
  measurement, and the comparison already holds both usages, so only the
  changed props stay longer.
- **Action:** ask the user, because B keeps derived props in the comparison
  result, which a recorded call of 2026-11-16 rejected for a usage copy, so no
  option is clearly best before a memory measurement.
