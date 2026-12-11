# A rebuild misses a verdict after its install

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, pull request
  #813, review round 3, the wider fix D of finding 12. Fix round 3 applied
  option E of that finding, and this item keeps the rest.
- **Location:**
  - `crates/mokly-server/src/replacement.rs:20-69`, `reuse_usage`. Lines
    47-55 copy published `ready` usage for an equal document key and mark the
    route complete. Line 52 skips a route whose render record in the
    replaced generation holds a probe refusal.
  - `crates/mokly-server/src/snapshot.rs:74`, `Snapshot::install_rebuild`,
    which checks the reused routes for a probe refusal again, under the probe
    record lock, before it installs the candidate.
  - `crates/mokly-cli/src/serve_rebuild_action.rs:140-195`, the rebuild:
    line 140 reads the current publication as its predecessor, line 161 tries
    the install, and lines 174-188 project the candidate again after
    `RebuildInstall::RefusedReuse`.
  - `crates/mokly-cli/src/serve_state.rs:92-103`, which builds a new
    `GraphDocuments`, with empty render records, for each new catalogue.
  - `crates/mokly-server/src/backend.rs:94`, the `slots` of
    `GraphDocuments`, one `RenderSlot` for each route of a generation.
  - `crates/mokly-server/src/backend_render.rs:33`, `RenderSlot`, and
    `:122-149`, `Renders::settle`, the only writer of the record of a route.
    Line 144 records a probe usage change in the `ProbeCompletions` of its own
    backend.
  - `crates/mokly-server/src/shared_publication.rs:35-47`,
    `completed_probes`, which takes the probe completions of the current
    backend only, and `:140`, where `publish_usage` drops an origin whose
    documents are not current.
  - `crates/mokly-server/src/application_evidence.rs:82`, the generation
    filter of a completion notice of a request.
  - `crates/mokly-server/src/background.rs:115`, where the background pass
    skips a route that the publication records as complete.
  - `crates/mokly-server/src/build_state.rs:69`, where the build state skips
    a pending route that the publication records as complete.
  - `crates/mokly-server/tests/http/host_rebuild_tests.rs`, the tests of a
    refusal before the install, and
    `crates/mokly-cli/src/_tests_/serve_rebuild_probe_tests.rs:24`,
    `rebuild_reprojects_when_a_reused_view_is_refused_during_projection`,
    the test of the second projection.
  - `crates/mokly-server/README.md:56-58`, which states the reuse rule.
  - `docs/protocol/mokly-serve-build-state.md:104-121`, section "Views", and
    `docs/protocol/mokly-serve-host.md:139-140`.
- **Reason:** The fix is Large and reaches the composition of each new
  catalogue in the CLI, so it waits until after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Usage:** the per-view record in an entry detail that says which
    components a view uses. It is `pending` before a render, `ready` after a
    good render, and `unavailable` after a failed render.
  - **Host origin:** the one origin of a host page that may read, frame, and
    call Serve. With a host origin, Serve checks each document for the frame
    probe, and a refusal is a failed render.
  - **Candidate:** the replacement catalogue that Serve prepares before it
    makes the result of a rebuild current. The install makes it current.
  - **Rebuild reuse:** a rebuild copies the published `ready` usage of a view
    whose document key did not change. It marks the route complete, so the
    background pass does not render that view again.
  - **Render record:** the record that `RenderSlot` keeps for one route of a
    generation: the usage, the source of that usage, and the newest render
    result. Each catalogue generation has its own slots.
  - **Build state:** the answer of `/mokly-viewer/build.json`. It lists the
    pending views and the views whose newest render failed.
  - **Changes:** Serve's comparison of the current catalogue with a Git base
    commit. Serve classifies it in the background after the usage pass.
- **Background:**
  - On 2026-12-10 Cal, the project owner, decided this rule for hosted Serve. One settle
    function is the only writer of the usage and the render result. With a
    host origin, it checks the probe first. A refusal writes `unavailable`
    usage and the failure. Cal also asked that a background pass, a document
    request, an element map request, and a rebuild that reuses a view each
    give one result for a refused hosted view. Serve has no element map
    request since 2026-12-11, when the frame's element layers replaced the
    element maps.
  - The usage of a route follows its newest probe verdict. A refusal after
    `ready` writes `unavailable`, and `Renders::settle` records the route and
    wakes the completion queue, which publishes it again.
  - On 2026-12-10 Cal chose a narrower fix for the rebuild, and fix round 3
    of the branch above built it. Rebuild reuse reads the
    render record of the replaced generation. It skips a route whose record
    holds a probe refusal, also while the published usage is still `ready`.
    The rebuild checks again before the install. When a reused route then
    holds a refusal, it projects the candidate again. Every other revision
    race keeps the restamp of the same candidate, which the test
    `serving_is_polled_during_projection_and_a_revision_race_does_not_recreate_it`
    at `crates/mokly-cli/src/_tests_/serve_rebuild_tests.rs:124` requires.
  - Cal kept the wider fix, option A here, which shares the render record
    across the rebuild, for after the merge.
  - `docs/protocol/mokly-serve-build-state.md:104-121` says that a reused
    `ready` view is not pending after a rebuild, unless its newest probe
    verdict is a refusal when Serve prepares the new catalogue or when the new
    catalogue replaces the old one.
    `docs/protocol/mokly-serve-host.md:139-140` says that no usage or build
    state shows a view that does not load as rendered.
