# A recovery failure can print before Changes ready

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, the fix checks
  of review round 3, the check of finding 14, new problem 2.
- **Location:**
  - `crates/mokly-server/src/changes_execution.rs:63-72`, where the Changes
    pass reports its own `finished(Ok)` through `cancel.commit`, after
    `publish` returns, and `:190-219`, `install_ready`, which publishes
    Changes `ready` through `Publications::changes`.
  - `crates/mokly-server/src/shared_publication.rs:49-96`,
    `Publications::changes`, which swaps the state inside `cancel.commit` at
    lines 80-91. Lines 135-181, `SharedPublication::publish_usage`, publish
    the usage and call `RecoveryFailure::report` at line 179 after the swap.
    Lines 18-28, `Publications::with_changes`, run a commit only while the
    current publication holds the same accepted result.
  - `crates/mokly-server/src/evidence/recovery.rs:15-52`, `project`, which
    publishes Changes `unavailable` with the recovered usage when the Changes
    projection fails at lines 38-49, and `:60-74`,
    `RecoveryFailure::report`, which reports `finished(Err)` through
    `cancel.commit` at lines 69-72.
  - `crates/mokly-server/src/changes.rs:58-92`, `ChangeToken`, whose
    `cancel` at line 64 and `commit` at line 85 take the same commit lock.
  - `crates/mokly-cli/src/serve_changes.rs:173-243`, `Source::finished`.
    Lines 181-192 accept the reuse staging on `Ok` and discard it on `Err`.
    Lines 215-236 print "Changes ready" on `Ok`, and the error and "Changes
    unavailable" on `Err`.
  - `crates/mokly-cli/src/serve_output.rs:200-225`,
    `serve_output::changes_ready`, and `:228-236`,
    `serve_output::changes_unavailable`. Both return empty text in plain
    mode, at lines 207-209 and 229-231.
- **Reason:** The race needs a recovery failure in a short gap after the
  ready publication, and the terminal and the reuse are the only effects, so
  it waits until after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Changes pass:** the background task of Serve that compares the
    current catalogue with a Git base commit and publishes the result as
    Changes.
  - **Accepted result:** the comparison result that a ready Changes
    publication holds, with its cancellation token and its source.
  - **Recovery:** the step that restores the Used by lists through the
    Changes projection when a hosted view recovers from a probe refusal while
    Changes is ready.
  - **Reuse staging:** the comparison work of one Changes pass that Serve
    keeps for later passes only when the pass reports `Ok`.
- **Background:**
  - The Changes pass publishes Changes `ready` in `install_ready`. Then it
    reports `finished(Ok)` for its accepted result in a second
    `cancel.commit`. No lock spans the two commits, so other work can take
    the commit lock between them.
  - In that gap, a probe update can make every view `ready`. The usage
    publication then runs the recovery against the new ready publication.
  - When the recovery projection fails with a reportable error, such as a
    failed read of base usage, Serve publishes Changes `unavailable` with the
    recovered usage. Then it reports `finished(Err)` through the source of
    the same accepted result.
  - `docs/protocol/mokly-live-evidence.md:94-97` says that Serve reports that
    error as the diagnostic of the unavailable Changes result.
- **Problem:** Nothing orders the recovery report after the pass's own
  report. A failed recovery in the gap reports first. The `Err` call
  discards the reuse staging that the `Ok` call would accept. In rich mode,
  the terminal also prints the error and "Changes unavailable", and after
  them "Changes ready", while the published status is `unavailable`. In
  plain mode, only the error prints, because both Changes lines are empty
  there.
- **Impact if no action:** In each reporter mode, the next Changes pass
  repeats comparison work that this pass could have kept. In rich mode, the
  last Changes line of the terminal also says ready while Changes is
  unavailable.
- **Root question:** How does Serve report the outcomes of one accepted
  result in the order in which it published them?
- **Options:**
  - **A.** Report the pass's own outcome inside the commit that publishes
    Changes `ready`. `Publications::changes` runs a callback in its commit
    closure after the swap, outside the state lock. The recovery can project
    only after that publication, and its report waits for the same commit
    lock, so it always comes second. Cost: the terminal print runs under the
    commit lock, as the recovery report already does. A ready result that
    Serve published then always reports, also when a cancel comes right
    after the publication. Effort: Small.
  - **B.** Order the two reports through the accepted result. It records
    whether its own report ran. A recovery report that comes first stores
    its failure there, and the pass reports it after `finished(Ok)`. Cost:
    new shared state on `Accepted`, and two paths that can report one
    failure. Effort: Medium.
  - **C.** Skip a stale own report. The pass reports `finished(Ok)` through
    `Publications::with_changes`, which already runs a commit only while the
    current publication holds the same accepted result. The recovery
    publication holds no accepted result, so the pass then skips its own
    report. The terminal shows only the error and, in rich mode, "Changes
    unavailable", which match the published state. Cost: the reuse staging
    stays discarded. The "Changes ready" line never prints for a result that
    clients saw. `with_changes` holds the state lock while the commit runs,
    so the report runs under that lock. Effort: Small.
- **Left out:**
  - Changing nothing. It fails the goal, because the rich terminal ends on
    "Changes ready" while Changes is unavailable, and the reuse staging is
    lost in each mode.
  - Keeping the staging on a recovery `Err` only. It leaves the wrong order,
    and A fixes both effects with the same effort.
- **Wider fix:** A. One commit holds the ready publication and its report,
  so no other report of the same accepted result can come between them.
- **Previous examples:** `plans/follow-ups/purge-delay-switch-after-replaced-changes.md`,
  another effect of the same gap between the ready publication and the
  pass's own report.
- **Related:**
  - `plans/follow-ups/purge-delay-switch-after-replaced-changes.md`: the
    same gap at `changes_execution.rs:63-72`. Option A here makes a published
    ready result always report, which also closes that race. Its option D
    instead documents that a replaced ready result does not count. The two
    options conflict, so the change that lands second settles one rule.
  - `plans/follow-ups/recovery-under-cancelled-changes-drops-lists.md`: the
    same code, `evidence/recovery.rs`. Neither item waits for the other.
  - `plans/follow-ups/usage-keeps-the-first-render.md`: its options A and C
    run the recovery after any failed render, also without a host origin.
    That makes this race more likely. Neither item waits for the other.
  - `plans/follow-ups/input-changes-from-view-comparison.md`: its option B
    removes the base usage read that can fail in the recovery, so this race
    then needs another error. Neither item waits for the other.
- **Recommendation:** A. It orders the reports by the same lock that orders
  the publications, with a small change in `mokly-server`.
- **Action:** fix after merge, apply A, because it is a Rare product bug that
  can wait.
