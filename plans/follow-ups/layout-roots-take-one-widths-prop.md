# The two layout roots map the panel widths apart

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Wider fix.
- **Added:** 2026-12-11, from the branch `calummoore/resizer-right-panel-ab6b`, review round 2, finding 11 (option D).
- **Location:** `packages/ui/src/shell-layout/shell-layout.tsx`, `packages/ui/src/embedded-layout/embedded-layout.tsx`, `packages/ui/src/shell-layout/root-marks.ts`.
- **Reason:** It changes the public props of both layouts. The branch fixed the gap with a test.

- **Problem:** `ShellLayout` and `EmbeddedLayout` each map `navigationWidth` and `panelWidth` into `canvasLayoutMarks`, so a width added later can reach one root and miss the other.
- **Task:** Give both roots one `widths: PanelWidths` prop that they pass on unchanged.
