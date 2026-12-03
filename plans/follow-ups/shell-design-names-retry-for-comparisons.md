# Shell design names Retry for comparison recovery

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the finding check of finding 6 in round 1 of the review of the branch `calummoore/element-inspection-host-transport-m10-cin5`, which listed it outside the scope.
- **Location:** `docs/protocol/mokly-shell-design.md:186-187`.
- **Reason:** The line dates from commit `b4314fec7`, and the branch that found it does not change it.
- **Category:** Docs or spec.

- **Terms:**
  - **Compare modes:** Current, Side by side, Overlay, Difference, and Swipe, in the right panel's Changes tab of the Mokly viewer.
- **Background:**
  - The section "In-place Comparisons" of `docs/protocol/mokly-shell-design.md`, lines 179-190, describes the Changes tab and its compare modes. Its paragraph at lines 181-190 says: "Diffs load on demand on the same canvas while navigation, the Browse tab, Inspect, Refresh, and Retry stay available." The sentence names the Browse tab because Cal chose on 2026-12-03 that the right panel has the tabs Browse, Inspect, and Changes.
  - A failed comparison shows "The comparison could not be loaded." with **Try again**, as `docs/protocol/mokly-comparison-panes.md`, section "Lifecycle", requires.
  - The only **Retry** in the viewer is the recovery of a removed entry's previous version, "Previous version unavailable" with **Retry**, which `docs/protocol/mokly-removed-previews.md`, section "Frames And Lifecycle", requires and `packages/viewer/src/previews/copy.ts` writes.
- **Problem:** The sentence names **Retry** among the controls that stay available while diffs load, but the recovery control of a comparison is **Try again**. A reader who checks the comparison canvas against the sentence looks for a control that does not exist there.
- **Impact if no action:** The design page and the comparison contract disagree about the label of the comparison's recovery control.
- **Root question:** How does the shell design page name the controls that stay available while a comparison loads?
- **Options:**
  - **A.** Replace **Retry** with **Try again** in that sentence. Effort: Small.
  - **B.** Name no recovery label in that sentence, and link the comparison contract's section "Lifecycle", which owns the label. Effort: Small.
- **Left out:** Renaming the comparison's **Try again** to **Retry** changes text that users see, and the shell has no other **Retry** outside previous versions.
- **Wider fix:** None, because the rule of the `documentation` skill "Each fact lives in one place. Other docs link to it." already covers this class.
- **Previous examples:** Commit `9b524b4df` on the branch `calummoore/json-data-views-mm0d` wrote a sentence in `docs/protocol/cloud/viewer.md`, section "Private Artifact Limit", that named **Try again** for every failed private read. The branch `calummoore/element-inspection-host-transport-m10-cin5` rewrote it to name no control.
- **Related:**
  - `plans/follow-ups/removed-preview-retry-focus.md`, same label: it covers the one **Retry** of the viewer and keeps the label. This item's options rely on that **Retry** staying the only one.
- **Recommendation:** B. It removes the second copy of a label that the comparison contract already owns.
- **Action:** fix after merge, apply B, because the line is outside the scope of the branch that found it.
