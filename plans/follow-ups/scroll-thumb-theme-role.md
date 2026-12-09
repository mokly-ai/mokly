# Scroll thumbs have no theme role

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from review round 1 of pull request #797, the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`: the wider fix C of
  finding 201, with option E of its check.
- **Location:** `packages/ui/scripts/palette-roles.mjs:80-100`, the shell's
  roles, where `--chrome-border-strong` (line 91) and `--chrome-control-edge`
  (line 92) are made; `packages/ui/src/theme/theme.css`, the generated
  theme; `packages/ui/src/layers-tree/layers-tree.css:60` and `:277`, the two
  shipped scroll regions that set `scrollbar-color` by hand;
  `examples/basic/design-canvas-sections.css:62` and
  `examples/basic/design-library/panels/floating-panel.css:45`, the mockups'
  thumbs; `docs/protocol/mokly-viewer-palette.md`, section "Recorded
  Contrast", the control rule; and `packages/ui/tests/layers-tree-contrast.test.ts`,
  which checks the contrast of the two shipped thumbs.
- **Reason:** The fix changes the palette generator and the generated theme,
  outside the files of the branch that found it, and that branch's review
  deferred it.

- **Terms:**
  - **Thumb:** the part of a scrollbar that shows the scroll position and
    that the reader drags.
  - **Control edge colour:** the theme role `--chrome-control-edge`, `#626a64`
    in Light and `#71717a` in Dark, for control outlines, grips, and scroll
    thumbs.
  - **Hairline colour:** the theme role `--chrome-border-strong`, `#cdcfcd` in
    Light and `#46464b` in Dark, for decorative dividers.
- **Background:**
  - `docs/protocol/mokly-viewer-appearance.md`, section "Palette And
    Ownership", asks 3:1 for required control graphics, and asks the theme
    for scrollbar values. Since 2026-12-09, the control rule of
    `docs/protocol/mokly-viewer-palette.md` names the scroll thumb: every
    control outline, grip, field border, and focus ring, and each scroll
    thumb that the shell draws in its own colour, uses
    `--chrome-control-edge` or `--mbk-accent-deep`. A scroller that keeps
    the browser's own scrollbar is outside the rule. The catalogue column,
    the panel body of Browse and Changes, the tag picker's chips, and the
    host slots of the embedded layout keep the browser's scrollbar, which
    the theme's `color-scheme` draws in its Light or Dark look.
  - The branch that added the Layers tree, `calummoore/element-inspection-layers-tree-m19-igr2`,
    gave the Layers rows and Inspect's details each their own scroll region
    with a thin thumb. They first drew the hairline colour, about 1.57:1 on
    the Light panel and 1.83:1 on the Dark panel. Its review on 2026-12-09
    made them draw the control edge colour, 5.58:1 and 3.56:1, as the
    separator's grip does, made the mockups' details thumb draw
    `--cv-border-strong`, and added a test that checks 3:1 for the two
    shipped thumbs in both schemes.
  - Each stylesheet still picks its thumb colour by hand. The theme has no
    thumb role, and no test checks a new `scrollbar-color`. The mockups'
    panel body draws a hairline thumb (`--cv-line-strong`) that the shipped
    panel body does not draw.
  - `scrollbar-color` inherits, and `scrollbar-width` does not.
- **Problem:** The next styled scroller of the shell picks its thumb colour
  by hand again, as the Layers regions first took the hairline colour to
  match the mockups.
- **Impact if no action:** A new scroll region can again draw a thumb under
  the 3:1 of a control graphic, and only a review finds it.
- **Root question:** How does each scroll thumb that the shell draws in its
  own colour get a colour that meets the control rule without a choice by
  hand?
- **Options:**
  - **A.** Add a theme role for scroll thumbs to `palette-roles.mjs`, with the
    value of the control edge colour, run `npm run palette:generate`, and
    record the role with its 3:1 minimum in the palette page, and name it in
    the control rule of the section "Recorded Contrast" in place of
    `--chrome-control-edge` for scroll thumbs. The package's two regions and
    the mockups' thumbs then use the role, and `layers-tree-contrast.test.ts`
    reads the role. Effort: Medium.
  - **B.** Let the theme own the thumb of every scroller of the shell: the
    palette generator writes `scrollbar-color` in the control edge colour
    over a transparent track on each shell root, so it inherits to every
    scroller, also on the mockups' artboards. The package and the mockups
    delete their own thumb colours, and each scroller keeps its own width
    rule. The preview surfaces that set their own `color-scheme`, such as
    `.mbk-frag` and `.mb-viewport`, reset the colour to `auto`, so a
    preview's scrollbars follow the preview. Cost: every scroller of the
    shell, such as the catalogue and the panel body of Browse and Changes,
    changes from the browser's scrollbar to the styled thumb, so it needs a
    design call on that look; a host's slot content inherits the colour, as
    the appearance page allows. Effort: Medium.
  - **C.** Add a test to `tests/design_boundaries.test.ts` that rejects a
    hairline colour in every `scrollbar-color`. It detects the case and does
    not remove it, and a new check of the class needs the user. Effort:
    Small.
- **Left out:** Thumbs in the hairline colour with an exception in the palette
  page, because it changes a requirement that the review settled, and the
  thumbs then stay under 3:1.
- **Wider fix:** B. Every scroller then takes its thumb from the theme, so a
  new scroller needs no colour rule.
- **Previous examples:** The separator's resting grip of the Layers tree drew
  the hairline colour until the same branch moved it to the control edge
  colour.
  `plans/follow-ups/canvas-mockup-contrast-and-overlap.md`: the mockups'
  thumbs.
- **Related:**
  - `plans/follow-ups/palette-rule-misses-native-checkbox.md`: the same
    control rule, whose exception for a native control that item widens.
  - `plans/follow-ups/inspect-split-draws-outside-its-bounds.md`: a weak link.
    Its option C adds `min-height: 32px` to `.mbk-inspect-details`, whose
    thumb A here changes. Neither item waits for the other.
  - `plans/follow-ups/canvas-mockup-contrast-and-overlap.md`: the mockups'
    panel body thumb at `examples/basic/design-library/panels/floating-panel.css:45`
    stays under 3:1. A here or B fixes it too.
  - `plans/follow-ups/mockups-inspect-split-own-markup.md`: its option A
    deletes the mockups' `.cv-ins-details` rule, which holds a thumb that A
    and B here change. Neither item waits for the other.
  - `plans/follow-ups/design-panels-scroll-only-in-chromium.md`: a weak link.
    Its option B changes the same two mockup scroll rules.
  - `plans/follow-ups/docs-deny-package-canvas-parts.md`: the mockups' panel
    body draws a thumb that the shipped panel does not draw.
  - `plans/follow-ups/right-panel-tabs-share-one-scroller.md`: its option B
    adds a scroll region for each tab body, which then needs a thumb colour.
- **Recommendation:** A, which the final call of the review chose on
  2026-12-09. One role with a recorded minimum gives each stylesheet the right
  value, with no change of the look of the other scrollers. B is not blocked:
  no rule of the user reserves it, but it changes the look of every scroller
  of the shell, which no requirement settles. A branch that takes this item
  can choose B with a design call on that look, and A's role is then the
  value that B writes.
- **Action:** fix after merge, apply A, because it changes the palette
  generator, the generated theme, and the palette page outside the branch
  that found it.
