# A rebuild can restore refused usage

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, pull request
  #813, review round 3, finding 12, with the new options and the new problem
  that the check of that finding found.
- **Location:**
  - `crates/mokly-cli/src/serve_rebuild_action.rs:139`, where a rebuild reads
    the current publication as its predecessor, and `:143-147`, where it
    projects the candidate from that predecessor.
  - `crates/mokly-cli/src/serve_rebuild_action.rs:159-174`, the install loop.
    After a revision conflict, lines 167-173 restamp the same candidate and
    do not project it again.
  - `crates/mokly-server/src/snapshot.rs:62`, `Snapshot::at_revision`, which
    stamps a candidate with a new revision. Separately, `Projector::project`
    calls `reuse_usage` at `snapshot.rs:165`.
  - `crates/mokly-server/src/replacement.rs:20-68`, `reuse_usage`. Lines
    44-55 copy published `ready` usage for an equal document key and mark the
    route complete.
  - `crates/mokly-server/src/application_evidence.rs:73` and
    `crates/mokly-server/src/shared_publication.rs:35`, the generation filter
    of the completion queue and of `completed_many`.
  - `crates/mokly-server/src/backend.rs:164-170`,
    `GraphDocuments::probe_usage`, and
    `crates/mokly-server/src/backend_render.rs:74-78`,
    `RenderSlot::probe_usage`, which read the probe usage of a record.
  - `crates/mokly-server/src/background.rs:115`, where the background pass
    skips a route that the publication records as complete.
  - `crates/mokly-server/src/build_state.rs:69`, where the build state skips
    a pending route that the publication records as complete.
  - `crates/mokly-server/src/backend_render.rs:30`, `RenderSlot`, and
    `:106-124`, `Renders::settle`, the only writer of the record of a route.
  - `crates/mokly-server/src/backend.rs:85`, the `slots` of `GraphDocuments`.
  - `crates/mokly-cli/src/serve_state.rs`, which builds the state of each
    new catalogue.
  - `crates/mokly-server/tests/http/host_verdict_tests.rs:124`, the test of a
    rebuild that starts after a refusal.
  - `docs/protocol/mokly-serve-build-state.md:106-115`, section "Views".
- **Reason:** This review ran after the second fix round, and the finding is
  not critical, so it waits until after the merge.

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
    makes the result of a rebuild current.
  - **Rebuild reuse:** a rebuild copies the published `ready` usage of a view
    whose document key did not change. It marks the route complete, so the
    background pass does not render that view again.
  - **Render record:** the record that `RenderSlot` keeps for one route of a
    generation: the usage, the source of that usage, and the newest render
    result. Each catalogue generation has its own slots.
  - **Generation filter:** the check that drops a completion notice of a
    replaced catalogue. The completion queue compares the generation, at
    `application_evidence.rs:73`. `completed_many` compares the documents of
    the generation, at `shared_publication.rs:35`.
  - **Build state:** the answer of `/mokly-viewer/build.json`. It lists the
    pending views and the views whose newest render failed.
- **Background:**
  - On 2026-12-10 Cal decided this rule for hosted Serve. One settle
    function is the only writer of the usage and the render result. With a
    host origin, it checks the probe first. A refusal writes `unavailable`
    usage and the failure. So hosted Serve publishes `unavailable` in place
    of `ready`, and prints the error when the background pass reaches the
    view. Cal also asked that a background pass, a document request, an
    element map request, and a rebuild that reuses a view each give one
    result for a refused hosted view.
  - The same day, the branch above made the usage of a route follow its
    newest probe verdict. A refusal after `ready` writes `unavailable`, and
    Serve publishes the route again. Rebuild reuse reads only the published
    usage, so it does not reuse a refusal that Serve already published.
  - A rebuild reads the current publication at `serve_rebuild_action.rs:139`
    and projects the candidate from it. When the revision changed meanwhile,
    the install fails. The loop at lines 159-174 then stamps the same
    candidate with the next revision and tries again. It does not project the
    candidate again. The test at
    `crates/mokly-cli/src/_tests_/serve_rebuild_tests.rs:70` requires this
    restamp for an ordinary revision race.
  - The new generation starts with an empty render record for each route.
  - `docs/protocol/mokly-serve-host.md:139-140` says that no usage or build
    state shows a view that does not load as rendered.
    `docs/protocol/mokly-serve-build-state.md:106-109` says that a reused
    `ready` view is not pending after a rebuild.
