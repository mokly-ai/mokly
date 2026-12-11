# The branch control can lose the focus after its wait

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-11, from branch `calummoore/agents-panel-m13-agents-panel-aae3`, an open question of the build of Milestone 64 in part 4 of Milestone 13.
- **Location:**
  - `packages/app/src/viewer/panels/new-branch-top.tsx`: the New branch dialog's top row, which is a waiting region while the branch control or the proposed name waits, and the row's own markup once both answer.
- **Reason:** It needs a focus on the branch control in the short moment when the row's wait ends, so normal use rarely meets it.

- **Terms:**
  - **Top row:** the New branch dialog's first row: the branch control, the proposed name and the project.
  - **Waiting region:** the app's `Pending`, which draws a read's placeholder form and names the read once for screen readers.
- **Background:**
  - Since commit `0900f3600` of 2026-12-11, the top row is one waiting region while the branch control or the proposed name waits (call 2841), and its own markup once both answer.
  - The branch control is a focusable button in both forms.
- **Problem:** By the code, when the row's wait ends, the row swaps its waiting form for its own markup, so a branch control that had the focus during the wait is a new element, and the focus falls to the page. Nobody ran this.
- **Impact if no action:** A keyboard reader who reached the branch control in the short wait must find it again.
- **Root question:** How does the branch control keep the focus when the top row's wait ends?
- **Options:**
  - **A.** Keep one element around the row in both forms, so the branch control keeps its node and its focus when the wait ends. Add a DOM test that focuses the control during the wait and ends the wait. Effort: Small.
  - **B.** Move the focus back to the branch control when the wait ends and the control had the focus. Effort: Small.
- **Left out:** Keep the branch control out of the Tab order while it waits, because the reader then cannot open the list as soon as the shown branch is known. Fewer than three approaches are real, because the focus either stays on one node or moves back.
- **Wider fix:** A. One node keeps its focus with no extra step.
- **Previous examples:** Call 2842 of the same branch keeps "Start from" during a retry so that the open list keeps its focus target.
- **Recommendation:** A. The control keeps its node, so the focus never moves.
- **Action:** fix after merge, apply A, because the moment is short and the fix is a later polish of the row.
