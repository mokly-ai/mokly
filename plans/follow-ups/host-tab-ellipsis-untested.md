# Host label ellipsis has no test

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from finding 31 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `tests/browser/viewer_host_tab.spec.ts`, the long-label test;
  `packages/ui/src/panel-tabs/panel-tabs.css` and
  `packages/ui/src/canvas-dock/canvas-dock.css`.
- **Reason:** The review that followed the third fix round found it, and
  the branch had used its fix rounds (Cal, item 27 C).

- **Source:** Review.
- **Category:** Test.
- **Background:** `packages/ui/README.md` promises an ellipsis when a host's
  label is too long for the strip or the dock.
- **Problem:** The long-label test checks Fit and the close control. It still
  passes when `text-overflow: ellipsis` is removed from either label. Also,
  the strip's label text sits next to a block `::after`, and engines other
  than Chromium may clip it with no ellipsis; only Chromium runs.
- **Impact if no action:** The gate can miss a label that is cut with no mark.
- **Root question:** How can the test tell an ellipsis from plain clipping?
- **Options:**
  - **A.** Check that each label overflows and that its computed
    `text-overflow` is `ellipsis`. Effort: Small.
  - **B.** A visual snapshot of each clipped label. The repository has no
    snapshot baselines. Effort: Medium.
  - **C.** A check over every clipped one-line label of the shell. It acts as
    a lint, so it needs the user. Effort: Medium.
- **Left out:** A shared truncation class with a test of the class, because
  tests do not assert classes.
- **Wider fix:** C, which needs the user.
- **Previous examples:** `hidden-labels-copy-clipping-rule.md`.
- **Related:** `host-icon-unbounded-in-dock.md`.
- **Recommendation:** A, after the fix of the related item.
- **Action:** fix after merge, apply A, because the branch used its fix rounds.
