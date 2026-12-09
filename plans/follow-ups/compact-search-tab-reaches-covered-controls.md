# Compact search lets Tab reach covered controls

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from branch `calummoore/dragging-behavior-5j9f`, a problem that a finding check of its review found outside the diff.
- **Location:** `packages/ui/src/top-bar/top-bar.tsx:149-218` and `packages/ui/src/embedded-layout/embedded-layout.css:181-193`.
- **Reason:** The branch that found it changed the bar's drag region, not the compact search's keyboard behaviour, and the fix changes what Tab reaches on `origin/main`.

- **Terms:**
  - **Compact search:** the search row that opens over the whole viewer top bar at a viewer width of 560px or less. The other parts of the bar, each host slot included, stay mounted and laid out under it.
  - **Window-drag regions:** the rectangles that move the Mac app's window. Electron reads them from the CSS property `-webkit-app-region` of the laid-out elements, which the bar sets at `packages/ui/src/top-bar/top-bar.css:38-52`. An `inert` part keeps its `no-drag` rectangle.
  - **Cloud cover check:** `markCoveredAreas` in `packages/app/src/layout/drag-covers.ts`, which `useCoveredDragAreas` in `packages/app/src/layout/covered-drag-areas.ts` runs in the Mac app. It reads the layout box of each cloud drag area, such as a host slot's `.fo-package-slot`, finds the element that covers it, and marks a covered area so that it stops moving the window.
- **Background:** `docs/protocol/mokly-viewer.md:185-186` requires the covered parts to stay mounted. The open search covers them with an absolute layer, but they stay in the tab order. In the cloud app, the host's end slot holds More on a narrow viewer.
- **Problem:** While the compact search is open, Tab from Close search moves focus to the covered end-slot control, More in the cloud, and Shift+Tab from the field moves focus to the covered centre slot. Focus then lands on a control that the search layer hides, which WCAG 2.2 success criterion 2.4.11, Focus Not Obscured, rules out. Read from the markup and the CSS, not checked with a screen reader.
- **Impact if no action:** A keyboard reader loses sight of the focused control while the compact search is open.
- **Root question:** How does focus stay on visible controls while the compact search covers the bar?
- **Options:**
  - **A.** Set `visibility: hidden` on every covered part while the search is open, kept mounted and laid out. Hidden controls leave the tab order. It also fixes `plans/follow-ups/compact-search-gap-loses-window-drag.md`. Effort: Small.
  - **B.** Mark the covered parts `inert` while the search is open. It needs a script in the top bar and keeps their window-drag rectangles. Effort: Small.
  - **C.** Trap focus inside the open search until Escape or Close search. It adds a focus trap for a non-modal row. Effort: Medium.
- **Left out:** `display: none` on the covered parts breaks the layout that the cloud cover check reads.
- **Wider fix:** A. It removes the covered controls from both the tab order and the window-drag regions.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/compact-search-gap-loses-window-drag.md`, the window-drag side of the same overlap.
  - `plans/follow-ups/compact-search-activation-item-is-stale.md`: the same files, `packages/ui/src/embedded-layout/embedded-layout.css:181-193` and `packages/ui/src/top-bar/top-bar.tsx`. That item corrects the description of the open compact search in another item. Neither item waits for the other.
  - `plans/follow-ups/compact-search-activation.md`: the same open compact search over the bar in `top-bar.tsx`. That item closes the search after a catalogue row opens an entry, and this item keeps focus off the covered parts while the search stays open. Neither item waits for the other.
- **Recommendation:** A. One CSS rule fixes both problems and keeps the parts mounted.
- **Action:** fix after merge, apply A, because the diff of the branch that found it does not touch the compact search's keyboard behaviour.
