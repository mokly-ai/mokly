# Input changes compose changed base views again

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, option E of its first
  design call. Rewritten on 2026-12-03 by branch
  `calummoore/conductive-projection-skips-proven-base-am13`, which skips the
  base usage read of a same-document view. Narrowed to Serve on 2026-12-03,
  when the view pass of `build` and `publish` started to keep the base usage
  of each changed view.
- **Location:** `crates/mokly-compare/src/projection_inputs.rs:49-53`,
  `crates/mokly-compare/src/comparison_consumer.rs:224-240`,
  `crates/mokly-compare/src/reuse_usage.rs:28-48`,
  `crates/mokly-compare/src/comparison_types.rs:80-102`,
  `crates/mokly-compare/src/reuse_weight.rs:16-71`,
  `crates/mokly-static/src/comparison_pass_files.rs:62-64` (the usage save
  of `BeforeFiles::write`),
  `crates/mokly-static/src/assembly.rs:239`, and
  `crates/mokly-static/src/comparison_output.rs:44-53` (the removed details
  of `Output::append`).
- **Reason:** The view pass of #734 removed these compositions from builds,
  and the work left is in Serve, which #734 did not change.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Base usage read:** `result.before.comparison_usage(route)` in
    `crates/mokly-compare/src/projection_inputs.rs:52`. It returns the
    component instances and props of one base view. Since #734, commit `ddb4bd310` of 2026-12-06, a
    build with Changes reads the base usage that its view pass kept instead,
    at line 50.
  - **Base capture:** `CapturedGeneration` in
    `crates/mokly-compare/src/capture_generation.rs`. It keeps base views up
    to a 256 MiB bound (`crates/mokly-compare/src/capture_weight.rs:9`). A
    read of any other base view composes it again, unless the render cache
    still holds it, or in Serve the render store, Serve's disk store of
    rendered documents. Since #734, commit `ddb4bd310` of 2026-12-06, only Serve keeps a base capture.
    The capture pass puts each base view that it reads in that cache
    (the read at `crates/mokly-graph/src/evaluation.rs:99-102` and
    `self.state.cache.retain` at `:136`), but the cache
    is bounded, so a large catalogue loses most of them before the
    projection reads them.
  - **Same-document view:** a paired view whose two sides have one route and
    documents with equal bytes. `Consumer::consume` records it as
    `DocumentComparison.same_document`, at
    `crates/mokly-compare/src/comparison_consumer.rs:188-190`.
  - **Counterpart component:** a current component entry that the comparison
    paired with a base component entry
    (`crates/mokly-compare/src/projection_context.rs:34-38`).
  - **View comparison:** the `review.compare-views` step, declared at
    `crates/mokly-compare/src/comparison.rs:47-48`,
    `crates/mokly-compare/src/comparison_reuse.rs:128`, and, for the view
    pass of a build, `crates/mokly-compare/src/build_comparison.rs:103`. It
    reads both sides of every paired view.
