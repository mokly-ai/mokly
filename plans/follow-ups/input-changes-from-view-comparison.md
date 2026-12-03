# Input changes compose changed base views again

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, option E of its first
  design call. Rewritten on 2026-12-03 by branch
  `calummoore/conductive-projection-skips-proven-base-am13`, which skips the
  base usage read of a same-document view.
- **Location:** `crates/mokly-compare/src/projection_inputs.rs:47`,
  `crates/mokly-compare/src/comparison_consumer.rs:221-237`,
  `crates/mokly-compare/src/reuse_usage.rs:24-40`,
  `crates/mokly-compare/src/comparison_types.rs:31-49`, and
  `crates/mokly-static/src/comparison_details.rs:25`.
- **Reason:** On 2026-12-03 the performance orchestrator split this fix from
  the same-document skip, because on Conductive pull request #709 the skip
  alone removes every base composition of these reads, and an open change to
  the view comparison then edited the files next to the ones that B extends.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Base usage read:** `result.before.comparison_usage(route)` in
    `crates/mokly-compare/src/projection_inputs.rs:47`. It returns the
    component instances and props of one base view.
  - **Base capture:** `CapturedGeneration` in
    `crates/mokly-compare/src/capture_generation.rs`. It keeps base views up
    to a 256 MiB bound (`crates/mokly-compare/src/capture_weight.rs:9`), and
    a read of any other base view composes that view again.
  - **Same-document view:** a paired view whose two sides have one route and
    documents with equal bytes. `Consumer::consume` records it as
    `DocumentComparison.same_document`, at
    `crates/mokly-compare/src/comparison_consumer.rs:182-184`.
  - **Counterpart component:** a current component entry that the comparison
    paired with a base component entry
    (`crates/mokly-compare/src/projection_context.rs:34-38`).
  - **View comparison:** the `review.compare-views` step, declared at
    `crates/mokly-compare/src/comparison.rs:40` and
    `crates/mokly-compare/src/comparison_reuse.rs:121`. It reads both sides of
    every paired view.
- **Background:**
  - With Changes, `mokly build` and `mokly publish` write the pages and then
    project the workspace of each entry detail. Both happen in the timing
    span `output.stage`, which `assemble` opens at
    `crates/mokly-static/src/assembly.rs:54`.
  - Current details run as tasks on the render workers, in
    `crates/mokly-static/src/comparison_details.rs`. Removed screens and
    components run in `crates/mokly-static/src/comparison_output.rs:50`.
  - For each paired view whose head usage is ready, the projection reads the
    base usage to list the caller props that changed, the `inputChanges` of
    the detail.
  - A same-document view skips this read. The instance markers of its equal
    bytes carry each instance key and props key, so it cannot give an input
    change.
  - A removed view has no head route, so it never takes the skip. Its detail
    usage is a copy of the same base usage
    (`crates/mokly-compare/src/projection_removed.rs:90-100`), so its read
    cannot list an input change either.
  - Serve projects its details through the same code, at
    `crates/mokly-server/src/changes_detail.rs:82` and
    `crates/mokly-server/src/comparison_metadata.rs:55`.
  - The view comparison holds both usages of each paired view in
    `Consumer::consume` (`comparison_consumer.rs:221-237`). For a view that
    Serve reuses, `reuse_usage::collect` reads them (`reuse_usage.rs:24-40`).
    Both keep only the instance key, the component path, and the owner of
    each instance (`InstanceLink::of`,
    `crates/mokly-compare/src/comparison_views.rs:55-76`), not the props.
  - Conductive pull request #709 (`Firna-AI/conductive` at `fa86dd8b1`,
    base `9d94cdcc`) has 6,868 views on each side, and each capture keeps
    986 of them. Every view is a same-document view. In a timed
    `mokly build --base 9d94cdcc --debug-timings` on a 4 vCPU, 7.9 GB
    machine, `main` `56c586ed0` ran 9,796 sidecar renders (`render.fragment`
    spans) and 11,764 document renders in `output.stage`, which took 80.3 s.
    With the skip, the same build ran 5,882 sidecar renders and 5,882
    document renders there, in 44.6 s.
- **Problem:** A paired view whose documents differ still reads its base
  usage at `crates/mokly-compare/src/projection_inputs.rs:47`. When the base
  capture did not keep that base view, the read composes it again through
  `crates/mokly-compare/src/capture_generation.rs:108-113`, with its sidecar
  renders. A removed view reads it too, and that read can never list an
  input change.
- **Impact if no action:** A large pull-request build or publish that
  changes many views composes each changed base view beyond the capture bound
  a second time, and Serve's Changes publications read them too.
- **Root question:** How does the output get the base props that
  `inputChanges` compares for a changed view, without composing the base view
  again?
