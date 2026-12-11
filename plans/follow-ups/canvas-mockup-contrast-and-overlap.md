# Canvas mockups: three small drawing issues

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-21, from `calummoore/canvas-redesign-m15-mockup-fixes-phap`.
- **Location:** `docs/design/design-library/panels/floating-panel.css:45`, `docs/design/design-canvas-inspect.css:145`, `docs/mockups/src/screens/design/site/home/viewer-compare.tsx`
- **Reason:** The Canvas mockup fix milestone found them, but its scope named other fixes.

- **Terms:**
  - **`--cv-line-strong`:** the Canvas mockup line colour for control edges, about 1.6:1 against the panel.
- **Background:** The Canvas Browse mockups draw floating panels, phone
  sheets and variant marks. The site mockup's home page draws the viewer's
  compare toolbar. Since 2026-12-03, Inspect in the mockups also draws the
  Layers tree above the details, and each has a scroll region of its own.
  `--cv-line-strong` is about 1.56:1 on the panel's surface in the light
  scheme and 1.83:1 in the dark one. Since 2026-12-09, the mockups' Layers
  tree renders the package tree of `@mokly/ui/layers-tree`, and Milestone 19
  of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-19-the-layers-tree) gave its separator's grip
  `--chrome-control-edge`, which meets 3:1. The review of that milestone, on
  2026-12-09, also moved the thumbs of the tree's rows and of Inspect's
  details to the control edge colour, in the package
  (`packages/ui/src/layers-tree/layers-tree.css:60` and `:277`) and in the
  mockups' details (`docs/design/design-canvas-sections.css:62`, now
  `--cv-border-strong`).
- **Problem:**
  - The scrollbar thumb of the panel's body (`floating-panel.css:45`) and the
    resting variant mark use `--cv-line-strong`, about 1.6:1, where
    meaningful control boundaries need 3:1.
  - The floating panel's `sheet` sample draws its close button over the word
    "Inspect".
  - On mobile, the home compare toolbar wraps "Side by side" onto two lines.
- **Impact if no action:** New mockups can copy the weak edges, and two
  drawings look broken.
- **Root question:** How do these three drawings meet the Canvas rules?
- **Options:**
  - **A.** Use `borderStrong` for the panel body's thumb and the variant mark, give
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
- **Related:**
  - `plans/follow-ups/design-copies-of-package-parts.md`: the resting variant mark of this item is the design copy `.cv-variant-mark` of the package `InspectVariants`. That item's option B renders the package part, which already uses `--cv-border-strong`, so it also fixes this edge.
  - `plans/follow-ups/design-canvas-parts-copy-package-parts.md`: the same
    code. Its options C and D make the design floating panel render the
    package `FloatingPanel`. The two sheet fixes here, the scrollbar edge and
    the close button's column, then move to the package sheet,
    `packages/ui/src/floating-panel/floating-panel.css`.
  - `plans/follow-ups/scroll-thumb-theme-role.md`: a theme role for scroll
    thumbs, which would give the panel body's thumb its colour.
  - `plans/follow-ups/docs-deny-package-canvas-parts.md`: the same panel body
    thumb, which the shipped panel does not draw.
- **Recommendation:** A. The milestone of B merged without these fixes, so a
  small mockup change applies them.
- **Action:** fix after merge, apply A, because the files are outside the
  scope of the branch that found the problems.