- **Background:**
  - Since #734, commit `ddb4bd310` of 2026-12-06, a `mokly build` or `mokly publish` with Changes writes
    the pages in its view pass, under `docs/protocol/mokly-build-pass.md`. The
    view pass reads, compares, and writes each view once.
    After the pass, it projects the workspace of each entry detail in the
    timing span `output.stage`, which `assemble_pass` opens at
    `crates/mokly-static/src/assembly.rs:91-92`.
  - Current details run as tasks on the render workers, in
    `crates/mokly-static/src/comparison_details.rs`. Removed screens and
    components run in `Output::append`, at
    `crates/mokly-static/src/comparison_output.rs:44-53`.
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
  - Since #734, commit `ddb4bd310` of 2026-12-06, `build` and `publish` keep the base usage of each
    changed view:
    - The view pass saves it while it writes the before document, in
      `BeforeFiles::write` at
      `crates/mokly-static/src/comparison_pass_files.rs:62-64`.
    - A changed view there is a base view with a viewport whose document
      differs from the head document of the same route, or that has no such
      head document.
    - Since commit `ddb4bd310` of #734, a bounded `UsageStore` in
      `crates/mokly-static/src/comparison_usage.rs` holds that usage.
    - The store keeps up to 8 MiB of serialized usage in memory, and it
      writes the rest to `.before-usage` in the private stage.
      `docs/protocol/mokly-export.md:142-144` states that bound.
    - The closing projection reads one view's usage at a time through the
      `BeforeUsage` trait, at
      `crates/mokly-compare/src/projection_workspace.rs:17-20`.
    - Current details read it through
      `WorkspaceProjection::with_before_usage`, at
      `crates/mokly-static/src/assembly.rs:239`. Removed details read it in
      `Output::append`, at
      `crates/mokly-static/src/comparison_output.rs:44-53`.
    - Then `BeforeFiles::close` discards the store, at
      `comparison_pass_files.rs:88`. When the generation stays empty,
      `BeforeFiles::close_empty` discards it through `BeforeFiles::discard`,
      at `:113`.
    - So a build composes no base view again for these reads.
  - In Serve, for a view that the base capture keeps, the projection's read
    decodes usage from the captured document facts with no composition
    (`crates/mokly-compare/src/capture_generation.rs:112-118`). A failed
    decode reads the source. For a view that the capture dropped, the read
    composes the document unless the render cache or the render store still
    holds it, and puts it in the render cache
    (`crates/mokly-graph/src/session.rs:218-228`).
    - Serve has no comparison writer step. Each Changes publication of Serve
      projects the workspaces of its families (`crates/mokly-server/src/changes_detail.rs`),
      so its projection reads the base usage of every changed view. Only the
      snapshots of Serve wait until a reviewer opens a diff or a removed
      entry.
  - Serve projects its details through the same code, at
    `crates/mokly-server/src/changes_detail.rs` and
    `crates/mokly-server/src/comparison_metadata.rs`. Serve keeps the
    accepted `ComparisonResult` until the next accepted classification
    (`crates/mokly-server/src/changes.rs:145-154`,
    `crates/mokly-server/src/snapshot.rs:34`), and no bound charges it.
  - The view comparison holds both usages of each paired view in
    `Consumer::consume` (`comparison_consumer.rs:224-240`). For a view that
    Serve reuses, `reuse_usage::collect` reads them (`reuse_usage.rs:28-48`).
    Both keep only the instance key, the component path, and the owner of
    each instance (`InstanceLink::of`,
    `crates/mokly-compare/src/comparison_views.rs:60-81`), not the props. The
    results of `Consumer::consume` reach `ComparisonResult` through
    `PairViews` (`comparison_views.rs:112-117`) and
    `crates/mokly-compare/src/comparison_closing.rs`. The instance links also
    reach `affected::collect` at `comparison_closing.rs:113`.
  - Conductive is the repository `Firna-AI/conductive`, a large Mokly
    catalogue that the team uses to measure build time.
  - Conductive pull request #709, at `fa86dd8b1` with base `9d94cdcc`, has
    6,868 views on each side. Every view is a
    same-document view. Before commit `406de1f5f` packed the captured views,
    and before the view pass, each capture of a build kept 986 of them. After
    that commit, a capture of #709 kept 6,651 of them. In a timed
    `mokly build --base 9d94cdcc --debug-timings` on a 4 vCPU, 7.9 GB
    machine, `main` `56c586ed0` ran 9,796 sidecar renders (`render.fragment`
    spans) and 11,764 `render.document` spans in `output.stage`, which took
    80.3 s. With the skip, the same build ran 5,882 sidecar renders and 5,882
    `render.document` spans there, in 44.6 s. A `render.document` span also
    opens for a render cache hit
    (`crates/mokly-graph/src/session_render.rs:47-58`). A timed build of the same `main` on
    the E2B template, the cloud sandbox of Mokly Cloud builds, counted 5,882
    base compositions and 4,096 sidecar renders for these reads. An earlier timed run of #709 before the skip
    used 4 vCPU, 7.9 GB and four sidecars. It spent 96.2 s on these reads,
    with 5,882 base documents and 4,687 sidecar calls. The counts differ
    between hosts and runs.
  - When a hosted view recovers from a probe refusal while Changes is
    ready, Serve restores the workspaces through the projection of the
    Changes publication, which reads base usage, at
    `crates/mokly-server/src/evidence/recovery.rs`. A failed read there
    publishes Changes `unavailable` with the recovered usage. Option B removes
    that read, so such a recovery no longer fails on it.
