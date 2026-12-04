# Canvas mockups: three small drawing issues

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-21, from `calummoore/canvas-redesign-m15-mockup-fixes-phap`.
- **Location:** `examples/basic/design-library/panels/floating-panel.css:45`, `examples/basic/design-canvas-sections.css:62`, `examples/basic/design-library/inspector/layers-tree.css:60`, `examples/basic/design-canvas-inspect.css:132`, `docs/mockups/src/screens/design/site/home/viewer-compare.tsx`
- **Reason:** The Canvas mockup fix milestone found them, but its scope named other fixes.

- **Terms:**
  - **`--cv-line-strong`:** the Canvas mockup line colour for control edges, about 1.6:1 against the panel.
- **Background:** The Canvas Browse mockups draw floating panels, phone
  sheets and variant marks. The site mockup's home page draws the viewer's
  compare toolbar. Since 2026-12-03, Inspect in the mockups also draws the
  Layers tree above the details, and each has a scroll region of its own.
  `--cv-line-strong` is about 1.56:1 on the panel's surface in the light
  scheme and 1.83:1 in the dark one. The Layers separator's grip draws the
  same colour at `layers-tree.css:185`. A TODO of Milestone 19 of
  `plans/element-inspection.md` gives that grip a colour that meets 3:1.
- **Problem:**
  - Three scrollbar thumbs and the resting variant mark use
    `--cv-line-strong`, about 1.6:1, where meaningful control boundaries
    need 3:1. The thumbs are those of the panel's body
    (`floating-panel.css:45`), of the Inspect details
    (`design-canvas-sections.css:62`), and of the Layers rows
    (`layers-tree.css:60`).
  - The floating panel's `sheet` sample draws its close button over the word
    "Inspect".
  - On mobile, the home compare toolbar wraps "Side by side" onto two lines.
- **Impact if no action:** New mockups can copy the weak edges, and two
  drawings look broken.
- **Root question:** How do these three drawings meet the Canvas rules?
- **Options:**
  - **A.** Use `borderStrong` for the three thumbs and the variant mark, give
    the close button its own column in the sheet head, and let the compare
    toolbar scroll or shorten the label on phones. Effort: Small.
  - **B.** Fix them in the mockup milestone that decision 11 of the Canvas plan
    added. That plan merged with pull request #488 on 2026-11-24, and its
    milestone left these drawings as they are, so B is no longer open.
    Effort: Small.
- **Left out:** Treating the edges as decorative, because each marks a
  control.
- **Wider fix:** `plans/follow-ups/site-defect-classes-lack-site-wide-checks.md` holds the class-wide checks of the site and its mockups.
- **Previous examples:** The grabber fix in Milestone 15 of the Canvas plan.
- **Recommendation:** A. The milestone of B merged without these fixes, so a
  small mockup change applies them.
- **Action:** fix after merge, apply A, because the files are outside the
  scope of the branch that found the problems.