- **Problem:** A request can still render a view of the replaced catalogue
  after the install, for example a request that the old generation admitted
  before the install. When that render gets a probe refusal, the refusal
  stays in the render record of the replaced generation.
  `completed_probes` reads only the probe completions of the current backend,
  and `publish_usage` drops an origin whose documents are not current. The
  new catalogue starts with an empty record for the route and keeps the
  reused `ready` usage marked complete. The background pass skips the view
  at `background.rs:115`, and the build state at `build_state.rs:69` lists it
  as neither pending nor failed.
- **Screenshot:** None, because the review read the race at the code and
  ran no browser. On screen, the Usage tab of a component lists the refused
  view under Used by after the rebuild.
- **Impact if no action:** The published details and the build state show a
  refused view as rendered until a request renders it again in the new
  catalogue. This breaks the decision of 2026-12-10 for a rebuild that
  reuses a view, in a narrow timing.
- **Root question:** How does a view that a rebuild reuses get a probe
  verdict that the replaced catalogue records after the install?
- **Options:**
  - **A.** Share the render record of each reused view across the rebuild.
    - With a host origin, the new `GraphDocuments` takes the `RenderSlot` of
      the replaced generation for each route whose `ready` usage it reuses.
      Reuse requires that record to hold `ready` usage. `Renders::settle`
      stays the only writer.
    - The build state then shows a refusal from either generation at once.
      The publication at the end of the next background pass publishes it.
      The completion queue publishes a later notice of the replaced
      generation when the current publication shares that record.
    - Cost and risk: a record and its render gate outlive their generation.
      A background result of a replaced pass must stay discarded, as the test
      `replacement_discards_an_old_completion_and_only_publishes_new_evidence`
      at `crates/mokly-server/src/_tests_/overlap/lifecycle_tests.rs:95`
      requires. The build state page needs one sentence. The change reaches
      `crates/mokly-cli/src/serve_state.rs`, `backend.rs`, `replacement.rs`,
      `snapshot.rs`, `probe_completion.rs`, and `shared_publication.rs`, and
      the reuse rule of `crates/mokly-server/README.md:56-58`. It
      needs one test of a refusal that the replaced generation records after
      the install.
    - Effort: Large.
  - **B.** With a host origin, check each reused view in the next background
    pass. The pass looks up the cached document of each reused route, with no
    render on a miss, and settles it through `Renders::settle`. The
    publication at the end of the pass then publishes a refusal. B also
    catches a refused document that only the cache holds, such as a base
    render under the head key. Cost: one cache lookup and one probe check for
    each reused view after each hosted rebuild, and Changes waits for the
    longer pass. After a cache miss, or after a refusal that comes after the
    pass, the stale usage stays until a request. Effort: Medium.
- **Left out:**
  - Turning off hosted reuse. It breaks the rule that a reused `ready` view
    is not pending after a rebuild, at
    `docs/protocol/mokly-serve-build-state.md:104-121`. It also renders every
    unchanged view again.
  - A sentence on the build state page that accepts the window. It fails the
    decision of 2026-12-10, which asks that a rebuild that reuses a view give
    one result for a refused hosted view.
  - A check of the old records in the build state route only. It leaves the
    details and the Used by lists at `ready`.
- **Wider fix:** A. Both generations then share one record, so no timing can
  separate the reused usage from its verdict.
- **Previous examples:**
  - The restamp loop and its race test came with `d935e6a66`, pull request
    #199.
  - The tests `an_unpublished_hosted_refusal_invalidates_reuse_and_the_next_pass_renders`
    and `a_hosted_refusal_published_during_rebuild_requires_a_new_projection`
    in `host_rebuild_tests.rs` cover the two timings before the install.
  - `plans/follow-ups/usage-keeps-the-first-render.md`, second case: a
    reused `ready` usage stays published after a later failed render without
    a host origin.
- **Related:**
  - `plans/follow-ups/usage-keeps-the-first-render.md`: the same cause. Its
    option A makes rebuild reuse take only views whose newest render gave
    `ready` usage, for every result kind. The change that lands second keeps
    both rules.
  - `plans/follow-ups/same-route-waits-hold-workers.md`: the same record. It
    says that `Renders::settle` is the only writer of the usage of a route
    under the gate of the route. Option A here lets that record and its gate
    outlive their generation, so it keeps that rule.
  - `plans/follow-ups/hosted-document-checks-probe-twice.md`: the same code.
    It changes how `Renders::settle` checks the probe. The change that lands
    second keeps one probe check for each settled render and the reuse rule
    here.
  - `plans/follow-ups/rebuild-rehashes-unchanged-resources.md`: the same
    kind of fix. Its options keep records of the replaced generation across a
    rebuild, as option A here keeps the render record. Neither item waits
    for the other.
  - `plans/follow-ups/serve-pass-rereads-unchanged-pages.md`: a weak link.
    The same skip of complete routes at `background.rs:115` keeps the stale
    view out of the next pass here. Neither item waits for the other.
  - `plans/follow-ups/serve-head-reads-base-renders.md`: a weak link. Option
    B here also catches a refused base render under the head key. Neither
    item waits for the other.
- **Recommendation:** A. It shares one record between the generations, so a
  verdict at any time reaches the reused view, and `Renders::settle` stays
  the only writer.
- **Action:** fix after merge, apply A, because Cal kept this wider fix for
  after the merge on 2026-12-10 and it is Large.
