# Deferred Selection scroll has no browser check

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from finding 23 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/src/shell/workspace_inspect.tsx`,
  `tests/browser/canvas_selection.spec.ts`, and
  `tests/browser/viewer_host_tab.spec.ts`.
- **Reason:** Cal chose on 2026-12-03 (item 27 C) to fix only findings 18, 19
  and 20 in the third round.

- **Source:** Review.
- **Category:** Test.
- **Background:** A selection made while Inspect is hidden, behind another tab
  or in a closed sheet, scrolls Inspect to Selection when Inspect shows
  (`scrollToStartWhenShown`).
- **Problem:** No browser test makes a selection while Inspect is hidden and
  then shows Inspect without a fresh request. The pill test checks only that
  Selection is visible, not the scroll.
- **Impact if no action:** A change can drop the deferred scroll and pass every
  test.
- **Root question:** How can a test prove that a scroll request made while
  Inspect is hidden reaches Selection when Inspect shows?
- **Options:**
  - **A.** In the host tab spec, select behind the host tab, choose Inspect in
    the strip, and check the scroll. Effort: Small.
  - **E.** In `canvas_selection.spec.ts`, at a phone width, tap a frame with
    the sheet closed, open Inspect from the dock, and check that Selection is
    at the top of Inspect's scroller. Effort: Small.
- **Left out:** Another test with a fake observer, because it skips the code
  that makes the request.
- **Wider fix:** None.
- **Previous examples:** `2b77e612c`.
- **Recommendation:** E. It adds the case to the existing test of the
  requirement, on a path that every phone reader takes.
- **Action:** fix after merge, apply E, because Cal chose to fix only findings
  18 to 20 now.
