# Serve usage keeps the first render

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, review round 2,
  the wider fix of finding 8, and the problem outside the scope that the
  check of that finding found.
- **Location:**
  - `crates/mokly-server/src/backend_render.rs:154-185`,
    `Renders::settled_usage`. Line 171, `Some(old) => return old`, keeps the
    usage of an earlier render. Lines 159-164 replace it on a probe refusal,
    and lines 166-170 on a good render after a probe refusal of a host
    origin.
  - `crates/mokly-server/src/backend_render.rs:122-149`, `Renders::settle`,
    which records a probe usage change and wakes the completion queue at
    lines 143-144, only for a usage source other than the first completion.
  - `crates/mokly-server/src/backend_render.rs:30-100`, `RenderSlot`, the
    record of one route, and `UsageSource`, the source of its usage: the
    first completion, a probe refusal, or a probe recovery.
    `RenderSlot::probe_usage` at lines 77-81 returns no usage for the first
    completion.
  - `crates/mokly-server/src/backend.rs:162-168`,
    `GraphDocuments::probe_usage`, which returns `None` without a host
    origin.
  - `crates/mokly-server/src/application_evidence.rs:70-98`,
    `CompletionQueue::completed`, which skips a route that the publication
    already records as complete, at line 83.
    `crates/mokly-server/src/shared_publication.rs:35-47`,
    `completed_probes`, publishes the probe changes of complete routes.
    Lines 150-152, in `publish_usage`, skip a complete route that has no
    probe usage.
  - `crates/mokly-server/src/evidence.rs:101-186`, `project`, which
    publishes a complete route again only for probe usage that differs from
    the published usage. Lines 127-129 set the `probe_update` flag. Lines
    144-154 build the consumer lists only while every view is `ready`, and
    withdraw published lists only for a probe update.
  - `crates/mokly-server/src/evidence/workspace.rs:34-55`,
    `update_workspaces`, which builds the plain consumer lists while Changes
    is not ready, and `crates/mokly-server/src/evidence/recovery.rs`, which
    restores them through the Changes projection while Changes is ready.
  - `crates/mokly-server/src/replacement.rs:20-69`, `reuse_usage`, which
    reuses published `ready` usage for an equal document key at lines 47-55,
    unless the replaced generation records a probe refusal for the route.
  - `crates/mokly-server/src/background.rs:115-117`, where the background
    pass skips a route that the publication records as complete.
  - `crates/mokly-server/src/build_state.rs:64-93`, `project`, which lists
    a route as failed from its newest render, and skips a pending route that
    the publication records as complete at line 69.
  - `crates/mokly-server/tests/http/host_verdict_tests.rs`, the tests of the
    hosted probe verdict.
  - `docs/protocol/mokly-on-demand.md:15-32`, section "Startup And
    Completeness", `docs/protocol/mokly-serve-build-state.md:104-132`,
    section "Views", `docs/protocol/mokly-live-evidence.md:27-32`, section
    "Revisions and publication", `docs/protocol/mokly-live-evidence.md:86-108`,
    section "Workspace evidence", and
    `docs/protocol/mokly-shell-delivery.md:142-144` and `:173-174`, section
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
  - **Changes:** Serve's comparison of the current catalogue with a Git base
    commit. While it is ready, the index reports `changesStatus` ready.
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
    usage again. `Renders::settle` then queues the route, and Serve publishes
    it again. Serve withdraws every consumer list when a view leaves `ready`,
    and gives the lists back when every view is `ready` again. While Changes
    is ready, it gives them back through the Changes projection, and a failed
    projection publishes Changes `unavailable` in the same revision. A
    rebuild does not reuse the `ready` usage of a route whose newest probe
    verdict in the replaced catalogue is a refusal.
  - That rule covers only the probe verdict. A graph render failure, such as
    a render deadline or a sidecar error, keeps the first-completion rule,
    with and without a host origin.
  - The settlement rules of `Renders::settled_usage` live in the doc
    comments of `crates/mokly-server/src/backend_render.rs`. The server
    README states the reuse rule at `crates/mokly-server/README.md:56-58`
    and the probe notice at `:124-125`. Option A or C here updates the doc
    comments and those README sentences.
  - `Renders::settle` sends the completion notice of a probe usage change
    itself, at `backend_render.rs:143-144`, only for a usage source other
    than the first completion. The notice reaches the publication only with
    a host origin, because `GraphDocuments::probe_completions` at
    `crates/mokly-server/src/backend.rs:176-178` returns `None` without one.
    Option A here lets every render change usage, so it also removes that
    host-origin condition.
  - The restore of the consumer lists while Changes is ready goes through
    the Changes projection, and a failed projection publishes Changes
    `unavailable`, at `crates/mokly-server/src/evidence/recovery.rs`.
    Options A and C here run that restore after any failed render, also
    without a host origin, so the fix here keeps that failure rule.
  - The protocol pages state parts of the rule of today:
    - `docs/protocol/mokly-on-demand.md:16-17` says that usage is `ready`
      after a render and `unavailable` when its render failed. It does not
      say which render, outside the probe verdict.
    - `docs/protocol/mokly-on-demand.md:18-19` says: "Outside a probe verdict
      of a host origin, `unavailable` usage stays until the next render
      generation." This states the first case below as a requirement. The
      branch above moved it there on 2026-12-10, when Cal chose one home for
      the rule. Before, `origin/main` stated the same duration for the Used
      by lists in section "Workspace evidence" of
      `docs/protocol/mokly-live-evidence.md`. So options A and C, which give
      the usage back in the same generation, change that requirement and
      update that sentence.
    - `docs/protocol/mokly-shell-delivery.md:142-144` says that in Serve a
      view's usage is `pending` until its first render completes.
    - `docs/protocol/mokly-live-evidence.md:29-32` says that after a
      rebuild, a later completion of reused `ready` usage publishes no
      revision, unless a probe verdict of a host origin changes the usage.
      So the second case below is the documented rule. It still disagrees
      with the build state and with what Serve delivers.
    - `docs/protocol/mokly-live-evidence.md:86-108`, section "Workspace
      evidence", says that a detail carries its consumer lists only while
      every input is proven, and that Serve gives them back in the revision
      in which that is true again. It states no duration, so it holds under
      each option here.
    - `docs/protocol/mokly-shell-delivery.md:173-174` says that a detail
      omits its consumer lists until every input of the lists is proven, and
      that pending or unavailable consumer usage cannot prove a list.
