# A component consumer's mobile-only instance is unreachable

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-10, from branch `calummoore/reliable-mode-selection-8jpl`, a finding check of review item 7.
- **Location:** `packages/viewer/src/shell/canvas_frames.ts:157-180`, `packages/viewer/src/shell/canvas_selection_frames.ts:126-141`.
- **Reason:** `origin/main` has the same code, and the branch did not change it.

- **Terms:**
  - **Variant set:** the canvas of a component, which shows one row for each saved variant, in desktop views only.
  - **`mokly-viewport`:** an authoring attribute that keeps an element, and each component instance inside it, in one viewport's document only.
- **Background:** A Used by link can open a component consumer, such as a toolbar that contains a button. The consumer's canvas is a variant set, which shows only desktop views.
- **Problem:** When the linked instance sits in a `mokly-viewport="mobile"` element, no frame of the variant set holds it, so the link selects nothing.
- **Impact if no action:** A reader cannot reach such an instance from Used by, and must find it by hand.
- **Root question:** How does a Used by link reach an instance that only a component's mobile view holds?
- **Options:**
  - **A.** Leave out of a component's Used by rows the instances that only a mobile view holds. Effort: Small.
  - **B.** Let a variant set show a mobile row when a route names an instance that only mobile views hold. Effort: Medium.
- **Left out:** Change nothing: the link stays broken for these instances. Only two approaches are real: hide the use, or show a frame that holds it.
- **Wider fix:** None, because the class has one place.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/used-by-instance-not-in-shown-frames.md`, the same class for screens.
- **Recommendation:** B. It keeps every use reachable.
- **Action:** decide after merge, because B adds a frame that the variant set rules do not show today.
