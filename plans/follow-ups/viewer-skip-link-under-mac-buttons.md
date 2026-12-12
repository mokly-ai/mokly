# Viewer skip link shows under the Mac buttons

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from branch `calummoore/dragging-behavior-5j9f`, a problem that the finding checks of its review found outside the diff.
- **Location:** `packages/ui/src/shell-layout/shell-layout.css` (the `.mbk-skip-link` rules), `packages/desktop/src/window-buttons.ts` (the button position) and `docs/protocol/mokly-shell-design.md` (section Consumer-Tunable Custom Properties).
- **Reason:** The branch that found it changed the bar's drag region, not the skip link's place, so the fix belongs to its own branch.

- **Terms:**
  - **Window buttons:** the native macOS close, minimize and zoom buttons. The desktop app's window has no title bar, so they sit at the start of the viewer's top bar.
  - **Top-bar insets:** `--mokly-top-bar-inset-start` and `--mokly-top-bar-inset-end`, the public properties with which a host keeps the package's top bar clear of its window controls.
- **Background:** The viewer package draws a "Skip to content" link, `.mbk-skip-link`, as the first child of its root. While the link has keyboard focus, `shell-layout.css` shows it at `top: 8px` and `left: 12px`. The cloud sets the start inset to the width of the window buttons, and the top bar's padding follows it, but the skip link does not read the inset. `packages/desktop/src/window-buttons.ts` places the buttons near x 16, y 17.
- **Problem:** In the Mac app, the focused viewer skip link sits under the window buttons, which lie over its first letters. Checked from the CSS and the button position only, not on a Mac.
- **Impact if no action:** The buttons hide the start of the link's text, and a pointer press there can close, minimize or zoom the window instead of skipping to the content.
- **Root question:** How does the focused viewer skip link stay clear of a host's window controls?
- **Options:**
  - **A.** Start the focused link at `max(12px, var(--mokly-top-bar-inset-start, 0px))`, and mirror it with the end inset in a right-to-left locale. Add a browser check with the insets set. Effort: Small.
  - **B.** Show the focused link below the top bar, so that it never meets the window controls or the bar's drag region. It moves the link for every host and in the browser, which is a product decision. Effort: Small.
- **Left out:** A cloud rule that moves the package's link styles a package part, which the package's theming guide rules out. Only two distinct places exist for the link: in the bar after the inset, or below the bar.
- **Wider fix:** None. The insets are already the one public way to clear window controls, and option A makes the link follow them.
- **Previous examples:** Commit `618153c06` moved another Mac pointer target clear of a window region.
- **Related:**
  - `plans/follow-ups/cloud-skip-link-over-package-bar.md`, where option D makes the viewer link the first stop and needs this fix first.
  - `plans/follow-ups/layers-tree-assumes-left-to-right.md`: its option B gives the Browse shell a left-to-right root, which would change or remove the right-to-left mirror of A here. Neither item waits for the other.
- **Recommendation:** A. It uses the public insets that already exist and keeps the link where readers expect it.
- **Action:** fix after merge, apply A, because the diff of the branch that found it does not touch the skip link.
