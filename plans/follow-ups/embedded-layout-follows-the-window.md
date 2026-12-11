# A narrow embedded viewer keeps the wide layout

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Wider fix and outside the scope.
- **Added:** 2026-12-11, from the branch `calummoore/resizer-right-panel-ab6b`, review round 2, finding 9 (option C) and its check.
- **Location:** `packages/ui/src/floating-panel/floating-panel.css` and the other `@mokly/ui` stylesheets (the 56.25rem window query), `packages/viewer/src/shell/layout_breakpoint.ts`, `docs/protocol/mokly-shell-device-chrome.md:103`.
- **Reason:** The layout switch on the window width is on `origin/main`, and its allocation rule waits for `plans/follow-ups/panels-can-cover-the-canvas.md`.

- **Problem:** The wide and compact layouts follow the window width, not the shell. An embedded viewer 440px wide in a 1440px window keeps the floating panels, and the panels take most of it. The device chrome spec says that the shell has the 900px breakpoint.
- **Task:** Pick the layout from the shell's own width, as the embedded top bar does, for both panels, the stage, and the dock, or correct the spec to name the window.
- **Related:** `plans/follow-ups/panels-can-cover-the-canvas.md`: the same space rule.
