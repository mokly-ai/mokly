# Panel tab rules live in several readers

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the wider fix of finding 20 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/src/shell/right_panel.tsx`,
  `store_panel_tab.ts`, `sheets.tsx` and `comparison_mode.tsx`.
- **Reason:** A split-off wider fix of finding 20, which the branch fixed by
  checking each choice against the mounted panel's tabs.

- **Source:** Review.
- **Category:** Code structure.
- **Background:** The panel, the dock, a choice of tab and the comparison
  mode each decide which tab shows. Findings 3 and 20 were cases where two of
  them disagreed.
- **Problem:** `comparison_mode.tsx` still reads the requested tab, not the
  shown tab, and each new reader can drift again.
- **Impact if no action:** A later change can make a reader name a tab that
  the panel does not show.
- **Root question:** How do all readers of the right panel's tab use one
  answer?
- **Options:**
  - **B.** One panel model gives the available tabs and the shown tab, and
    the strip, the dock, the comparison mode and the events use it. Effort:
    Medium.
- **Left out:** Fixing each reader alone, because the class recurs.
- **Wider fix:** B.
- **Previous examples:** Findings 3 and 20 of this branch.
- **Recommendation:** B.
- **Action:** fix after merge, apply B, because it reaches the comparison
  state outside the extraction.
