# Active frame spec copies the section step

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from the branch `calummoore/json-data-views-mm0d`, review round 5, the check of finding 802: a problem outside the scope of that finding.
- **Location:** `tests/browser/canvas_active_frame.spec.ts:7-9`, its own `section` helper, and `:54`, its inline `sectionY`. The shared step is `sectionY` in `tests/browser/canvas_selection_actions.ts`.
- **Reason:** The spec is on `main`, and the branch that found the copy did not change it.

- **Source:** Review.
- **Category:** Code structure.
- **Background:**
  - Browser specs of the canvas read the place of the canvas's section on the page, `[data-mokly-stage] .mbk-canvas-section`, to see whether a wheel or a drag panned the canvas.
  - Review round 5 of the element inspection branch found this step written in three specs. Its fix of finding 802, on 2026-12-09, gave the step one home: `sectionY(page)` in `tests/browser/canvas_selection_actions.ts`, beside `emptyCanvasPoint`. The specs of that branch import it from there.
  - `tests/browser/canvas_active_frame.spec.ts` on `main` keeps its own `section` helper at lines 7-9 and its own `sectionY` closure at line 54, which reads the same place.
  - The `typescript` skill says: define a value in its owner module and import it from there.
- **Problem:** One spec on `main` keeps its own copy of a shared canvas step. A change of the canvas markup, such as the class of the section, needs an edit in this copy too.
- **Impact if no action:** A later change of the section's markup can fix the shared step and leave this spec reading nothing, so its pan checks fail or wait for their time limit.
- **Root question:** Where does the canvas section step of `canvas_active_frame.spec.ts` live?
- **Options:**
  - **A.** Import `sectionY` from `canvas_selection_actions.ts`, and delete the spec's own `section` helper where only this step uses it. Effort: Small.
  - **B.** Move `sectionY` and `emptyCanvasPoint` into `tests/browser/workspace_actions.ts`, which holds the canvas steps of any entry, such as `canvasFrame` and `zoomToTags`, and import them from there in every spec. `workspace_actions.ts` has about 245 lines, so it grows past its 200-line target. Effort: Small.
- **Left out:** Change nothing, because the copies drift. Fewer than three approaches are real, because the step lives either in one of the two helper modules or in the spec.
- **Wider fix:** None. The rule of the `typescript` skill is in force, and each copy needs a home, which is the direct fix.
- **Previous examples:** Finding 802 of review round 5 of the element inspection branch: `sectionY` in `tests/browser/canvas_element_escape.spec.ts` and `tests/browser/inspect_input_hold.spec.ts`.
- **Recommendation:** A. One import ends the last copy, and the step keeps the home that its other specs use.
- **Action:** fix after merge, apply A, because the spec is on `main` and outside the scope of the review that found it.
