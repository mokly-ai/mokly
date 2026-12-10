# Protocol pages disagree about probe recovery

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, pull request
  #813, review round 3, finding 16, with the new option and a problem that
  its check found.
- **Location:**
  - `docs/protocol/mokly-live-evidence.md:86-93`, section "Workspace
    evidence". Lines 92-93 state the duration.
  - `docs/protocol/mokly-on-demand.md:15-32`, section "Startup And
    Completeness". Lines 21-30 state the probe verdict transitions and the
    restore of the lists.
  - `crates/mokly-server/background.md:102-109`, the crate guide passage
    that repeats the rule.
  - `crates/mokly-server/tests/http/host_verdict_tests.rs:155`, the test of
    a restore with no rebuild.
- **Reason:** This review ran after the second fix round, and the finding is
  not critical, so it waits until after the merge.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Used by lists:** the `usedBy` and `affected` lists in the workspace of
    an entry detail, the Used by panel of the Browse shell. Serve publishes
    them only while every input of the lists is proven.
  - **Render generation:** the documents of one catalogue state. A rebuild
    starts a new render generation.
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
  - The same day, the branch above made the usage follow the newest probe
    verdict in both directions. A render that passes the probe after a
    refusal restores the usage. When every view is `ready` again, the same
    revision restores the Used by lists. The working agent of that branch
    chose to restore the lists. Cal did not decide that detail.
  - The branch updated the rule at `mokly-live-evidence.md:29-32` and at
    `crates/mokly-server/background.md:103-104`, but not at lines 92-93 of
    the live-evidence page. Those lines came on 2026-10-25, when the first
    completed render set the usage for the whole generation.
- **Problem:** Two protocol pages give opposite rules for one transition.
  `docs/protocol/mokly-live-evidence.md:92-93` says: "One unavailable view
  keeps every Used by list unavailable until the next render generation."
  `docs/protocol/mokly-on-demand.md:27-30` and the test at
  `host_verdict_tests.rs:155` restore the lists in the same generation.
  - `crates/mokly-server/background.md:102-109` repeats the rule that
    withdraws and restores the lists, with no link to the protocol page. So
    each change of the rule has a third copy to find. The `documentation`
    skill gives a requirement one home.
- **Impact if no action:** A reader of the live-evidence contract can wait
  for a rebuild when Serve already restores the lists in the current
  catalogue. Each later change of the usage rules makes the duration
  sentence stale again.
- **Root question:** Which one page states when absent Used by lists come
  back, so that no other page states a duration that the usage rules decide?
- **Options:**
  - **A.** Link the live-evidence passage to the hosted recovery rule on the
    on-demand page. The duration stays, with a hosted exception. Effort:
    Small.
  - **B.** Put the full restore rule on the live-evidence page, and link to
    it from the on-demand page. This moves the rule to the page about
    published details. Effort: Small.
  - **C.** State the list rule once, by its condition, in "Workspace
    evidence" on the live-evidence page.
    - A detail carries its lists only while every input of the lists is
      proven.
    - Serve gives the lists back, with the comparison fields of an accepted
      Changes result, in the revision in which that is true again.
    - This rule replaces "until the next render generation".
    - Move the duration to the usage rules of the on-demand page: outside a
      probe verdict of a host origin, `unavailable` usage stays until the
      next render generation.
    - On the on-demand page, keep the probe verdict transitions and the
      decision. Replace the three sentences on the lists with a link to
      "Workspace evidence". Add to the decision that keeping the lists
      absent until the next render generation was rejected, because the
      Usage tab would then show "Usage is unavailable until the catalogue
      has been checked." after every view is `ready`.
    - Cost: two protocol pages and about ten lines. The review must check
      that the moved sentence keeps its meaning without a host origin.
    - Effort: Small.
  - Each option also cuts `crates/mokly-server/background.md:102-109` to a
    link to the page that holds the rule.
- **Left out:**
  - Code that keeps the lists absent until the next render generation. If
    the usage also stays `unavailable`, this breaks the decision of
    2026-12-10. If only the lists stay absent, the Usage tab shows "Usage is
    unavailable until the catalogue has been checked." after the check, at
    `packages/ui/src/usage-list/usage-list.tsx:126`, and that text is then
    false.
  - Deleting lines 92-93. That removes the only protocol statement on
    `origin/main` that `unavailable` usage keeps the lists absent until the
    next render generation without a host origin. The crate guide
    `crates/mokly-server/background.md:103-104` also states it, but a crate
    guide holds no requirement. C keeps that rule and removes the
    conflict, so C is better on every point.
  - The shell delivery page. It defines the detail format, it is at its
    250-line cap, and its lines 174-175 state only the condition, which
    stays true.
- **Wider fix:** None. The `documentation` skill already gives each
  requirement one home and asks each change to update the pages that
  describe it.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/probe-recovery-publishes-incomplete-comparison.md`:
    the same code. The restore rule states the comparison fields of that
    item. Its failure rule needs one sentence beside the restore rule, on
    the page that this item makes the home of the rule. With A or B, the
    text here waits for that fix. C states the condition, so it holds under
    each option there.
  - `plans/follow-ups/usage-keeps-the-first-render.md`: the same cause. That
    item can end the same duration without a host origin. With A or B, it
    must edit lines 92-93 again. With C, it edits only the usage rule on the
    on-demand page.
  - `plans/follow-ups/server-readme-passes-300-lines.md`: a shared wider
    fix. Both items come from copies of the probe verdict rule on several
    pages. Neither item waits for the other.
- **Recommendation:** C. It gives each fact one home. The live-evidence page
  states the list condition, which holds in every mode, and the on-demand
  page owns every usage transition.
- **Action:** fix after merge, apply C, because this review ran after the
  second fix round and the finding is not critical.
