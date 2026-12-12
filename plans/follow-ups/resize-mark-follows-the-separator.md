# The shell's resize mark is state apart from its separator

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Wider fix.
- **Added:** 2026-12-11, from the branch `calummoore/resizer-right-panel-ab6b`, review round 1, finding 2 (wider fix D).
- **Location:** `packages/ui/src/shell-layout/root-marks.ts`, `packages/viewer/src/shell/root_context.tsx`, `packages/ui/src/floating-panel/panel-drag.ts`.
- **Reason:** The branch fixed the defect inside the shared separator. The wider fix changes the public `resizing` prop of both layouts.

- **Background:** A drag sets the root's `resizing` state, which blocks the frames. The branch now ends a drag when its separator unmounts or turns static.
- **Problem:** Each new way that a separator can stop getting events must also end the drag, or the frames stay blocked.
- **Task:** Let the separator mark itself during a drag, as the Layers separator does, and select the root with `:has()` in place of the `resizing` prop.
