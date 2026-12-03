# Retired handle's showPanel still emits

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from finding 22 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/src/viewer/host_bridge.tsx`, `showPanel` of
  the handle.
- **Reason:** Cal chose on 2026-12-03 (item 27 C) to fix only findings 18, 19
  and 20 in the third round.

- **Source:** Review.
- **Category:** Product bug.
- **Background:** The viewer clears its ref on unmount and gives a new handle
  when it replaces its loaded contents. A host can still hold the old handle.
  `docs/protocol/mokly-viewer-selection.md` says that unmount cancels without
  later callbacks.
- **Problem:** `showPanel` on a captured handle calls the old store, which can
  emit `onPanelTabChange` after the viewer unmounted or replaced its contents.
  `Picking` and `viewerFailures` already check the bridge's `active` ref;
  `showPanel` does not.
- **Impact if no action:** A late call can emit a tab choice for a viewer that
  is gone.
- **Root question:** What should a call on a viewer handle do after its viewer
  unmounts or replaces its loaded contents?
- **Options:**
  - **A.** `showPanel` checks the bridge's `active` ref first. Effort: Small.
  - **C.** One dispatch path for each handle that the viewer turns off at
    teardown or replacement. Effort: Medium.
  - **D.** `MoklyViewer` owns one stable handle that sends each call to the
    current generation. Effort: Medium.
  - **F.** Gate each generation's host events in `ReadyViewer` after it
    unmounts. Effort: Medium.
- **Left out:** A host that rereads the ref, because it still breaks the rule
  against callbacks after unmount.
- **Wider fix:** C, or F, which also covers late events that are not handle
  calls.
- **Previous examples:** `tests/browser/viewer_lifecycle.spec.ts`.
- **Related:** `captured-handle-select-emits-after-unmount.md`, the same leak
  for `select`.
- **Recommendation:** A, then C or F with the related item.
- **Action:** fix after merge, apply A, because Cal chose to fix only findings
  18 to 20 now.
