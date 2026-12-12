# Catalogue filter wraps at a 1000px window

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-04, from branch `calummoore/agents-panel-m30-v1-rewrite-lfvc`, reported by the ui implementor of Milestone 30 of the agents panel plan.
- **Location:** The All and Changes control at the top of the catalogue panel in the ready viewer drawings under `docs/mockups/src/screens/product/viewer/`.
- **Reason:** The defect was already there before the agents panel work, and it is in the catalogue panel, which that work does not change.

- **Terms:**
  - **All and Changes control:** the two-segment control at the top of the catalogue panel, which filters the tree to all entries or to the changed entries.
- **Background:** The ready viewer drawings show the catalogue panel at the left of the stage. Its All and Changes control holds the label Changes and a count badge.
- **Problem:** At a 1000px window, the label "Changes" breaks over two lines in every ready drawing.
- **Impact if no action:** The control looks broken at a common laptop width.
- **Root question:** How does the All and Changes control keep its labels on one line in a narrow catalogue panel?
- **Options:**
  - **A.** Keep each segment's label on one line, and let the badge shrink or hide first. Effort: Small.
  - **B.** Give the catalogue panel a larger minimum width at this window size. Effort: Small.
- **Left out:** A shorter label, because "Changes" names the Changes view elsewhere in the viewer.
- **Wider fix:** None, because one control has the problem.
- **Previous examples:** None found.
- **Recommendation:** A. It fixes the control without taking room from the canvas.
- **Action:** fix after merge, apply A, because the control is outside the changed drawings.
