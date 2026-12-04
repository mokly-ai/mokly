# Input changes compose changed base views again

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, option E of its first
  design call. Rewritten on 2026-12-03 by branch
  `calummoore/conductive-projection-skips-proven-base-am13`, which skips the
  base usage read of a same-document view.
- **Location:** `crates/mokly-compare/src/projection_inputs.rs:47`,
  `crates/mokly-compare/src/comparison_consumer.rs:224-240`,
  `crates/mokly-compare/src/reuse_usage.rs:28-48`,
  `crates/mokly-compare/src/comparison_types.rs:82-103`,
  `crates/mokly-compare/src/reuse_weight.rs:16-71`, and
  `crates/mokly-static/src/comparison_details.rs:25`.
- **Reason:** On 2026-12-03 the performance orchestrator split this fix from
  the same-document skip, because on Conductive pull request #709 the skip
  alone removes every base composition of these reads.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Base usage read:** `result.before.comparison_usage(route)` in
    `crates/mokly-compare/src/projection_inputs.rs:47`. It returns the
    component instances and props of one base view.
  - **Base capture:** `CapturedGeneration` in
    `crates/mokly-compare/src/capture_generation.rs`. It keeps base views up
    to a 256 MiB bound (`crates/mokly-compare/src/capture_weight.rs:9`). A
    read of any other base view composes it again, unless the render cache
    still holds it, or in Serve the render store.
    The capture pass puts each base view that it reads in that cache
    (`crates/mokly-graph/src/evaluation.rs:86` and `:120-122`), but the cache
    is bounded, so a large catalogue loses most of them before `output.stage`.
  - **Same-document view:** a paired view whose two sides have one route and
    documents with equal bytes. `Consumer::consume` records it as
    `DocumentComparison.same_document`, at
    `crates/mokly-compare/src/comparison_consumer.rs:185-187`.
  - **Counterpart component:** a current component entry that the comparison
    paired with a base component entry
    (`crates/mokly-compare/src/projection_context.rs:34-38`).
  - **View comparison:** the `review.compare-views` step, declared at
    `crates/mokly-compare/src/comparison.rs:39-40` and
    `crates/mokly-compare/src/comparison_reuse.rs:121`. It reads both sides of
    every paired view.
- **Background:**
  - With Changes, `mokly build` and `mokly publish` write the pages and then
    project the workspace of each entry detail. Both happen in the timing
    span `output.stage`, which `assemble` opens at
    `crates/mokly-static/src/assembly.rs:54`.
  - Current details run as tasks on the render workers, in
    `crates/mokly-static/src/comparison_details.rs`. Removed screens and
    components run in the call of `projection_workspace::apply` in `append`,
    at `crates/mokly-static/src/comparison_output.rs:60`.
  - For each paired view whose documents differ and whose head usage is ready,
    the projection reads the base usage to list the caller props that changed, the `inputChanges` of
    the detail.
  - A same-document view skips this read. The instance markers of its equal
    bytes carry each instance key and props key, so it cannot give an input
    change.
  - A removed view has no head route, so it never takes the skip. Its detail
    usage is a copy of the same base usage
    (`projection_removed::details` in `crates/mokly-compare/src/projection_removed.rs`), so its read
    cannot list an input change either.
  - After the current detail projection, the comparison writer renders the
    before snapshots that the build or publish needs, one at a time
    (`crates/mokly-static/src/assembly.rs:151-152`, and the render of
    `write_before` at `crates/mokly-static/src/comparison_files.rs:91`).
    - For a view that the base capture keeps, the projection's read decodes
      usage from the captured document facts. The writer restores the stored
      document. A failed decode or restore reads the source
      (`crates/mokly-compare/src/capture_generation.rs`).
    - For a view that the capture dropped, the projection's read composes the
      document unless the render cache still holds it, and puts it in that
      cache (`crates/mokly-graph/src/session.rs:191-199`). The writer's
      render reuses it while the cache still holds it
      (`crates/mokly-graph/src/session_lookup.rs:27-30`).
    - Serve has no comparison writer step. Each Changes publication of Serve
      projects the workspaces of its families (`crates/mokly-server/src/changes_detail.rs`),
      so its projection reads the base usage of every changed view. Only the
      snapshots of Serve wait until a reviewer opens a diff or a removed
      entry.
  - Serve projects its details through the same code, at
    `crates/mokly-server/src/changes_detail.rs` and
    `crates/mokly-server/src/comparison_metadata.rs`. Serve keeps the
    accepted `ComparisonResult` until the next accepted classification
    (`crates/mokly-server/src/changes.rs:146-155`,
    `crates/mokly-server/src/snapshot.rs:34`), and no bound charges it.
  - The view comparison holds both usages of each paired view in
    `Consumer::consume` (`comparison_consumer.rs:224-240`). For a view that
    Serve reuses, `reuse_usage::collect` reads them (`reuse_usage.rs:28-48`).
    Both keep only the instance key, the component path, and the owner of
    each instance (`InstanceLink::of`,
    `crates/mokly-compare/src/comparison_views.rs:57-78`), not the props. The
    results of `Consumer::consume` reach `ComparisonResult` through
    `PairViews` (`comparison_views.rs:109-114`) and
    `crates/mokly-compare/src/comparison.rs`. The instance links also reach
    `affected::collect` at `comparison.rs:215`.
  - Conductive pull request #709 (`Firna-AI/conductive` at `fa86dd8b1`,
    base `9d94cdcc`) has 6,868 views on each side, and each capture keeps
    986 of them. Every view is a same-document view. In a timed
    `mokly build --base 9d94cdcc --debug-timings` on a 4 vCPU, 7.9 GB
    machine, `main` `56c586ed0` ran 9,796 sidecar renders (`render.fragment`
    spans) and 11,764 `render.document` spans in `output.stage`, which took
    80.3 s. With the skip, the same build ran 5,882 sidecar renders and 5,882
    `render.document` spans there, in 44.6 s. A `render.document` span also
    opens for a render cache hit
    (`crates/mokly-graph/src/session_render.rs:46-57`). A timed build of the same `main` on
    the E2B template counted 5,882 base compositions and 4,096 sidecar
    renders for these reads. An earlier timed run of #709 before the skip
    used 4 vCPU, 7.9 GB and four sidecars. It spent 96.2 s on these reads,
    with 5,882 base documents and 4,687 sidecar calls. The counts differ
    between hosts and runs.
