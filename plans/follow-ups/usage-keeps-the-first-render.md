# Serve usage keeps the first render

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, review round 2,
  the wider fix of finding 8, and the problem outside the scope that the
  check of that finding found.
- **Location:**
  - `crates/mokly-server/src/backend_render.rs:126-157`,
    `Renders::settled_usage`. Line 143, `Some(old) => return old`, keeps the
    usage of an earlier render. Lines 131-136 replace it on a probe refusal,
    and lines 137-142 on a good render after a probe refusal of a host
    origin.
  - `crates/mokly-server/src/backend_render.rs:30-91`, `RenderSlot`, the
    record of one route, and `UsageSource`, the source of its usage: the
    first completion, a probe refusal, or a probe recovery.
    `RenderSlot::probe_usage` at lines 74-78 returns no usage for the first
    completion.
  - `crates/mokly-server/src/backend.rs:164-170`,
    `GraphDocuments::probe_usage`, which returns `None` without a host
    origin.
  - `crates/mokly-server/src/application_evidence.rs:73-78`,
    `CompletionQueue::completed`, and
    `crates/mokly-server/src/shared_publication.rs:41-52`, in
    `completed_many`, which skip a route that the publication already
    records as complete unless it has probe usage.
  - `crates/mokly-server/src/evidence.rs:77-100`, `complete`, which
    publishes a complete route again only for probe usage that differs from
    the published usage, and `:103-105`, which sets the `probe_update` flag
    that `update_workspaces` reads.
  - `crates/mokly-server/src/evidence/workspace.rs:18-40`,
    `update_workspaces`, which builds the consumer lists only while every
    view is `ready`, at lines 24-28, and withdraws published lists only for
    a probe update.
  - `crates/mokly-server/src/replacement.rs:20-67`, `reuse_usage`, which
    reuses published `ready` usage for an equal document key at line 51.
  - `crates/mokly-server/src/background.rs:115-117`, where the background
    pass skips a route that the publication records as complete.
  - `crates/mokly-server/src/build_state.rs:64-90`, `project`, which lists
    a route as failed from its newest render, and skips a pending route that
    the publication records as complete at line 69.
  - `crates/mokly-server/tests/http/host_verdict_tests.rs`, the tests of the
    hosted probe verdict.
  - `docs/protocol/mokly-on-demand.md:15-32`, section "Startup And
    Completeness", `docs/protocol/mokly-serve-build-state.md:104-122`,
    section "Views", `docs/protocol/mokly-live-evidence.md:27-32`, section
    "Revisions and publication", `docs/protocol/mokly-live-evidence.md:92-93`,
    section "Workspace evidence", and
    `docs/protocol/mokly-shell-delivery.md:143-145` and `:174-175`, section
    "Entry Detail".
- **Reason:** Each option changes or fixes the usage that Serve publishes
  without a host origin, and Cal decides each change of existing Serve
  output.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Usage:** the per-view record in an entry detail that says which
    components a view uses. It is `pending` before a render, `ready` after a
    good render, and `unavailable` after a failed render. The Browse shell
    reads it.
  - **Consumer lists:** the `usedBy` and `affected` lists, the Used by panel
    of the shell, in the workspace of a detail. Serve publishes them only
    while every view of the catalogue has `ready` usage.
  - **Completion:** the publication of the usage of one view. The snapshot
    of each publication records the completed routes.
  - **Rebuild reuse:** after a rebuild, Serve keeps the published `ready`
    usage of a view whose document key did not change, so it does not render
    that view again in the background pass.
  - **Build state:** the answer of `/mokly-viewer/build.json`. It lists the
    views whose first render has not ended and the views whose newest render
    failed.
  - **Host origin:** the one origin of a host page that may read, frame, and
    call Serve. With a host origin, Serve checks each document for the frame
    probe, and a refusal is a failed render.
