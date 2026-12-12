# Two wide panels can cover the canvas

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Open finding (ask the user).
- **Added:** 2026-12-11, from the branch `calummoore/resizer-right-panel-ab6b`, review round 1, finding 3.
- **Location:** `packages/viewer/src/shell/nav_resize.ts` (`usePanelBounds`), `packages/viewer/src/shell/store_panel_width.ts` (`panelMaximumFor`), `packages/ui/src/shell-layout/shell-layout.css` (the canvas insets).
- **Reason:** The fix changes how much width each separator offers, so the user chooses the rule.

- **Terms:**
  - **Stage:** the part of the canvas between the floating panels, where Fit places the section.
- **Background:** The catalogue and the right panel each take up to 480px and half the shell, bounded apart from each other. The stage also loses 32px of margins and gaps.
- **Problem:** At a shell 960px wide, both panels can be 480px. They overlap by 16px, the stage has no width, the panels cover the zoom pill, and Fit does not run. Before this branch the right panel was fixed at 284px there.
- **Impact if no action:** A reader must narrow a panel to use the canvas again, and a reload restores the same widths.
- **Options:** A. Bound the right panel by the space after the catalogue and a minimum stage. B. Bound both panels together from the space after a minimum stage, with a browser test. D. B with stated rules: each maximum is the shell less the other panel's shown width, 32px, and the minimum stage, up to 480px; a narrower shell shrinks both shown widths in proportion, and the chosen widths stay. E. Each maximum is min(480, (shell − 32 − minimum stage) / 2), which also lowers the catalogue's maximum below about 1350px. C. Collapse a panel when the widths leave too little room.
- **Recommendation:** D, with a minimum stage that the user picks, such as 320px.
- **Done when:** The user picks a rule, and both panels at their maximum leave the stage at least its minimum width.
