# No test covers a Dark reader's Used by link

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from branch `calummoore/reliable-mode-selection-8jpl`, review item 9.
- **Location:** `packages/viewer/src/shell/workspace_picks.ts:66-73`, `packages/viewer/src/shell/use_canvas_selection.ts:112-121`, `tests/browser/shell_example_components.spec.ts:47-68`.
- **Reason:** The branch used its two review fix rounds.

- **Terms:**
  - **Preview scheme:** the Light or Dark scheme that the viewer prefers for previews, `selection.colorScheme`.
- **Background:** `useWorkspacePicks` passes the preview scheme to `useCanvasSelection` as `routed.preview`, beside `routed.scheme`, which is the scheme of a routed saved variant: Light on the wide canvas. `routeSelection` uses `preview` to choose the frame of a Used by link's instance.
- **Problem:** No test opens a Used by link with a Dark preview on the wide canvas. If `workspace_picks.ts` passed `routed.scheme` as `preview`, every test would still pass.
- **Impact if no action:** A later change can bring back the Light selection that the user's choice removed, and the gate stays green.
- **Root question:** On the wide canvas, how do the code and the gate make sure that a Used by link selects on the reader's preview scheme?
- **Options:**
  - **A.** In `shell_example_components.spec.ts`, after the Dark Used by press, assert that the selected frame is the Dark frame. Effort: Small.
  - **B.** `useCanvasSelection` reads the preview scheme from the store. Remove `preview` from its `routed` prop, `workspace_picks.ts`, and six test fixtures. Add A. Effort: Small.
  - **C.** Render `useWorkspacePicks` in a React unit test with a Dark selection and an instance route. Effort: Medium.
  - **D.** B or E, proved by one hook-level case in `copy_selection_fixture.tsx` with a Dark preview. Effort: Medium.
  - **E.** One pure helper gives the routed variant's scheme from the layout and the preview scheme, `useCanvasSelection` reads the preview scheme from the store, and `routed` drops both `scheme` and `preview`. Add A. Effort: Small.
- **Left out:** A branded preview-scheme type: it changes the public host type for one internal wiring.
- **Wider fix:** E. No caller can then supply a scheme.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/used-by-instance-lands-on-hidden-frame.md`, the same code. Apply E with it or after it.
- **Recommendation:** E. The swap that this item names then cannot be written.
- **Action:** fix after merge, apply E, because the branch used its two review fix rounds.
