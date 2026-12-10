# Package sheets outside the edge audit

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-10, from review round 2 of `calummoore/merge-mockups-into-single-mokly-clhp`, finding 21, option D.
- **Location:** `packages/ui/tests/stylesheet-edges.test.ts`, `packages/ui/src/icon-control/icon-control.css`, and [Recorded Contrast](../../docs/protocol/mokly-viewer-palette.md#recorded-contrast).
- **Reason:** Extending the audit would apply a stricter check to package sheets that it skips today.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Control edge:** A border or outline that identifies a control or its state.
  - **Decorative hairline:** A low-contrast border, such as `--chrome-border`, allowed between surfaces and in specific cases named by the palette rules.
- **Background:** A control state that draws an edge must reach 3:1 contrast against an adjacent colour, with the exceptions in the palette rules. The edge audit reads the last border, outline and fill declarations in each selected rule. It checks control selectors, state selectors and marked palette fills in 26 `@mokly/ui` stylesheets.
- **Problem:** About 26 other component sheets are outside the edge audit. In `icon-control.css`, `.mbk-icon-button[aria-pressed="true"]` already draws `border-color: var(--chrome-border)`. The palette rules allow that pressed state to keep its hairline.
- **Impact if no action:** A control in an unchecked sheet can add a low-contrast edge without failing the package's edge audit.
- **Root question:** How should the package catch unreadable control edges across its stylesheets?
- **Options:**
  - **A.** Keep the current 26-sheet list and review the other sheets by hand. This keeps the existing check, and a new sheet needs a separate review. Effort: Small.
  - **B.** Apply the existing audit selection to every component stylesheet under `packages/ui/src/*/*.css`. Record the approved decorative exceptions, including the pressed icon control, before enabling the wider check. Effort: Medium.
  - **C.** Add browser checks for the computed edges of each package control state. Those checks compare the rendered colours but need fixture cases for each state. Effort: Large.
- **Left out:** Checking every border would also flag decorative dividers that the palette rules allow.
- **Wider fix:** B. New component sheets enter the same audit without a list update.
- **Previous examples:** `plans/follow-ups/canvas-mockup-contrast-and-overlap.md` records low-contrast control edges in the design mockups.
- **Related:** `plans/follow-ups/scroll-thumb-theme-role.md` considers adding scrollbar colours to the same audit. `plans/follow-ups/hover-fill-covers-selected-state.md` covers the fill of the same pressed icon control.
- **Recommendation:** B. One package test can check the existing palette rule across the component sheets.
- **Action:** decide after merge, because B adds stricter validation to the repository check.
