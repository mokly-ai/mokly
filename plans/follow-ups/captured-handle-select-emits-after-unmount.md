# Captured handle's select emits after unmount

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the check of finding 22 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/src/shell/store_host.ts`, through
  `packages/viewer/src/viewer/host_bridge.tsx`, `select` of the handle.
- **Reason:** The same code is on `origin/main`.

- **Source:** Review.
- **Category:** Product bug.
- **Background:** `docs/protocol/mokly-viewer-selection.md` says that unmount
  cancels without later callbacks.
- **Problem:** `select` on a captured handle still emits `onSelectionChange`
  after its viewer unmounts or replaces its contents, because the store's
  environment ref is never cleared. The page also does not say what a call on
  a handle does after a replacement.
- **Impact if no action:** A late call can propose a selection for a viewer
  that is gone.
- **Root question:** What should a call on a viewer handle do after its viewer
  unmounts or replaces its loaded contents?
- **Options:**
  - **A.** `select` checks the bridge's `active` ref. Effort: Small.
  - **B.** The shared dispatch path of `retired-handle-show-panel-emits.md`,
    option C. Effort: Medium.
- **Left out:** None.
- **Wider fix:** B.
- **Previous examples:** None found.
- **Related:** `retired-handle-show-panel-emits.md`.
- **Recommendation:** B, with the related item.
- **Action:** fix after merge, apply B, because the problem is already on
  `origin/main`.
