# Recovery under cancelled Changes publishes no lists

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, the fix checks
  of review round 3, the check of finding 16, new problem 1.
- **Location:**
  - `crates/mokly-server/src/evidence/recovery.rs:15-52`, `project`. Lines
    26-28 return no publication when the accepted result is cancelled. Line
    37 keeps a projection only while the result is not cancelled, and line
    50 returns no publication in every other case.
  - `crates/mokly-server/src/evidence.rs:144-148`, which falls back to
    `update_workspaces` when the recovery returns no publication.
  - `crates/mokly-server/src/evidence/workspace.rs:34-55`,
    `update_workspaces`. Lines 40-42 write no lists while the snapshot holds
    an accepted result.
  - `crates/mokly-server/src/changes_background.rs:111-135`, the loop that
    watches a running Changes pass. Lines 112-114 cancel it on a stop or a
    new catalogue. Line 129 cancels it when the reference read of the poll
    returns `None`, which also means a stop or a new catalogue. Lines
    130-132 cancel it when the poll finds a new base reference. Lines 142-147
    then start the next pass.
  - `crates/mokly-server/src/changes_execution.rs:132-134`, where the next
    pass first publishes Changes `pending`.
  - `crates/mokly-server/src/changes.rs:157-221`, `project` and
    `project_usage`, which project Changes with or without an accepted
    result.
  - `docs/protocol/mokly-live-evidence.md:86-108`, section "Workspace
    evidence".
- **Reason:** The lists come back at the next Changes publication, which
  follows soon after the only cancel that leaves Serve running, so it waits
  until after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Changes pass:** the background task of Serve that compares the
    current catalogue with a Git base commit and publishes the result as
    Changes.
  - **Accepted result:** the comparison result that a ready Changes
    publication holds, with its cancellation token. The snapshot field
    `changes` holds it.
  - **Recovery:** the step that restores the Used by lists through the
    Changes projection when a hosted view recovers from a probe refusal while
    Changes is ready.
  - **Used by lists:** the consumer lists of a screen or component detail,
    in its `workspace` field.
- **Background:**
  - A probe refusal makes a hosted view `unavailable`, and Serve withdraws
    every Used by list. When every view is `ready` again, Serve gives the
    lists back.
  - While Changes is ready, the lists must carry the comparison fields of
    the accepted result, so Serve restores them through the recovery.
    `update_workspaces` writes no plain lists while an accepted result
    exists.
  - `docs/protocol/mokly-live-evidence.md:91-92` says that Serve gives the
    lists back in the revision in which every input is proven again.
  - `docs/protocol/mokly-live-evidence.md:104-108` records a decision.
    Publishing the lists without the comparison fields while Changes stays
    ready was rejected, because a reader could take missing comparison
    evidence as proof that a component has no affected consumers.
  - A rebuild projects a new catalogue in `Projector::project`, which
    starts at `crates/mokly-server/src/snapshot.rs:174`. The new snapshot
    gets the Changes status `pending` at line 186 and no accepted result,
    `changes: None`, at line 265. So a cancel for a new catalogue does not
    reach this case.
- **Problem:** When the accepted result is already cancelled as a view
  recovers, the recovery returns no publication. The usage revision then
  publishes `ready` usage with no Used by lists, while Changes stays `ready`.
  The lists come back only at the next Changes publication. One trigger is a
  new base reference that the poll finds while the Changes pass still runs
  after its ready publication.
- **Impact if no action:** Until the next pass publishes Changes `pending`,
  the Usage tab shows "Usage is unavailable until the catalogue has been
  checked." after every view is `ready`. The decision on the live evidence
  page rejected that state.
- **Root question:** How does a recovered view get its Used by lists back
  when the accepted result of the ready Changes is already cancelled?
- **Options:**
  - **A.** Project with the cancelled result. The recovery drops the cancel
    checks at lines 26 and 37, and projects with the accepted result that
    the current publication still holds. Risk: the projection reads base
    usage for a superseded pass, whose source may already have ended its
    base work. A failed read then needs a fallback, and a report for a
    cancelled result must stay silent. Effort: Small.
  - **B.** Publish Changes `pending` with plain lists. When the accepted
    result is cancelled, the recovery calls `changes::project_usage` with
    the status `pending` and no accepted result, in the same revision as the
    recovered usage. That is the state that the next pass publishes first.
    Risk: `pending` stays when no pass follows. A cancel of a published
    result comes only from a new base reference, which starts the next pass,
    or from a stop, which ends Serve. Effort: Small.
  - **C.** Keep a cancelled result out of the current publication. Where the
    Changes background loop cancels a pass whose result is published, it
    publishes Changes `pending` without that result under the same commit
    lock as the cancel. Then no reader of the snapshot field `changes` sees a
    cancelled result. Cost: each cancel site in `changes_background.rs` needs
    a publication, and the lock order with the usage publication needs a
    check. Effort: Medium.
- **Left out:**
  - Writing the plain lists while Changes stays ready. The decision on
    `docs/protocol/mokly-live-evidence.md:104-108` rejected it.
  - Changing nothing. It breaks the rule at
    `docs/protocol/mokly-live-evidence.md:91-92` that Serve gives the lists
    back in the revision in which every input is proven again.
- **Wider fix:** C. It removes the state in which the current publication
  holds a cancelled result, for the recovery and for every other reader.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/recovery-failure-printed-before-changes-ready.md`: the
    same code, `evidence/recovery.rs`, and the same accepted result. Neither
    item waits for the other.
  - `plans/follow-ups/usage-keeps-the-first-render.md`: its options A and C
    run the recovery after any failed render, also without a host origin.
    That makes this case more likely. Neither item waits for the other.
  - `plans/follow-ups/input-changes-from-view-comparison.md`: its option B
    removes the base usage read of the Changes projection, which option A
    here would run for a cancelled result. Neither item waits for the other.
  - `plans/follow-ups/purge-delay-switch-after-replaced-changes.md`: the same
    cause. A cancel in the gap after the ready publication at
    `changes_execution.rs:63-72` also makes the cancelled pass skip
    `Source::finished`. Option C here publishes at that same cancel, so the
    change that lands second keeps the rule that the other item chooses.
    Neither item waits for the other.
- **Recommendation:** B. It publishes at once the state that the next pass
  publishes first, and it keeps the rejected state out, with a small change
  in the recovery. C best protects the codebase, at a Medium cost.
- **Action:** fix after merge, apply B, because it is a Rare product bug that
  can wait.
