# The catalogue loses its chosen width on a narrow shell

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Wider fix and outside the scope.
- **Added:** 2026-12-11, from the branch `calummoore/resizer-right-panel-ab6b`, review round 1, finding 4 (wider fix C) and its outside-scope item.
- **Location:** `packages/viewer/src/shell/store_actions.ts` (`setNavigationMaximum`), `packages/viewer/src/standalone/preferences.ts`.
- **Reason:** The branch fixed the right panel only. The catalogue's behaviour is on `origin/main`.

- **Background:** The right panel now keeps its chosen width and shows it within the current bound. The catalogue still writes a narrower bound back into its chosen width.
- **Problem:** After the window narrows and widens again, the catalogue stays at the narrow width.
- **Impact if no action:** A reader resizes the catalogue again after each narrow window.
- **Task:** Use one chosen-width model for both panels: keep each chosen width and bound only the shown width. A request or a save that reaches the shown bound keeps a wider chosen width, as `keptWidth` of `packages/viewer/src/shell/store_panel_width.ts` does for the right panel (round 2, finding 8). Build it with the rule of `panels-can-cover-the-canvas.md` when that item is answered.
- **Related:** `plans/follow-ups/panels-can-cover-the-canvas.md`: the same width code.
