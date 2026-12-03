# Compact search gap loses the window drag

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from branch `calummoore/dragging-behavior-5j9f`, review finding 6.
- **Location:** `packages/ui/src/top-bar/top-bar.tsx:149-218` (the search group before the end control and the host's end slot), `packages/ui/src/top-bar/top-bar.css` (the drag rule), `packages/ui/src/embedded-layout/embedded-layout.css:181-193` (the open compact search), `tests/browser/viewer_top_bar_window.spec.ts` (the compact-bar case) and `plans/follow-ups/mac-window-hands-on-checks.md`.
- **Reason:** The fix rule defers a Medium product bug with the likelihood Rare, and the fix changes the bar's markup order or its keyboard reach.

- **Terms:**
  - **Compact search:** the search row that opens over the whole viewer top bar at a viewer width of 560px or less. The parts under it stay mounted and laid out.
  - **Drag region:** a part of the page that moves a desktop window without a title bar. Since 2026-12-02 the package's top bar and its layout boxes have `-webkit-app-region: drag`, and every other element of the bar, the host slot containers included, has `no-drag`.
  - **Ordered region reader:** a test helper that takes the region of the last element in document order whose box holds a point, as Electron does. `packages/app/src/_tests_/mac-window/regions.ts` has one. That code is AGPL, and Mokly never depends on the cloud, so a Mokly test needs its own copy.
- **Background:** Electron 44.11.3 applies the drag rectangles in document order, and the later rectangle wins (`shell/browser/ui/drag_util.cc`). Chromium 152 collects them with a pre-order walk of the layout tree, skips a box whose `visibility` is not `visible`, and ignores paint order. The open search group comes before the end control and the host's `topBarEnd` slot in the document, so the covered slot's `no-drag` rectangle wins over the open search in the gap beside Close search. The package spec reads only the topmost element, so it reports `drag` there. The Mac window is at least 640px wide (`packages/desktop/src/window.ts:45`), so the compact search opens only near that width at about 120% page zoom.
- **Problem:** With the compact search open, a drag from the 8px gap beside Close search does not move the window, because the covered end slot decides that point. A host that leaves covered content marked `drag` could also take presses from Close search in the same way.
- **Impact if no action:** In a narrow, zoomed Mac window, a drag from that gap leaves the window in place. The open search's start padding still moves it.
- **Root question:** How does the open compact search, and not the parts under it, decide what a press does at each of its points?
- **Options:**
  - **A.** Hide only the covered end slot with `visibility: hidden` while the search is open, kept mounted and laid out. It also removes its controls from the tab order while covered. Effort: Small.
  - **B.** Place the open search layer after the covered controls in document order, and keep the closed bar's order and focus return. Check the gap and both buttons with a Mokly copy of the ordered region reader. Effort: Medium.
  - **C.** Set `visibility: hidden` on every part of the bar except the open search layer while it is open, kept mounted and laid out. No covered part then adds a rectangle, wherever it is in the document. Tab and assistive technology stop at the search's own controls, which also fixes `plans/follow-ups/compact-search-tab-reaches-covered-controls.md`. It changes what Tab reaches on `origin/main`, so it needs the user's approval and a sentence in `docs/protocol/mokly-viewer.md`. A focus return to a hidden host trigger fails while the search is open. Effort: Small.
- **Left out:** A higher stacking order fails the goal, because Chromium ignores paint order. Turning off the drag across the search row breaks the requirement that the bar's free room moves the window. `display: none` on the covered parts breaks the layout that the cloud cover check reads. Closing the 8px gap fails for a host whose covered content is taller than the field.
- **Wider fix:** C. It works for a covered part anywhere in the document order. B works only while the open layer stays the last box of the bar.
- **Previous examples:** Commit `618153c06` fixed the account avatar, another Mac pointer target that overlapping rectangles hid.
- **Related:** `plans/follow-ups/compact-search-tab-reaches-covered-controls.md`, the keyboard side of the same overlap. Option C fixes both. `plans/follow-ups/cloud-skip-link-over-package-bar.md` has the same cause, document order, for another surface.
- **Recommendation:** B. It fixes the drag without the user's approval and keeps the keyboard behaviour. C is the wider fix and needs the user's approval.
- **Action:** fix after merge, apply B, because the bug needs a narrow, zoomed Mac window and a press in an 8px gap.