- **Problem:** In Serve, a paired view whose documents differ still reads its
  base usage at `crates/mokly-compare/src/projection_inputs.rs:52`. When the
  base capture did not keep that base view and neither the render cache nor
  the render store holds it, the read composes it again through
  `crates/mokly-compare/src/capture_generation.rs:119`, with its sidecar
  renders. A removed view reads it too, and that read can never list an
  input change.
- **Impact if no action:** Each Changes publication of Serve on a large
  catalogue with many changed views composes each changed base view beyond
  the capture bound again, unless the render cache or the render store holds
  it. A build instead saves the usage of each changed view, and it writes the
  usage past 8 MiB to the private stage.
- **Root question:** How does the output get the base props that
  `inputChanges` compares for a changed view, without composing the base view
  again?
- **Options:**
  - **A.** Keep the base usage read of each view whose documents differ. In
    Serve, it keeps one base composition for each such view that the capture
    dropped. A build keeps its bounded usage store. Effort: Small.
  - **B.** Compute each paired view's input changes where the view
    comparison holds both usages, in `Consumer::consume` and
    `reuse_usage::collect`, before `InstanceLink::of` drops the props. Keep
    only the base props of each changed instance, because the projection
    already holds the current props in the head usage of the detail.
    - Carry the changes in a record for publication only, which reaches the
      projection through `PairViews` and `ComparisonResult`
      (`crates/mokly-compare/src/comparison_types.rs:80-102`). Do not put
      them on `DocumentComparison` or `ImmutableView`. Serve keeps those
      types in its reuse cache, and `reuse_weight::owned` charges their heap
      field by field against a fixed 32 MiB bound
      (`crates/mokly-compare/src/reuse_weight.rs:16-71`,
      `docs/protocol/mokly-comparison-reuse.md`). Uncharged props there could
      pass that bound. For a view that Serve reuses, compute the changes from
      the usage reads of `reuse_usage::collect`.
    - The counterpart map can come from the pairing, which exists before the
      views compare: `plan_comparison` makes it at
      `crates/mokly-compare/src/comparison.rs:74-85`, before
      `comparison_views::collect` compares the views. `Context::new` builds
      the map from the pairing and the two catalogue models
      (`projection_context.rs:26-39`).
    - The projection copies the carried changes, adds the titles, the current
      props, and the variant path, and reads no base usage. The same-document
      skip at `projection_inputs.rs:29-31` and the reads of removed views go
      too.
    - In `build` and `publish`, the usage store then needs only the base
      usage of the views of removed entries and of the views past the cap
      below. `projection_removed::details_from_usage` still copies the usage
      of removed views into their details (`projection_removed.rs:109-113` and `:124-127`).
      So there B saves the serialization and the disk writes of the other
      changed views, and no composition.
    - In Serve, B saves the composition of each changed view that the
      capture dropped and that neither the render cache nor the render store
      holds. For a view that the capture keeps, B saves only a read of the
      captured usage. For a view past the cap below, the read stays. So judge
      B by the time of the whole Serve publication. Run
      `mokly serve --debug-timings` (`docs/protocol/mokly-timings.md:7`), and
      compare the `serve.ready` span of the first publication and the `watch.action`
      span of an edit that changes views, from debounce end to publication.
      The `changes.classify` span inside them covers one classification
      only. Also count the
      `render.fragment` spans, which open for each sidecar render and each
      HTML component render in the core, and the `render.cache` hits and
      misses. A count of `render.document` spans cannot show a saved
      composition, because the span also opens for a render cache hit
      (`plans/follow-ups/render-document-span-counts-cache-hits.md`).
    - In `build` and `publish`, the carried props stay in the result until
      the end of `output.stage`. In Serve, the accepted `ComparisonResult`
      keeps them until the next accepted classification, with no charge, so
      measure a Serve Changes publication too.
    - Since commit `ddb4bd310` of #734, `docs/protocol/mokly-export.md:142-144` lets
      a build hold at most 8 MiB of base usage in memory. The carried props
      grow with the number of changed instances. So a build needs the byte
      cap below from the start, with the store as the fallback past the cap.
    - Measure B on a pull request whose head changes the caller props of many
      views, because #709 itself has no changed view, and an edit of a
      component's own markup changes views but no caller prop. One such head
      is #709 with a new value of one prop in every caller of a widely used
      component. Before you read the memory results, count the carried
      changes and their bytes at the path, and the base usage reads that the
      projection still makes. No timing record carries
      these counts today. The `counts` record of `review.compare-views`
      carries `views`, `admittedViews`, `unchanged`, `changed`, and
      `ignoredOnly` (`docs/protocol/mokly-timings.md:64`). The timing layer
      passes only the fields that it lists: the counts at
      `crates/mokly-cli/src/serve_trace_fields.rs:68-74`, and other values,
      such as `admittedViews`, at lines 76-114. So B adds these
      counters. The published
      details show the same `inputChanges` whether a change was carried or
      read through the cap's fallback, so they cannot prove that B carried
      it. They bound the payload: compute the largest payload that B can keep
      on #709 as the sum of the props of each instance whose props the entry
      supplies and whose component has a counterpart, from the
      `inputChanges` and the view usage of
      `mokly-viewer/entries/{family path}.json`.
    - Cal's rule of 2026-12-03 for every performance change applies. Cal,
      the maintainer of Mokly, gave it in the instructions of the performance
      work, not in this repository: interleaved pairs of untimed builds against `main`, the
      time goal that the performance orchestrator sets for each change, the
      peak memory of the whole build within 2% of `main` on the mean of the
      pairs, and the lowest MemAvailable within 200 MiB of `main` in each
      pair. When B breaks the rule or gives no time gain, cap the carried
      props with a fixed byte bound, so that a view past the bound keeps its
      base usage read, or keep A, C, or D, and ask the user.
    - No time goal for B is recorded, and the performance orchestrator that
      set such goals was an agent session outside this repository. Before the
      measurement, ask Cal for the goal, and propose an example: a mean at
      least 3% shorter, with a shorter build in every pair.
    - Add a test that compares the carried changes with the read-based
      result. Commit `90509eac9` (#671) added two facts of each document to
      `Consumer::consume` in the same way. They were `same_document` and
      `before_embed_markup`, first named `before_frames`. Commit `ddb4bd310` of #734
      deleted `before_embed_markup`. `same_document` stays, at
      `comparison_consumer.rs:188-190`.
    - Effort: Large.
  - **C.** Skip the base read when no instance of the head view whose props
    the entry supplies has a counterpart component, because the projection
    then lists no change. On Conductive, 1,238 of 6,868 head views have no
    instance whose props the entry supplies. C skips their reads when they
    change. Cost: every other changed view keeps its base read and its
    composition. Risk: the skip test must match the projection's rule of
    which instances can list a change, or the skip drops an input change.
    Effort: Small.
  - **D.** Skip the base read of a view with no head route too, because the
    usage of a removed detail is a copy of the same base usage. It removes
    the reads of removed screens and components only. Effort: Small.
- **Left out:**
  - A larger base capture, because a larger catalogue passes any fixed bound
    again, so it fails the goal there. Before commit `406de1f5f`, keeping
    every Conductive view needed about 256 MiB × 6,868 / 986, about 1.75 GiB.
    Since that commit it needs about 256 MiB × 6,868 / 6,651, about 264 MiB.
    The 256 MiB bound is a rule of
    `docs/protocol/mokly-comparison-capture.md:7`.
  - A usage-only sidecar call, because the JavaScript render is most of the
    cost.
  - Reading every base usage first and giving the projection a copy of the
    result that serves them, because it renders at least the views that A
    renders.
  - Reading the base usage inside the page-write stream. Since #734, commit `ddb4bd310` of 2026-12-06,
    the view pass of a build does this: it reads each base view once and
    keeps its usage as part of that read. Serve has no page-write stream, so
    this approach cannot remove the reads of Serve.
  - Running the base half of the snapshot capture before the projection and
    projecting from its usages. Commit `ddb4bd310` of #734 deleted `write_before`,
    the capture-based snapshot writer of builds. Serve captures a snapshot
    only when a reviewer opens a
    diff, so an early capture composes at least the views that A composes,
    and it keeps usages that grow with the catalogue.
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
    from commit `1a86f5182` (#680) of 2026-12-03.
- **Related:**
  - `plans/follow-ups/indexed-results-helper.md`: it names option B here,
    which removes the base reads of the projection, so that its projection
    tasks become cheap. Neither item waits for the other.
  - `plans/follow-ups/stage-entries-before-install.md`: the same
    `UsageStore` and its spill into the private stage. Neither item waits
    for the other.
  - `plans/follow-ups/removed-detail-usage-restore.md`: the same kind of
    second read, for removed details. Its recorded call of 2026-11-16
    rejected a retained copy of whole usages in the comparison result for
    memory. B keeps only the base props of changed instances, and the memory
    rule in B decides. Neither item waits for the other.
  - `plans/follow-ups/detail-view-match-copies.md`: it changes the view match
    at `projection_inputs.rs:38-40`, in the loop that B, C, and D change.
  - `plans/follow-ups/shared-component-counterpart-map.md`: it changes the
    counterpart map that C reads and B needs at the comparison.
  - `plans/follow-ups/changes-detail-revision-copies.md`: it makes Serve's
    projection cheaper, which B also affects.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same cause, a
    capture that drops views, for the head capture of a build without Changes.
    Its work removes that capture. Cal chose that work on 2026-12-05.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md`: the same
    cause in Serve, a base capture that drops views, in the view comparison.
    Neither item waits for the other.
  - `plans/follow-ups/render-document-span-counts-cache-hits.md`: the timing
    records count render cache hits as `render.document` spans, so the
    measurement of B counts `render.fragment` spans and `render.cache` hits
    instead. Neither item waits for the other.
  - `plans/follow-ups/same-document-skip-comment-names-bytes-only.md`: the
    doc comment of the skip, which B removes with the skip. Neither item
    waits for the other.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: its option C
    adapts the same projection code in `comparison_details.rs`.
  - `plans/follow-ups/terminal-interrupt-names-no-restores.md`: it records
    that a build reads the kept base usage in place of this read, so the
    read does not reach its interrupt rule. Neither item waits for the
    other.
  - `plans/follow-ups/kept-view-charge-misses-new-fields.md`: the charge of
    Serve's kept view comparisons sums named fields by hand, so a field with
    heap on `DocumentComparison` would escape it. B keeps its props off those
    types. Neither item waits for the other.
  - `plans/follow-ups/measurement-workload-proof-count.md`: a rule that each
    measurement shows a count of the changed path. B records the number of
    carried changes for that reason. Neither item waits for the other.
  - `plans/follow-ups/story-recorded-props-value-kinds.md`: the same props key
    comparison, at `projection_inputs.rs:77-82`, decides each input change.
    Its fix changes which props keys differ, and B moves that comparison into
    the view comparison. Neither item waits for the other.
  - `plans/follow-ups/capture-summary-charge-skips-block-rounding.md`: its fix
    adds an import to `crates/mokly-compare/src/capture_weight.rs`, which
    moves the bound at line 9 that this item cites. That item names this one.
    Neither item waits for the other.
  - `plans/follow-ups/heap-growth-gains-missed-template.md`: the same
    measurement rule. That item applies Cal's memory bars of 2026-12-03 to
    the heap growth factor of the sidecars, and the factor 1.75 fails both
    bars. Neither item waits for the other.
  - `plans/follow-ups/pass-writer-repeats-equality-check.md`: the same skip.
    The static writer saves the base usage only for views whose documents
    differ, by its own equality check, so a disagreement with the skip at
    `projection_inputs.rs:29-31` fails the build with `MissingViewUsage`. B
    here removes the skip and that risk. Neither item waits for the other.
  - `plans/follow-ups/view-pass-progress-and-timings.md`: the same records.
    Its work emits the timing records that Cal chose for the view pass on
    2026-12-04. They put the counts of the pass on a new `output.views` span,
    and `changes.classify` keeps the `counts` record of
    `review.compare-views`. The counters of B here then sit beside those
    records. Neither item waits for the other.
  - [removed-variant-reused-path-affected.md](./removed-variant-reused-path-affected.md):
    the same function, a weak link. Both items change
    `crates/mokly-compare/src/projection_inputs.rs`. That item changes the
    merged metadata map that gives the titles and the variant path of an
    input change, at `projection_inputs.rs:84-90` and `:93-97`. Option B here
    moves them into the record of carried changes. The branch that lands
    second keeps the fix of the first. Neither item waits for the other.
  - [pass-holds-head-usage-until-closing.md](./pass-holds-head-usage-until-closing.md):
    the same store rule, a weak link. Its option C adds a bounded store of
    head usage beside the 8 MiB base usage bound of
    `docs/protocol/mokly-export.md:142-144`. Option B here changes what that
    base usage store holds. Neither item waits for the other.
  - [removed-component-unproven-empty-lists.md](./removed-component-unproven-empty-lists.md):
    a weak link, the same code. Its options change the usage views that reach
    `affected::collect`, and B here adds a `ComparisonResult` field and
    changes those views. Neither item waits for the other.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): the
    same code. Its **Location** names `BeforeFiles::write`, `close`, and
    `close_empty` of `crates/mokly-static/src/comparison_pass_files.rs:45-114`
    and `Output::append` of `crates/mokly-static/src/comparison_output.rs`.
    These are the functions of the **Location** here whose usage saves B
    changes. The branch that lands second keeps the fix of the first.
    Neither item waits for the other.
  - [consumer-thread-css-analysis.md](./consumer-thread-css-analysis.md): the
    same code. Its **Location** is `Consumer::consume` in
    `crates/mokly-compare/src/comparison_consumer.rs:52-245`, where B here
    computes the input changes. Its option A moves work off the consumer
    thread, and B adds work on it. Neither item waits for the other.
  - [kept-views-skip-identity-interner.md](./kept-views-skip-identity-interner.md):
    the same code. It names `ImmutableView` and its charge in
    `crates/mokly-compare/src/reuse_weight.rs`, and B here keeps the carried
    props off that type and that charge. Neither item waits for the other.
  - [base-only-fallback-copies.md](./base-only-fallback-copies.md),
    [embedded-document-closures.md](./embedded-document-closures.md),
    [css-analysis-span-covers-whole-view.md](./css-analysis-span-covers-whole-view.md)
    and
    [identity-interner-outside-the-memo.md](./identity-interner-outside-the-memo.md):
    weak links, the same functions at other lines:
    `BeforeFiles::write` and `Consumer::consume`, which B here changes.
    Neither side waits for the other.
  - [shown-view-rule-has-two-copies.md](./shown-view-rule-has-two-copies.md):
    a weak link, the same file at other lines: its option D changes the
    comparison flags at `crates/mokly-compare/src/projection_workspace.rs:94-106`,
    and B here removes the base usage that `:116-124` passes on for current
    details.
  - `plans/follow-ups/usage-keeps-the-first-render.md`: the same base usage
    read. Its options A and C run the restore at
    `crates/mokly-server/src/evidence/recovery.rs` after any failed render,
    and B here removes the read that can fail there. Neither item waits for
    the other.
  - `plans/follow-ups/recovery-failure-printed-before-changes-ready.md`: a
    failed read of base usage in that restore is the usual trigger of its
    race. B here removes that read. Neither item waits for the other.
  - `plans/follow-ups/recovery-under-cancelled-changes-drops-lists.md`: its
    option A runs the same projection for a cancelled result, which B here
    makes safer. Neither item waits for the other.
- **Recommendation:** B. It removes the base usage reads of Serve's
  projection for every changed and removed view. In builds, the usage store
  then keeps only the usage of removed views and of views past the cap. The
  comparison already holds both usages.
- **Action:** fix after merge, apply B, because the performance orchestrator
  (the agent session that runs the official performance checks and merges
  for Cal) chose it on 2026-12-03, under Cal's delegation of the Conductive
  build-time work of 2026-12-01, as a follow-up of the same-document skip.