- **Options:**
  - **A.** Keep the base usage read of each view whose documents differ. It
    keeps one base composition for each such view that the capture dropped.
    Effort: Small.
  - **B.** Compute each paired view's input changes where the view
    comparison holds both usages, in `Consumer::consume` and
    `reuse_usage::collect`, before `InstanceLink::of` drops the props. Carry
    them on the view's `DocumentComparison`, which the projection already
    reads through `EntryClassification.documents`.
    - The counterpart map can come from the pairing, which exists before the
      views compare (`crates/mokly-compare/src/comparison.rs:119-129`, before
      lines 134-142). `Context::new` builds the map from the pairing and the
      two catalogue models (`projection_context.rs:26-39`).
    - The projection copies the carried changes, adds the titles and the
      variant path, and reads no base usage. The same-document skip at
      `projection_inputs.rs:27-29` and the reads of removed views go too.
    - The carried props stay in the result until the end of `output.stage`,
      and in Serve for each kept classification. Measure them on a Conductive
      pull request with changed views, for example #709 with an edit of a
      widely used component in its head, because #709 itself has no changed
      view.
    - Cal's rule of 2026-12-03 for every performance change applies:
      interleaved pairs of untimed builds against `main`, the peak memory of
      the whole build within 2% of `main` on the mean of the pairs, and the
      lowest MemAvailable within 200 MiB of `main` in each pair. When B
      breaks the rule, keep A, C, or D, and ask the user.
    - Add a test that compares the carried changes with the read-based
      result. Commit `90509eac9` added two facts of each document to
      `Consumer::consume` in the same way, `same_document` and
      `before_embed_markup`, at lines 182-186.
    - Effort: Large.
  - **C.** Skip the base read when no instance of the head view whose props
    the entry supplies has a counterpart component, because the projection
    then lists no change. On Conductive, 1,238 of 6,868 head views have no
    such instance, so C skips their reads when they change. Effort: Small.
  - **D.** Skip the base read of a view with no head route too, because the
    usage of a removed detail is a copy of the same base usage. It removes
    the reads of removed screens and components only. Effort: Small.
- **Left out:**
  - A larger base capture, because keeping every Conductive view needs about
    256 MiB × 6,868 / 986, about 1.75 GiB.
  - A usage-only sidecar call, because the JavaScript render is most of the
    cost.
  - Reading every base usage first and giving the projection a copy of the
    result that serves them, because it renders at least the views that A
    renders.
  - Reading the base usage inside the page-write stream, because it renders
    the same views and mixes head and base sidecar roots.
  - Running the base half of the snapshot capture before the projection and
    projecting from its usages, because it reorders `output.stage` and keeps
    usages that grow with the catalogue, while B keeps only the changed props.
  - Skipping the read of every view whose review state is `unchanged`,
    because a caller input change can have unchanged views when the render
    does not display that prop
    (`docs/protocol/mokly-component-comparison-records.md`), so the skip
    would drop input changes.
- **Wider fix:** B, because it removes the second composition of every base
  view for this read, for every catalogue size.
- **Previous examples:**
  - `plans/follow-ups/removed-detail-usage-restore.md`, where removed details
    restore base documents for usage.
  - Commit `90509eac9`, which made the comparison writer skip the renders of
    equal documents that the comparison already proved.
  - The same-document skip in `crates/mokly-compare/src/projection_inputs.rs`,
    from the branch `calummoore/conductive-projection-skips-proven-base-am13`.
- **Related:**
  - `plans/follow-ups/removed-detail-usage-restore.md`: the same kind of
    second read, for removed details. Its recorded call of 2026-11-16
    rejected a retained copy of whole usages in the comparison result for
    memory. B keeps only the props of changed instances, and the memory rule
    in B decides. Neither item waits for the other.
  - `plans/follow-ups/detail-view-match-copies.md`: it changes the view match
    at `projection_inputs.rs:36-40`, in the loop that B, C, and D change.
  - `plans/follow-ups/shared-component-counterpart-map.md`: it changes the
    counterpart map that C reads and B needs at the comparison.
  - `plans/follow-ups/changes-detail-revision-copies.md`: it makes Serve's
    projection cheaper, which B also affects.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the same cause,
    a capture that drops views, for the head side.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md`: the same
    cause, a base capture that drops views, in the view comparison. Neither
    item waits for the other.
  - `plans/follow-ups/frame-fact-defaults-to-skip.md`: it changes the same
    `DocumentComparison` facts and `Consumer::consume` lines that B extends.
    Its option C replaces `same_document`, which the skip reads. Neither item
    waits for the other.
  - `plans/follow-ups/indexed-results-helper.md`: with B, the projection reads
    no base view, so its tasks become cheap, and the helper keeps the
    stylesheet scheduler as its main caller.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: its option C
    adapts the same projection code in `comparison_details.rs`.
  - `plans/follow-ups/capture-restores-skip-cancel-check.md`: its option A
    adds a cancellation check before the base usage read at
    `projection_inputs.rs:47`, which B removes and C and D skip for some
    views. Its recommended option D checks that read through a checking
    reader of the base. Neither item waits for the other.
  - `plans/follow-ups/terminal-interrupt-names-no-restores.md`: its option A
    names the same base usage read, which B removes. Neither item waits for
    the other.
- **Recommendation:** B. It removes the base compositions of the projection
  for every changed and removed view, and the comparison already holds both
  usages, so only the changed props stay longer.
- **Action:** fix after merge, apply B, because the performance orchestrator
  (the agent session that runs the official performance checks and merges
  for Cal) chose it on 2026-12-03, under Cal's delegation of the Conductive
  build-time work of 2026-12-01, as a follow-up of the same-document skip.