- **Problem:** Outside the hosted probe verdict, the usage of a route keeps
  its first completion, while the build state shows the newest render. Two
  cases follow from the code:
  - A failed first render that is not a probe refusal, such as a render
    deadline in the background pass, keeps `unavailable` usage after a later
    good render. This holds without a host origin, and with a host origin
    for a graph failure. Line 171 of `backend_render.rs` returns the old usage, and the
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
    `docs/protocol/mokly-on-demand.md:18-19`. The shell delivery page is at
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
    duration at `docs/protocol/mokly-on-demand.md:18-19`. Effort:
    Medium.
- **Left out:** A rule that withdraws only the lists of the components that
  the failed view used. An `unavailable` view could use any component, so no
  list is proven while one view is `unavailable`, under
  `docs/protocol/mokly-shell-delivery.md:173-174`. The code builds the lists
  only while every view is `ready`, at `evidence.rs:144`.
- **Wider fix:** A. One rule for every result kind keeps the published
  usage, the rebuild reuse, and the build state on the same render.
- **Previous examples:** The same branch fixed this class for the hosted
  probe verdict on 2026-12-10, in `Renders::settled_usage`,
  `crates/mokly-server/src/evidence/workspace.rs`, and
  `crates/mokly-server/src/evidence/recovery.rs`.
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
  - `plans/follow-ups/rebuild-misses-verdict-after-install.md`: the same
    cause. A rebuild keeps reused `ready` usage when the replaced catalogue
    records a refusal after the install. Rebuild reuse already skips a route
    whose newest probe verdict is a refusal, which option A here widens to
    every result kind. The change that lands second keeps both rules.
  - `plans/follow-ups/input-changes-from-view-comparison.md`: the same base
    usage read. Its option B removes the read that can fail in the restore
    at `crates/mokly-server/src/evidence/recovery.rs`. Options A and C here
    run that restore after any failed render. Neither item waits for the
    other.
  - `plans/follow-ups/serve-pass-rereads-unchanged-pages.md`: a weak link.
    The same skip of completed routes at `background.rs:115` and in
    `completed_many`. Neither item waits for the other.
  - `plans/follow-ups/disconnected-render-failure-never-printed.md`: the same
    skip of a settled route by the background pass, and the same host-origin
    condition at `backend.rs:176-178`. Option A here removes that condition
    for the completion notice, and option B there removes it for the
    diagnostics handle. Neither item waits for the other.
  - `plans/follow-ups/recovery-failure-printed-before-changes-ready.md` and
    `plans/follow-ups/recovery-under-cancelled-changes-drops-lists.md`: the
    same restore at `crates/mokly-server/src/evidence/recovery.rs`. Options A
    and C here run it after any failed render, which makes both of their
    races more likely. Neither item waits for the other.
- **Recommendation:** A. It extends the rule that the hosted probe verdict
  already uses to every failure, so the usage, the reuse, and the build
  state always agree with what Serve delivers.
- **Action:** decide after merge, because the change alters the usage that
  Serve publishes without a host origin, and the user decides each change
  of existing Serve output.
