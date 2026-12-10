# Recovery can publish incomplete comparison details

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, pull request
  #813, review round 3, finding 14, with the new options of its check.
- **Location:**
  - `crates/mokly-server/src/evidence/workspace.rs:18-67`,
    `update_workspaces`, and `:69-82`, `comparison_workspace`. Lines 75-80
    log a warning on a projection error and return the plain workspace.
  - `crates/mokly-compare/src/projection_inputs.rs:49-53`, the base usage
    read of a changed view.
  - `crates/mokly-server/src/changes_detail.rs:69-99`, `inputs`, the
    projection of the Changes publication, which publishes nothing when one
    projection fails.
  - `crates/mokly-server/src/changes_execution.rs:81-83`, the cancellation
    guard of `ChangesPass::execute`.
  - `crates/mokly-server/src/evidence.rs:103-105`, the `probe_update` flag.
  - `crates/mokly-model/src/projection_usage.rs:89-103`, the plain
    workspace.
  - `crates/mokly-server/tests/http/host_fixture.rs:107-138`,
    `accepted_comparison`, with no entries at line 130, and
    `crates/mokly-server/tests/http/host_verdict_tests.rs:155-201`, the
    recovery test.
  - `crates/mokly-server/src/changes.rs:148`, the `source` of `Accepted`,
    and `:158`, `changes::project`.
  - `crates/mokly-server/src/changes_execution.rs:91`, the Changes
    `unavailable` outcome of a failed Changes publication.
  - `docs/protocol/mokly-on-demand.md:26-30`, section "Startup And
    Completeness".
- **Reason:** This review ran after the second fix round, and the finding is
  not critical, so it waits until after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Changes:** Serve's comparison of the current catalogue with a Git base
    commit. While it is ready, the index reports `changesStatus` ready.
  - **Workspace:** the part of an entry detail that carries its consumer
    lists, `usedBy` and `affected`, and its comparison fields:
    `comparisonEligible`, `relatedComponents`, and `inputChanges`.
  - **Base usage read:** the read of the usage of a base view at
    `projection_inputs.rs:52`. When Serve no longer has that usage, the read
    renders the base view again.
  - **Host origin:** the one origin of a host page that may read, frame, and
    call Serve. With a host origin, Serve checks each document for the frame
    probe, and a refusal is a failed render.
- **Background:**
  - On 2026-12-10 Cal decided this rule for hosted Serve. One settle
    function is the only writer of the usage and the render result. With a
    host origin, it checks the probe first. A refusal writes `unavailable`
    usage and the failure. So hosted Serve publishes `unavailable` in place
    of `ready`, and prints the error when the background pass reaches the
    view.
  - The same day, the branch above made the usage of a route follow its
    newest probe verdict. A refusal withdraws every consumer list. A later
    render that passes the probe restores the usage, and when every view is
    `ready` again, `update_workspaces` restores the workspaces.
  - `docs/protocol/mokly-on-demand.md:28-30` says that, when Changes is
    ready, the restored lists also carry the comparison fields of its
    accepted result. So the restore projects the comparison fields through
    `WorkspaceProjection`, which reads base usage for a changed view.
  - The Changes publication has its own projection in `changes_detail.rs`.
    It projects every detail before it publishes any, so a failed projection
    publishes nothing. Before the branch above, `complete` did not write
    workspaces while Changes was ready.
- **Problem:** When the base usage read fails during a restore,
  `evidence/workspace.rs:75-80` writes only a `tracing::warn!` and publishes
  the plain workspace. That workspace has `comparisonEligible: false`, an
  empty `affected` list, and no related components or input changes. The
  index still reports Changes as ready.
  - The viewer then shows an empty Affected section, at
    `packages/viewer/src/shell/public_workspace.ts:163-182` and
    `packages/viewer/src/shell/workspace_usage.tsx:57-63`.
  - The recovery test uses an accepted comparison with no entries,
    `entries: Vec::new()` at `host_fixture.rs:130`. So the projection
    returns the plain workspace, and the test passes even when the restore
    always publishes the plain workspace. No test covers a restore with a
    classified entry.
- **Screenshot:** None, because the review read the fallback at the code
  and ran no browser. On screen, Browse after the recovery shows an Affected
  list with no consumer while Changes is ready.
- **Impact if no action:** A reader can take missing comparison evidence as
  proof that a component has no affected consumers.
- **Root question:** While Changes is ready, how does each path that writes
  a workspace publish all of its comparison fields or no workspace, also
  when the projection fails?
