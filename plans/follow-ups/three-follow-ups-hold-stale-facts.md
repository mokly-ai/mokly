# Three follow-up items hold stale facts

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-04, from branch `calummoore/agents-panel-m30-v1-rewrite-lfvc`, the finding check of review finding 202.
- **Location:** `plans/follow-ups/viewer-bar-resize-drops-held-focus.md:12`, `plans/follow-ups/agent-pool-drawn-before-the-app.md:23`, `plans/follow-ups/mockups-readme-passes-300-lines.md:6` and `:30`.
- **Reason:** The stale facts were there before the agents panel branch, which does not change these parts of the items.

- **Terms:**
  - **Follow-up item:** an open task under `plans/follow-ups/`, which must state the current facts of its work.
- **Background:** A follow-up item holds every fact that its work needs, so that a reader with only the repository can do the work.
- **Problem:** Three items state facts that are no longer true:
  - `viewer-bar-resize-drops-held-focus.md:12` names Settings as a bar control. Settings is a row of the account menu, as `docs/protocol/cloud/viewer-chrome.md` says.
  - `agent-pool-drawn-before-the-app.md:23` says that the pools reset on the first of each month at midnight UTC. Only a Free pool does. A Team pool resets at the start of each billing period, as `docs/protocol/cloud/agent-usage.md` says.
  - `mockups-readme-passes-300-lines.md:6` and `:30` say that `docs/mockups/README.md` has 290 lines and that its Key Code section is at lines 194 to 268. The README has 372 lines, and Key Code starts at line 245.
- **Impact if no action:** The work of these items starts from wrong facts.
- **Root question:** How do these three items state the current facts?
- **Options:**
  - **A.** Correct the three facts in place. Effort: Small.
  - **B.** Correct them when each item's work starts. Effort: Small.
- **Left out:** Deleting the items, because their work is still open.
- **Wider fix:** None, because the `git-commit` skill's rule on removals and renames already asks for these updates.
- **Previous examples:** Review finding 202 of the same branch fixed twelve items that named a deleted item.
- **Recommendation:** A. Each correction is one sentence.
- **Action:** fix after merge, apply A, because the stale parts are outside the diff of the branch.