- **Background:**
  - Each route of a Serve generation has one record. The first render that
    ends fills its usage: the document's usage after a good render, or
    `unavailable` after a failure. A later render keeps that usage. The
    record also keeps the newest render result, which the build state shows.
  - On 2026-12-10 Cal chose that, with a host origin, a frame probe refusal
    is a failed render with `unavailable` usage, and that Serve publishes
    it. The same day the branch above made the newest probe verdict replace
    the usage in both directions. A refusal writes `unavailable` usage, also
    after `ready` usage. A good render after a refusal writes the document's
    usage again. Serve then publishes the route again, withdraws every
    consumer list when a view leaves `ready`, and gives the lists back when
    every view is `ready` again. A rebuild reuses only published `ready`
    usage, so it does not reuse a refused view.
  - That rule covers only the probe verdict. A graph render failure, such as
    a render deadline or a sidecar error, keeps the first-completion rule,
    with and without a host origin.
  - The protocol pages state parts of the rule of today:
    - `docs/protocol/mokly-on-demand.md:16-17` says that usage is `ready`
      after a render and `unavailable` when its render failed. It does not
      say which render, outside the probe verdict.
    - `docs/protocol/mokly-shell-delivery.md:143-145` says that in Serve a
      view's usage is `pending` until its first render completes.
    - `docs/protocol/mokly-live-evidence.md:29-32` says that after a
      rebuild, a later completion of reused `ready` usage publishes no
      revision, unless a probe verdict of a host origin changes the usage.
      So the second case below is the documented rule. It still disagrees
      with the build state and with what Serve delivers.
    - `docs/protocol/mokly-live-evidence.md:92-93` says: "One unavailable
      view keeps every Used by list unavailable until the next render
      generation." This states the first case below as a requirement on
      `origin/main`. So options A and C, which give the lists back in the
      same generation, change that requirement and update that page.
    - `docs/protocol/mokly-shell-delivery.md:174-175` says that a detail
      omits its consumer lists until every input of the lists is proven, and
      that pending or unavailable consumer usage cannot prove a list.
- **Problem:** Outside the hosted probe verdict, the usage of a route keeps
  its first completion, while the build state shows the newest render. Two
  cases follow from the code:
  - A failed first render that is not a probe refusal, such as a render
    deadline in the background pass, keeps `unavailable` usage after a later
    good render. This holds without a host origin, and with a host origin
    for a graph failure. Line 143 of `backend_render.rs` returns the old usage, and the
    publisher skips the completed route. The document answers 200, and the
    build state drops the view from `failedViews`. But every consumer list
    stays hidden until the next rebuild.
  - A rebuild that reused `ready` usage keeps it published after a later
    failed render. The new record of the route is empty, so the failure
    fills it with `unavailable` usage from the first completion. The
    publisher skips the route, because the publication records it as
    complete. The detail still shows `ready` while the document answers
    500, and the build state lists the view as failed. The next rebuild
    reuses the published `ready` usage again, and the background pass skips
    the reused view. So the build state then lists the view as neither
    pending nor failed until a request renders it.
- **Impact if no action:** After a transient render failure, the Used by
  panel of every component stays empty until the next rebuild. After a
  failure of a reused view, a reader of the detail and of the build state
  after the next rebuild sees a view as `ready` that does not render.
- **Root question:** When two renders of one route give different results,
  which render do the published usage, the rebuild reuse, and the build
  state follow, so that all three agree with what Serve delivers?
