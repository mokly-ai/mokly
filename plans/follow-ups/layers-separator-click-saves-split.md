# A click on the Layers separator saves the split

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope and wider fix.
- **Added:** 2026-12-11, from the branch `calummoore/resizer-right-panel-ab6b`, review round 1, finding 7 (check, wider fix E).
- **Location:** `packages/ui/src/layers-tree/layers-separator.tsx:175-183`.
- **Reason:** The Layers separator is on `origin/main` and the branch did not change it.

- **Background:** The panel separators now keep a width only when a drag changed it.
- **Problem:** The Layers separator still calls `onShareCommit` after a press without a move, so a click stores the current split.
- **Task:** Keep the share only when the drag changed it, or move both separators onto one drag hook.
