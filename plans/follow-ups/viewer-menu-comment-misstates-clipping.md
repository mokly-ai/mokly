# A menu stylesheet comment misstates slot clipping

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-04, from the finding check of finding 303 in the round 1 implementation review of the branch `calummoore/live-presence-cursors-implementation-degj`.
- **Location:** `docs/mockups/styles/product/viewer-canvas-menu.css` lines 8 to 11, the comment on the menu layer.
- **Reason:** The live presence change does not change this comment, so the fix belongs to its own branch.
- **Category:** Docs or spec.

- **Terms:**
  - **Menu layer:** the box at the root of a viewer drawing that holds an open menu of the bar, such as the account menu. Its class is `fo-canvas-menu-layer`.
  - **Bar slots:** the start, centre and end parts of the viewer's top bar, where the cloud draws its controls.
- **Background:**
  - The comment at `viewer-canvas-menu.css` lines 8 to 11 says that a desktop drawing opens each menu in a layer at the viewer's root, "as the live menu portals to the document root, because the bar's slots clip their content".
  - The portal reason holds: the live menu opens in a portal at the document root.
  - In the drawings, the publication group in the centre slot clips its content (`docs/mockups/styles/product/viewer-bar.css` lines 72 to 80). The package bar sets no `overflow` on its slots (`packages/ui/src/top-bar/top-bar.css`). No rule from the end slot, which holds the people and the account control, down to the presence controls sets `overflow`.
- **Problem:** The comment says that every slot of the bar clips its content, but only the centre slot does, and the menus open from controls in the end slot.
- **Impact if no action:** A reader of the stylesheet can take the clip as the reason for the root layer, and keep the layer when only the portal of the live menu needs it.
- **Root question:** What reason does the comment give for the menu layer at the viewer's root?
- **Options:**
  - **A.** Keep the clip clause, and narrow it to the centre slot, which is the only slot that clips. Effort: Small.
  - **B.** Remove the clip clause, and keep the portal reason alone, because the menus open from the end slot, which does not clip. Effort: Small.
- **Left out:** Fewer than three approaches are real, because the fix is the words of one comment. Drawing the menus inside the end slot would change the drawings, not the comment, and it would depart from the portal of the live menu.
- **Wider fix:** None. The `documentation` skill already says that a comment states only what the code holds, and this is one stale clause.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/menu-rows-take-no-link.md`: the same file. Its option B deletes the rules of the cloud menu rows from `viewer-canvas-menu.css`. The fixes do not conflict.
  - `plans/follow-ups/viewer-more-menu-targets-below-required-size.md`: the same file. `viewer-canvas-menu.css` gives More's rows their metrics, which that item measures. Its options A to D change the settings row menu and the workspace selector, and its option E keeps More's 34 px rows. Only its option F changes More's rows, when a Firna release lets More return to Firna's rows. The fixes do not conflict.
- **Recommendation:** B. The portal reason alone explains the layer, and a clause about the centre slot would explain nothing about menus that open from the end slot.
- **Action:** fix after merge, apply B, because the live presence change does not change this comment.
