# A linked instance can land on a hidden frame

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from branch `calummoore/reliable-mode-selection-8jpl`, review item 8.
- **Location:** `packages/viewer/src/shell/canvas_selection_frames.ts:126-181`, `packages/viewer/src/shell/canvas_selection.ts:141-170`, `packages/viewer/tests/canvas_selection.test.ts:146-211`.
- **Reason:** The branch used its two review fix rounds, and the finding is not critical.

- **Terms:**
  - **Frames filter:** the Mobile, Desktop, Light and Dark toggles that show or hide a screen's frames. A hidden frame stays mounted and loads its document.
  - **`routeSelection`:** the function that names the frame for a route's instance and the fallback frames, in order.
- **Background:** A route that names an instance, such as a Used by link, selects it on the frame that `routeSelection` names first, then on the listed fallbacks. Only the fallbacks skip hidden frames. The scheme toggles do not change the preview scheme, so a reader with Light previews can hide the Light row.
- **Problem:** The first frame comes from `routedFrame`, which never reads `hidden`. The instance then lands on a hidden frame, and the next reconcile clears it, so nothing is selected although a shown frame holds it. In the narrow layout, `routeNamed` names that hidden frame, so the sheet pan waits for a selection that never draws.
- **Impact if no action:** A reader who looks at one scheme loses the link's selection.
- **Root question:** How does a linked instance land on a frame that the reader can see, while the Frames filter hides some frames?
- **Options:**
  - **A.** In `routedFrame`, choose only from shown frames: the viewport's frame in the named scheme, else its other shown frame, else the first shown frame. Add wide and narrow regression cases built with `compactFrames`, compared with `deepEqual`. Effort: Small.
  - **B.** In `reconciled`, skip a frame that does not show. Alone, `routeNamed` still names the hidden frame. Effort: Small.
  - **C.** A and B together. Effort: Small.
  - **D.** One helper that gives the shown frame for a scheme, used by `routedFrame`, the saved variant's first state in `workspace_picks.ts`, and `schemeFrame`, with B's guard. Effort: Medium.
  - **E.** The reducer chooses the first listed frame that shows and holds the instance, and `routeNamed` names the instance by its key. Effort: Medium.
- **Left out:** Turn the hidden scheme row on: it breaks the rule that navigation keeps the Frames filter. Make a scheme toggle change the preview scheme: it breaks the decision that the toggles choose frames.
- **Wider fix:** D. It also covers a routed saved variant and the narrow layout's `schemeFrame`, which have the same class on `origin/main`.
- **Previous examples:** `plans/follow-ups/retry-focus-hidden-viewport-frame.md`, `plans/follow-ups/selection-rules-omit-hidden-frame.md`.
- **Related:**
  - `plans/follow-ups/used-by-instance-not-in-shown-frames.md`, the same code. Fix this item first.
- **Recommendation:** C. It fixes the route's choice and guards the one place where every routed instance resolves.
- **Action:** fix after merge, apply C, because the branch used its two review fix rounds.