- **Problem:** A rebuild can install reused `ready` usage for a view that the
  replaced catalogue refused. Three timings lead to it:
  - A refusal is published between the projection and the install. The
    refusal raises the revision, so the first install fails. The restamp then
    installs the candidate with its stale `ready` usage.
  - A refusal is recorded but not yet published when the rebuild reads the
    predecessor. The request handler queues the notice only after the render
    returns, at `crates/mokly-server/src/generated_routes.rs:60` and `:88`,
    and the queue publishes later on a blocking thread.
  - A refusal is recorded before the install and published after it, or
    recorded after the install. The generation filter at
    `application_evidence.rs:73` and `shared_publication.rs:35` then drops
    the notice, because the generation is no longer current.

  In each case the new catalogue marks the route complete with `ready`
  usage. The background pass skips the view at `background.rs:115`, and the
  build state at `build_state.rs:69` lists it as neither pending nor failed.

- **Screenshot:** None, because the review read the race at the code and
  ran no browser. On screen, the Usage tab of a component lists the refused
  view again under Used by after the rebuild.
- **Impact if no action:** The published details and the build state show a
  refused view as rendered until a request renders it again. This breaks
  the decision of 2026-12-10 for a rebuild that reuses a view.
- **Root question:** How does a view that a rebuild reuses get the newest
  probe verdict of its document, also when the replaced catalogue records
  that verdict after the rebuild reads the usage?
- **Options:**
  - **A.** Project the candidate again from the current publication after a
    hosted revision conflict. Reuse the prepared sources. This misses a
    refusal that is recorded but not yet published at the install. Effort:
    Small.
  - **B.** Make the projection and the install of a replacement share an
    explicit predecessor. Compute the reused details and the completion
    records again when that predecessor changes. B compares publications, so
    it misses a refusal that is recorded but not yet published. Effort:
    Medium.
  - **C.** Serialize hosted usage reuse and the install with the completion
    publication. This can delay a completion while Serve projects the
    details of the candidate. It also misses a refusal that is recorded but
    not yet published. Effort: Medium.
  - **D.** Share the render record of each reused view across the rebuild.
    - With a host origin, the new `GraphDocuments` takes the `RenderSlot` of
      the replaced generation for each route whose `ready` usage it reuses.
      Reuse requires that record to hold `ready` usage. `Renders::settle`
      stays the only writer.
    - The build state then shows a refusal from either generation at once.
      The publication at the end of the next background pass publishes it.
      The completion queue publishes a later notice of the replaced
      generation when the current publication shares that record.
    - Cost and risk: a record and its render gate outlive their generation.
      A background result of a replaced pass must stay discarded, as
      `crates/mokly-server/src/_tests_/overlap/lifecycle_tests.rs:95`
      requires. The build state page needs one sentence. The change reaches
      `crates/mokly-cli/src/serve_state.rs`, `backend.rs`, `replacement.rs`,
      `application_evidence.rs`, and `shared_publication.rs`. It needs one
      test for each timing.
    - Effort: Large.
  - **E.** Make rebuild reuse read the render record of the replaced
    generation.
    - At the projection, `reuse_usage` skips a route whose record holds a
      probe refusal, also while its published usage is still `ready`.
      `Documents::probe_usage` already reads that record without a wait. It
      gives a value only with a host origin, and only after a refusal or a
      recovery.
    - Before each install attempt, the rebuild reads those records again for
      the reused routes. When one record holds a refusal, the rebuild
      projects the candidate again. Every other revision race keeps the
      restamp.
    - Cost: one record read for each reused route at the projection and
      before each install attempt. A refusal that is recorded after the
      install still needs D. The rule at
      `docs/protocol/mokly-serve-build-state.md:106-109` gets one clause,
      under the decision of 2026-12-10.
    - Tests: one refusal that is recorded but not published before the
      install, and one refusal that is published between the projection and
      the install. Each test checks that the next background pass renders
      the view.
    - Effort: Medium.
  - **F.** With a host origin, check each reused view in the next background
    pass.
    - The pass looks up the cached document of each reused route, with no
      render on a miss, and settles it through `Renders::settle`. The
      publication at the end of the pass then publishes a refusal.
    - F also catches a refused document that only the cache holds, such as a
      base render under the head key.
    - Cost: one cache lookup and one probe check for each reused view after
      each hosted rebuild, and Changes waits for the longer pass. After a
      cache miss, or after a refusal that comes after the pass, the stale
      usage stays until a request.
    - Effort: Medium.
