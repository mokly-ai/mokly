# Selection pill opens the host tab

- **Severity:** Low. **Likelihood:** Common. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Ask the user.
- **Added:** 2026-12-03, from the check of finding 10 of the review of the
  branch `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/src/shell/workspace_selection_view.tsx`, the
  compact selection pill and its `onOpen`.
- **Reason:** It reverses a design call of Milestone 25 of the agents panel
  plan: "While the host tab is current, the phone's selection pill opens the
  sheet on the host tab."

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Selection pill:** the compact layout's control that names the selected
    element and opens the panel's sheet.
  - **Host tab:** the one tab that a host of `@mokly/viewer` adds to the right
    panel.
- **Background:** A click on a frame selects an element also while the host
  tab is current, and the host tab stays current. The pill then shows too.
- **Problem:** The pill names the selection, but it opens the sheet on the
  host tab, where the selection does not show.
- **Impact if no action:** A reader who presses the pill on a phone does not
  see the selected element's details until they also choose Inspect.
- **Root question:** What does the selection pill open while the host tab is
  current?
- **Options:**
  - **A.** Keep the design call: the pill opens the sheet on the host tab.
    Effort: Small.
  - **B.** The pill chooses Inspect and opens the sheet on it. A host that
    controls the tab hears the choice. Effort: Small.
  - **C.** The pill does not show while the host tab is current. Effort:
    Small.
- **Left out:** None.
- **Wider fix:** None.
- **Previous examples:** None found.
- **Recommendation:** B. The pill names the selection, so it opens the tab
  that shows it.
- **Action:** ask the user, because B reverses a recorded design call.
