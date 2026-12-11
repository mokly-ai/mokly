# The drawn Start from list has a title row

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-11, from branch `calummoore/agents-panel-m13-agents-panel-aae3`, an open question of the build of Milestone 64 in part 4 of Milestone 13.
- **Location:**
  - The drawing of the Start from list at rest: `docs/mockups/src/screens/product/viewer/agent-new-branch-top.tsx` and the `new-branch` entries under `docs/mockups/src/entries/product/viewer/standalone/agent/`.
  - The app's list: `packages/app/src/viewer/panels/start-from-list.tsx`.
  - The rule: `docs/protocol/cloud/viewer-chrome-new-branch.md` ("New Branch").
- **Reason:** The mismatch is visual only, and the choice decides which side of a drawing and product mismatch is right.

- **Terms:**
  - **Start from list:** the list that the New branch dialog's branch control opens, with a search and the branches from which an agent branch can start.
- **Background:**
  - Since 2026-12-04, the drawing of the Start from list at rest draws a "Start from" title row above the search.
  - `viewer-chrome-new-branch.md` lists the search, then the shown branch, the default branch and the other branches, with no title row.
  - The app's list follows the rule and has no title row.
- **Problem:** The drawing at rest and the app differ by the title row, so the drawing shows a row that the reader never sees.
- **Impact if no action:** A reader of the drawings expects a title row that the product does not draw, and a later change can copy the wrong side.
- **Root question:** Does the Start from list have a title row?
- **Options:**
  - **A.** Draw the rows flat, with no title row, as the rule and the app have it. Effort: Small.
  - **B.** Give the app and the rule the drawn title row. Effort: Small.
- **Left out:** Change nothing, because the mismatch stays. Fewer than three approaches are real, because either side changes.
- **Wider fix:** None, because one row of one list is involved, and the parity tests already compare the drawn names with the app.
- **Previous examples:** None found.
- **Recommendation:** A. The rule and the app agree, and the list's search already says what the list is for.
- **Action:** decide after merge, because the choice decides which side of a drawing and product mismatch is right.