- **Left out:**
  - Turning off hosted reuse. It breaks the rule that a reused `ready` view
    is not pending after a rebuild, at
    `docs/protocol/mokly-serve-build-state.md:106-109`. It also renders every
    unchanged view again.
  - A sentence on the build state page that accepts the window. It fails the
    decision of 2026-12-10, which asks that a rebuild that reuses a view give
    one result for a refused hosted view.
  - A check of the old records in the build state route only. It leaves the
    details and the Used by lists at `ready`.
- **Wider fix:** D. Both generations then share one record, so no timing can
  separate the reused usage from its verdict. D also covers the third timing
  of the problem, which E leaves open, and it serves
  `plans/follow-ups/disconnected-request-loses-probe-verdict.md`. D is Large
  and reaches files outside the change that found this item, so apply E
  first and D after it, from this item.
- **Previous examples:**
  - The restamp loop and its race test came with `d935e6a66`, pull request
    #199. The review first named `cb8067bb2`, but that commit changed the
    completion publication, not the restamp.
  - The test at `crates/mokly-server/tests/http/host_verdict_tests.rs:124`
    covers only a rebuild that starts after the refusal is published.
  - `plans/follow-ups/usage-keeps-the-first-render.md`, second case: a
    reused `ready` usage stays published after a later failed render without
    a host origin.
- **Related:**
  - `plans/follow-ups/disconnected-request-loses-probe-verdict.md`: the same
    class and a shared wider fix. In both items a refusal is recorded but
    does not reach the current publication. Option D here fixes both when
    `Renders::settle` sends the notice itself. Both fixes change
    `CompletionQueue::completed`, so the change that lands second keeps both
    rules. After a lost verdict there, an unchanged rebuild here reuses the
    stale `ready` usage.
  - `plans/follow-ups/usage-keeps-the-first-render.md`: the same cause. Its
    option A makes rebuild reuse take only views whose newest render gave
    `ready` usage, which E applies for the probe verdict. The change that
    lands second keeps both rules.
  - `plans/follow-ups/same-route-waits-hold-workers.md`: the same record. It
    says that `Renders::settle` is the only writer of the usage of a route
    under the gate of the route. Option D here lets that record and its gate
    outlive their generation, so it keeps that rule.
  - `plans/follow-ups/hosted-document-checks-probe-twice.md`: the same code.
    It changes how `Renders::settle` checks the probe, and the tests of both
    items are in `host_verdict_tests.rs`. The change that lands second keeps
    one probe check for each settled render and the reuse rule here.
  - `plans/follow-ups/serve-head-reads-base-renders.md`: a weak link. Option
    F here also catches a refused base render under the head key. Neither
    item waits for the other.
  - `plans/follow-ups/server-readme-passes-300-lines.md`: the same file. A
    fix here changes the reuse sentence at `crates/mokly-server/README.md:53-54`.
    The change that lands second keeps that README at 300 lines or fewer.
- **Recommendation:** E. It closes both timings that end at the install with
  one record read for each reused route, and it keeps the restamp for
  ordinary races. D best protects the codebase, because it also covers a
  refusal that is recorded after the install.
- **Action:** fix after merge, apply E, and then the wider fix D, because
  this review ran after the second fix round and the finding is not critical.