- **Options:**
  - **A.** Publish the recovered usage, and use the existing Changes
    `unavailable` outcome, at `changes_execution.rs:91`, when the comparison
    projection fails. Report the
    typed error through the normal reporter. As a separate path, A must copy
    the cancellation guard of `ChangesPass::execute`, or a shutdown can
    report a false Changes failure. Effort: Medium.
  - **B.** Keep workspaces that are not proven absent, and retry their
    comparison projection. This keeps the accepted comparison but adds a
    retry owner. Effort: Medium.
  - **C.** Keep the base inputs that the workspace projection needs with the
    accepted comparison. This avoids another render and needs a storage
    bound. Past the bound, a read and its failure rule stay. Effort: Large.
  - **D.** When the comparison projection of one detail fails, keep that
    workspace absent. Publish the recovered usage and the other restored
    lists in the same revision. Report the typed error through the Serve
    diagnostics. Do not report a read that a shutdown or a replacement
    cancelled. Add one sentence to the on-demand page. D has no retry. Cost:
    until the next Changes publication or rebuild, the detail shows the
    status "Usage is unavailable until the catalogue has been checked."
    while Changes stays ready. One base failure then has two outcomes:
    Changes `unavailable` at a Changes publication, and one absent detail at
    a restore. `completed_many` must also return the error after it
    publishes. Effort: Small.
  - **E.** While Changes is ready, restore the lists only through the
    projection of the Changes publication, `changes::project` with
    `changes_detail`, in the same revision. When that projection fails,
    publish the recovered usage with Changes `unavailable`, as a failed
    Changes publication does. Report the error through the `ChangeSource` of
    the accepted result, as the failed Changes publication does. The
    `source` of `Accepted` is optional, at `changes.rs:148`, and the test
    fixture sets it to `None`. When it is `None`, report the error through
    the Serve diagnostics only, as `changes_execution.rs:107` does for a
    failed publication. Use the cancellation guard at
    `changes_execution.rs:81-83`. After E, `update_workspaces` writes
    workspaces only while Changes is not ready, and `comparison_workspace`
    goes. Cost: a restore publishes the details again through the Changes
    path. One base failure hides all Changes evidence until the next
    classification. Effort: Medium.
  - Every option needs two tests. The first restores under ready Changes
    with a classified entry and checks `comparisonEligible`, `affected`,
    `relatedComponents`, and `inputChanges`. The second restores with a base
    usage read that fails and checks the outcome and the reported error.
- **Left out:**
  - Plain workspaces under ready Changes, the behaviour of today. They show
    missing facts as empty results, and they break
    `docs/protocol/mokly-shell-delivery.md:174-175`.
  - Return the error from `completed_many` and publish nothing. The
    recovered usage then stays `unavailable` while the document answers 200.
  - Skip the restore until the next Changes publication. E restores on
    success and fails safe, so E is better on every point.
  - Publish only the fields that need no base read, with an empty
    `inputChanges`. The detail format has no unknown state for
    `inputChanges`, so the empty list still says that no input changed.
  - Keep the projected fields aside when the lists are withdrawn. No
    projection exists when Changes became ready while the view was refused,
    and this approach still needs a failure rule. C and E cover it.
- **Wider fix:** E. One projection, with its all-or-nothing rule, then
  writes every workspace while Changes is ready, so no second writer can
  publish a workspace without its comparison fields. Option C, which
  removes the base usage read, is option B of
  `plans/follow-ups/input-changes-from-view-comparison.md` and waits there.
- **Previous examples:** None found of a second workspace writer. The
  projection of the Changes publication, `inputs` at
  `changes_detail.rs:69-99`, already publishes nothing when one projection
  fails. `plans/follow-ups/input-changes-from-view-comparison.md` describes
  the base usage reads of Serve that can fail here.
- **Related:**
  - `plans/follow-ups/input-changes-from-view-comparison.md`: a shared wider
    fix. Its option B carries the input changes from the view comparison, so
    the restore needs no base usage read. That is option C here. Neither
    item waits for the other.
  - `plans/follow-ups/usage-keeps-the-first-render.md`: the same code. Its
    options A and C would run the same restore after any failed render, also
    without a host origin. So the fix here belongs in the shared restore
    path, and that item keeps its failure rule.
  - `plans/follow-ups/disconnected-request-loses-probe-verdict.md`: the same
    publication path. Its fix sends more verdicts through `completed_many`
    into this restore. Neither item waits for the other.
  - `plans/follow-ups/probe-recovery-pages-disagree.md`: work that waits for
    the doc part only. The failure rule here needs one sentence beside the
    restore rule, on the page that that item makes the home of the rule.
  - `plans/follow-ups/server-readme-passes-300-lines.md`: the same file. A
    fix here changes the passage on `src/evidence/workspace.rs` at
    `crates/mokly-server/README.md:269-271`. That README is past 300 lines,
    so the change must not add lines.
- **Recommendation:** E. It gives the outcome of A through the projection
  and the failure path that the Changes publication already has, with its
  cancellation guard and its reporter.
- **Action:** fix after merge, apply E, because this review ran after the
  second fix round and the finding is not critical.
