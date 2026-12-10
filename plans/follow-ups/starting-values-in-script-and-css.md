# Starting values live in script and CSS

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from review round 2 of pull request #797, the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`: new problems of the
  checks of findings 304 and 405, and option E of the check of 304.
- **Location:**
  - The swipe divider's start: `SWIPE_START = 50` at
    `packages/ui/src/swipe-divider/swipe-divider.tsx:22`, and the fallback
    `var(--mbk-frame-split, 50%)` at
    `packages/ui/src/canvas-comparison/canvas-comparison.css:65`.
    `FrameComparison` writes `--mbk-frame-split` only when its host passes a
    `split` (`packages/ui/src/canvas-comparison/canvas-comparison.tsx:99-102`).
    The viewer keeps the start as its own state, from `SWIPE_START`
    (`packages/viewer/src/shell/comparison_canvas_parts.ts:65` and `:69`),
    and `comparison_stack.tsx:70` passes it only in Swipe.
  - The catalogue's starting widths, 252px from the 73.75rem panel step up
    and 224px below it: `STARTING_WIDTH = 252` at
    `packages/ui/src/catalogue-navigation/navigation-resize.tsx:11`,
    `STARTING_NAVIGATION_WIDTH` at `packages/viewer/src/shell/canvas_layout.ts:13`,
    and the fallbacks of `--mbk-nav-width` at
    `packages/ui/src/floating-panel/floating-panel.css:59` and `:98`, and
    `packages/ui/src/shell-layout/shell-layout.css:89` and `:117`. A fifth
    fallback, `var(--mbk-nav-width, 248px)` at
    `packages/ui/src/catalogue-navigation/catalogue-navigation.css:9`, gives
    a column outside a floating panel 248px, a value that no script declares;
    the floating layout hides it with `width: auto` at
    `shell-layout.css:145-147`.
  - The mockups' own copies: `SWIPE_SPLIT = 50` at
    `examples/basic/specs/design/library/canvas/frame_compare.tsx:14`, and
    `var(--cv-layers-share, 40%)` at `examples/basic/design-canvas-sections.css:42`.
  - `packages/ui/README.md`, section "Development", the rules for authors.
- **Reason:** These copies are older than the branch that found the class,
  which fixed only the Layers tree's copy.

- **Terms:**
  - **Starting value:** the value that a resizable or movable part takes
    before the reader moves it, such as the place of the swipe divider or the
    catalogue's width.
  - **Neutral fallback:** a `var()` fallback that repeats no script value,
    such as `none` or `1`, because the component writes the property at each
    render.
- **Background:**
  - Review round 2 of pull request #797 found that the Layers tree's
    starting share had two declarations: `STARTING_SHARE` in the script and
    the fallback `0.4` in the stylesheet. Its fix made the tree write its
    share at each render, and gave the stylesheet the neutral fallback
    `none`. `var(--mbk-indent, 0)` of the catalogue tree is an
    older case of a neutral fallback.
  - The swipe divider and the catalogue's width keep the same copy. A change
    of the script constant alone draws the old value until the script writes
    the property.
  - The catalogue's starting width follows the 73.75rem panel step, which a
    render that runs no script, such as a static depiction, cannot follow, so
    its stylesheet fallbacks may have to stay.
  - `tests/design_appearance.test.ts` requires a fallback for each component
    parameter that `tests/helpers/design_component_parameters.ts` lists.
    `--mbk-frame-split` is not in that list, and no design stylesheet imports
    `canvas-comparison.css`, so the test does not check that fallback.
- **Problem:** Each starting value has declarations in the script and in the
  stylesheet, and nothing checks that they agree.
- **Impact if no action:** A later change of a starting value must find each
  copy, and a missed copy draws the old value.
- **Root question:** Where does each starting value of a package part live,
  so that the script and the stylesheet read one value?
- **Options:**
  - **A.** The rule of the Layers fix, for each part: the component writes
    the property at each render from its constant, and the stylesheet keeps
    a neutral fallback. State the rule in section "Development" of
    `packages/ui/README.md`. Apply it to the swipe divider, whose
    `FrameComparison` then writes `SWIPE_START` when its host passes no
    split. For the catalogue's width, keep the fallbacks that a static
    depiction needs, record why, and correct the 248px fallback. Cost: the
    swipe divider's component and the catalogue's stylesheets change, and a
    reviewer applies the rule, because no check finds a repeated value.
    Effort: Medium.
  - **B.** A test that compares each stylesheet fallback with its script
    constant. It detects the drift and keeps both copies, and a new test for
    the class needs the user, so it is blocked until the user chooses it.
    Effort: Small.
- **Left out:** A build step that writes the stylesheet's values from one
  module, as `npm run palette:generate` writes the theme, because it adds a
  generator and a drift check for a few numbers.
- **Wider fix:** A. Its README rule also covers the next shared value.
- **Previous examples:** The Layers tree's starting share, which review round 2
  of pull request #797 fixed.
- **Related:**
  - `plans/follow-ups/inspect-split-draws-outside-its-bounds.md`: the other
    copied values of the Layers tree, its bound values. Neither item waits for
    the other.
  - `plans/follow-ups/mockups-inspect-split-own-markup.md`: the mockups'
    copy of the Layers starting share, which its option A removes.
  - `plans/follow-ups/shell-breakpoint-source-claims.md`: a weak link. The
    catalogue's starting widths follow the 73.75rem panel step, which the
    script and the stylesheets also declare apart.
  - `plans/follow-ups/highlight-label-size-has-no-package-home.md`: the same pattern for the drawn size of a highlight label, which its option C writes as custom properties. Neither item waits for the other.
- **Recommendation:** A. It removes the copy where a render writes the value,
  and records why the catalogue's fallbacks stay.
- **Action:** fix after merge, apply A, because the copies are older than the
  branch that found the class.