- **Problem:** A paired view whose documents differ still reads its base
  usage at `crates/mokly-compare/src/projection_inputs.rs:47`. When the base
  capture did not keep that base view and the render cache does not hold it,
  the read composes it again through
  `crates/mokly-compare/src/capture_generation.rs:108-113`, with its sidecar
  renders. A removed view reads it too, and that read can never list an
  input change.
- **Impact if no action:** A large pull-request build or publish that
  changes many views composes each changed base view beyond the capture bound
  again in `output.stage`, and Serve's Changes publications read them too.
- **Root question:** How does the output get the base props that
  `inputChanges` compares for a changed view, without composing the base view
  again?
- **Options:**
  - **A.** Keep the base usage read of each view whose documents differ. It
    keeps one base composition for each such view that the capture dropped.
    Effort: Small.
  - **B.** Compute each paired view's input changes where the view
    comparison holds both usages, in `Consumer::consume` and
    `reuse_usage::collect`, before `InstanceLink::of` drops the props. Keep
    only the base props of each changed instance, because the projection
    already holds the current props in the head usage of the detail.
    - Carry the changes in a record for publication only, which reaches the
      projection through `PairViews` and `ComparisonResult`
      (`crates/mokly-compare/src/comparison_types.rs:82-103`). Do not put
      them on `DocumentComparison` or `ImmutableView`. Serve keeps those
      types in its reuse cache, and `reuse_weight::owned` charges their heap
      field by field against a fixed 32 MiB bound
      (`crates/mokly-compare/src/reuse_weight.rs:16-71`,
      `docs/protocol/mokly-comparison-reuse.md`). Uncharged props there could
      pass that bound. For a view that Serve reuses, compute the changes from
      the usage reads of `reuse_usage::collect`.
    - The counterpart map can come from the pairing, which exists before the
      views compare (`crates/mokly-compare/src/comparison.rs:118-128`, before
      lines 130-138). `Context::new` builds the map from the pairing and the
      two catalogue models (`projection_context.rs:26-39`).
    - The projection copies the carried changes, adds the titles, the current
      props, and the variant path, and reads no base usage. The same-document
      skip at `projection_inputs.rs:27-29` and the reads of removed views go
      too.
    - In `build` and `publish`, for a changed view that the capture dropped
      and the render cache no longer holds, B saves a composition only where
      the cache would not serve the comparison writer. Elsewhere B moves the
      composition from the parallel projection to the one-at-a-time writer.
      For a view that the capture keeps, B saves only a read of the captured
      usage. For a view past the cap below, the read stays. So judge B by
      the time of the whole build, and count the `render.fragment` spans,
      which open for each sidecar render and each HTML component render in
      the core, and the `render.cache` hits and misses of `output.write`. A
      count of `render.document` spans cannot show a moved composition,
      because the span also opens for a render cache hit
      (`plans/follow-ups/render-document-span-counts-cache-hits.md`).
    - In `build` and `publish`, the carried props stay in the result until
      the end of `output.stage`. In Serve, the accepted `ComparisonResult`
      keeps them until the next accepted classification, with no charge, so
      measure a Serve Changes publication too.
    - Measure B on a pull request whose head changes the caller props of many
      views, because #709 itself has no changed view, and an edit of a
      component's own markup changes views but no caller prop. One such head
      is #709 with a new value of one prop in every caller of a widely used
      component. Before you read the memory results, count the carried
      changes and their bytes at the path, and the base usage reads that the
      projection still makes in `output.stage`. No timing record carries
      these counts today: the counts of `review.compare-views` are `views`,
      `admittedViews`, `unchanged`, `changed`, and `ignoredOnly`
      (`docs/protocol/mokly-timings.md:64`), and the timing layer passes only
      the count fields that it lists
      (`crates/mokly-cli/src/serve_trace_fields.rs:68-74`). So B adds these
      counters. The published
      details show the same `inputChanges` whether a change was carried or
      read through the cap's fallback, so they cannot prove that B carried
      it. They bound the payload: compute the largest payload that B can keep
      on #709 as the sum of the props of each instance whose props the entry
      supplies and whose component has a counterpart, from the
      `inputChanges` and the view usage of
      `mokly-viewer/entries/{path}.json`.
    - Cal's rule of 2026-12-03 for every performance change applies. Cal
      gave it in the instructions of the performance work, not in this
      repository: interleaved pairs of untimed builds against `main`, the
      time goal that the performance orchestrator sets for each change, the
      peak memory of the whole build within 2% of `main` on the mean of the
      pairs, and the lowest MemAvailable within 200 MiB of `main` in each
      pair. When B breaks the rule or gives no time gain, cap the carried
      props with a fixed byte bound, so that a view past the bound keeps its
      base usage read, or keep A, C, or D, and ask the user.
    - Add a test that compares the carried changes with the read-based
      result. Commit `90509eac9` (#671) added two facts of each document to
      `Consumer::consume` in the same way. They are `same_document` and
      `before_embed_markup` at `comparison_consumer.rs:185-189`. The second
      fact was first named `before_frames`.
    - Effort: Large.
  - **C.** Skip the base read when no instance of the head view whose props
    the entry supplies has a counterpart component, because the projection
    then lists no change. On Conductive, 1,238 of 6,868 head views have no
    instance whose props the entry supplies. C skips their reads when they
    change. Effort: Small.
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
- **Wider fix:** B, because it removes the base usage reads of the projection
  for every catalogue size.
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
    memory. B keeps only the base props of changed instances, and the memory
    rule in B decides. Neither item waits for the other.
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
  - `plans/follow-ups/parallel-snapshot-renders.md`: the same cause in the
    comparison writer, which renders the same changed base views in
    `output.stage`. Its gain also shows only on pull requests whose views
    change, the workload that B needs. With B, the writer composes each
    dropped view that the projection no longer reads, unless the render cache
    still holds it, so the two items affect each other's gain. Neither item
    waits for the other.
  - `plans/follow-ups/render-document-span-counts-cache-hits.md`: the timing
    records count render cache hits as `render.document` spans, so the
    measurement of B counts `render.fragment` spans and `render.cache` hits
    instead. Neither item waits for the other.
  - `plans/follow-ups/same-document-skip-comment-names-bytes-only.md`: the
    doc comment of the skip, which B removes with the skip. Neither item
    waits for the other.
  - `plans/follow-ups/frame-fact-defaults-to-skip.md`: it changes the
    `DocumentComparison` facts that `Consumer::consume` sets, beside the
    usages that B reads there. Its option C replaces `same_document`, which
    the skip reads. Neither item waits for the other.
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
  - `plans/follow-ups/kept-view-charge-misses-new-fields.md`: the charge of
    Serve's kept view comparisons sums named fields by hand, so a field with
    heap on `DocumentComparison` would escape it. B keeps its props off those
    types. Neither item waits for the other.
  - `plans/follow-ups/measurement-workload-proof-count.md`: a rule that each
    measurement shows a count of the changed path. B records the number of
    carried changes for that reason. Neither item waits for the other.
- **Recommendation:** B. It removes the base usage reads of the projection
  for every changed and removed view, and the comparison already holds both
  usages, so only the base props of changed instances stay longer.
- **Action:** fix after merge, apply B, because the performance orchestrator
  (the agent session that runs the official performance checks and merges
  for Cal) chose it on 2026-12-03, under Cal's delegation of the Conductive
  build-time work of 2026-12-01, as a follow-up of the same-document skip.