- **Options:**
  - **A.** Follow the newest settled render for every result kind. Keep one
    record per route for the newest settled render, with its usage, for a
    good render and for every failure. The publisher publishes a route again
    when its usage differs from the published usage, also without a host
    origin, and withdraws or restores the consumer lists as the probe update
    does today. Rebuild reuse takes only views whose newest render gave
    `ready` usage. Update the usage rules on the on-demand, build state,
    live evidence, and shell delivery pages, also the duration at
    `docs/protocol/mokly-live-evidence.md:92-93`. The shell delivery page is at
    the cap of 250 lines, so its change must keep the length. Cost: a transient failure withdraws every consumer
    list for one publication, and a good render gives them back. Effort:
    Medium.
  - **B.** Keep the rule of today, and state it on the on-demand, build
    state, and shell delivery pages: outside the probe verdict of a host origin, the usage of a
    view follows its first render in the generation, and the build state
    follows its newest render. Serve output does not change. Effort: Small.
  - **C.** Follow only a later good render. A good render after a failure
    replaces `unavailable` usage and restores the consumer lists, as a probe
    recovery does. A later graph failure keeps published `ready` usage,
    because such a failure is often transient. Rebuild reuse stays as
    today. This fixes the first case, not the second. It changes the
    duration at `docs/protocol/mokly-live-evidence.md:92-93`. Effort:
    Medium.
- **Left out:** A rule that withdraws only the lists of the components that
  the failed view used. An `unavailable` view could use any component, so no
  list is proven while one view is `unavailable`, under
  `docs/protocol/mokly-shell-delivery.md:174-175`. The code builds the lists
  only while every view is `ready`, at `evidence/workspace.rs:24-28`.
- **Wider fix:** A. One rule for every result kind keeps the published
  usage, the rebuild reuse, and the build state on the same render.
- **Previous examples:** The same branch fixed this class for the hosted
  probe verdict on 2026-12-10, in `Renders::settled_usage` and
  `crates/mokly-server/src/evidence/workspace.rs`.
- **Related:**
  - `plans/follow-ups/serve-head-reads-base-renders.md`: the same cause for
    the hosted case. Two renders of one document key can differ when Serve
    reads a base render under the head key. Neither item waits for the
    other.
  - `plans/follow-ups/hosted-document-checks-probe-twice.md`: the same code,
    `Renders::settle`. The change that lands second keeps one probe check
    for each settled render.
  - `plans/follow-ups/same-route-waits-hold-workers.md`: the same record. It
    says that `Renders::settle` is the only writer of the usage of a route
    and must stay under the gate of the route. Option A here changes that
    record, so the change that lands second keeps that rule.
  - `plans/follow-ups/rebuild-restores-refused-usage.md`: the same cause.
    A rebuild can install reused `ready` usage that the replaced catalogue
    refused. Its option E makes rebuild reuse read the newest probe verdict,
    which option A here widens to every result kind. The change that lands
    second keeps both rules.
  - `plans/follow-ups/disconnected-request-loses-probe-verdict.md`: the same
    cause. The request handler, not the writer of the record, sends the
    completion notice. Its option D sends the notice from
    `Renders::settle`. Option A here lets every render change usage, so
    that fix must not add a host-origin condition of its own.
  - `plans/follow-ups/probe-recovery-publishes-incomplete-comparison.md`:
    the same code. Options A and C here run the restore of the consumer
    lists after any failed render, also without a host origin. That item
    gives the restore its failure rule while Changes is ready, so the fix
    here keeps that rule.
  - `plans/follow-ups/probe-recovery-pages-disagree.md`: the same cause.
    That item moves the duration at
    `docs/protocol/mokly-live-evidence.md:92-93` into the usage rules of the
    on-demand page. When it lands first, options A and C here edit only that
    usage rule.
  - `plans/follow-ups/server-readme-passes-300-lines.md`: the same text. Its
    option C moves the settlement rules of `Renders::settled_usage` from the
    server README into the doc comments of `backend_render.rs`. Option A or
    C here then updates those doc comments, not the README.
  - `plans/follow-ups/serve-pass-rereads-unchanged-pages.md`: a weak link.
    The same skip of completed routes at `background.rs:115` and in
    `completed_many`. Neither item waits for the other.
- **Recommendation:** A. It extends the rule that the hosted probe verdict
  already uses to every failure, so the usage, the reuse, and the build
  state always agree with what Serve delivers.
- **Action:** decide after merge, because the change alters the usage that
  Serve publishes without a host origin, and the user decides each change
  of existing Serve output.
