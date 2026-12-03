# Panel tab resets when the viewer replaces contents

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the check of finding 19 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/src/shell/store_initial.ts` and
  `packages/viewer/src/shell/store_panel_tab.ts`.
- **Reason:** A split-off wider fix of finding 19, which the branch fixed by
  moving the visibility report to the mounted viewer.

- **Source:** Review.
- **Category:** Product bug.
- **Background:** Each replacement of the viewer's loaded contents (a new
  source, frame adapter or detail source) starts a new shell store.
- **Problem:** Without `panelTab`, a replacement resets the tab to Inspect and
  emits no `onPanelTabChange`, although the API page says that the viewer
  reports each change. The reader also loses the host tab and the open sheet.
- **Impact if no action:** A host that tracks the tab still holds `"host"`
  while the panel shows Inspect.
- **Root question:** Which panel values should survive a replacement of the
  viewer's loaded contents?
- **Options:**
  - **C.** `MoklyViewer` keeps one panel object for its life: the uncontrolled
    tab and the last reported tab. Each generation's store starts from it.
    Effort: Medium.
  - **D.** C, and the sheet also stays open across a replacement that keeps
    the entry. It changes product behaviour. Effort: Medium.
- **Left out:** Keeping only the sheet state, because it leaves the tab
  report wrong.
- **Wider fix:** C.
- **Previous examples:** `f08d02dfb`.
- **Recommendation:** C.
- **Action:** fix after merge, apply C, because it changes the store's
  start-up code outside the scope of finding 19's fix.
