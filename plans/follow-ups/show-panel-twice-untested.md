# showPanel called twice has no test

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from finding 24 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/tests/host_tab.test.tsx` and
  `tests/browser/viewer_host_tab.spec.ts`.
- **Reason:** Cal chose on 2026-12-03 (item 27 C) to fix only findings 18, 19
  and 20 in the third round.

- **Source:** Review.
- **Category:** Test.
- **Background:** `docs/protocol/mokly-viewer-api.md` says that each
  `showPanel` call opens the sheet again after the reader closed it.
- **Problem:** Each test calls `showPanel` once, from Inspect. An early return
  when the tab is already current would pass them and break a second press.
- **Impact if no action:** A host button can work once and then stop opening
  the sheet.
- **Root question:** How can a test prove that each `showPanel` call opens the
  compact sheet, also when its tab is already current?
- **Options:**
  - **A.** The phone browser test calls `showPanel("host")` again after it
    closes the sheet. Effort: Small.
  - **C.** A Node test with a `matchMedia` stub for the compact layout calls
    `showPanel("host")`, closes the sheet, and calls it again, with a host that
    holds `panelTab="host"` and without `panelTab`. Effort: Small.
- **Left out:** A test of the store action alone, because hosts call the
  handle.
- **Wider fix:** None.
- **Previous examples:** None found.
- **Recommendation:** C. It catches the early return at the lowest level and
  covers a host that controls the tab.
- **Action:** fix after merge, apply C, because Cal chose to fix only findings
  18 to 20 now.
