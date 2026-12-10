# The workspace inspection stop has no caller

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the review of `calummoore/element-inspection-browse-and-inspect-62jf`, round 1: a problem outside the scope of area C (the canvas rules of each tab and the highlight).
- **Location:**
  - `packages/viewer/src/shell/workspace_inspection_runtime.ts:66`, the method `stop(): void` of `WorkspaceInspectionResult`.
  - `packages/viewer/src/shell/workspace_inspection.tsx`, `useWorkspaceInspection`, which builds `stop` (line 135 on 2026-12-08, line 136 on 2026-12-09) and returns it (line 271).
- **Reason:** The dead code predates the branch that found it, and that branch did not change it.

- **Source:** Review.
- **Category:** Dead code.
- **Terms:**
  - **Highlight components:** the switch of the Frames filter that outlines and labels the registered components of each shown frame.
  - **Workspace inspection:** the hook `useWorkspaceInspection`, which runs Highlight components for a screen's or a component's workspace.
- **Background:**
  - `useWorkspaceInspection` returns `stop`, which clears the highlight that shows, beside `toggle`, which turns the highlight on or off.
  - A search of `packages/viewer/src/` on 2026-12-08 found no caller of `stop` on the result. The code ends the highlight through `toggle`, Escape, and the frame events.
- **Problem:** The method `stop` and its callback have no caller, so a reader looks for a path that never runs.
- **Impact if no action:** A reader can take `stop` for a way to end the highlight that the shell uses, and the result type keeps a field that nothing needs.
- **Root question:** Does the workspace inspection result need `stop`?
- **Options:**
  - **A.** Delete `stop` from `WorkspaceInspectionResult` and from `useWorkspaceInspection`. It removes about three lines, with no risk, because nothing calls them. Effort: Small.
- **Left out:** Change nothing, because the dead field keeps misleading readers. No other approach is real, because nothing calls the method, and a caller that needs to end the highlight can use `toggle`.
- **Wider fix:** None. The audit of unused internal exports checks exported names, not the fields of a returned object, and a check of unused fields would be a new gate.
- **Previous examples:** None found.
- **Recommendation:** A. It removes a field with no caller.
- **Action:** fix after merge, apply A, because the dead code predates the branch that found it.
