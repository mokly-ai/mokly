# Inspect's split draws outside its bounds

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from review round 1 of pull request #797, the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`: finding 4 and its
  repeat 202, with the check of each. Updated on 2026-12-09 from review
  round 2 of the same pull request: the drawn share of finding 303 (option
  B), and the copied bound values of finding 304 (option D of its check).
- **Location:** `packages/ui/src/layers-tree/layers-tree.css:268-270` (the
  wide cap `max-height: var(--mbk-layers-share, none)`) and `:284-287` (the
  sheet's cap of 40%); `packages/ui/src/layers-tree/layers-separator.tsx`:
  the bound values `ROW_HEIGHT`, `TREE_END`, and `DETAILS_HEAD` (lines
  19-26), `measure` (the bounds), `useSplitBounds` (the measured bounds state,
  with its `ResizeObserver`), `percents` (the range and the value), and
  `moved` (a move inside the bounds);
  `packages/ui/src/layers-tree/layers-tree.tsx:86-88` (where the tree writes
  `--mbk-layers-share` at each render, a percentage of the host's share or
  `STARTING_SHARE`); `packages/ui/src/layers-tree/layers-head.tsx:69-73` (the
  element-details line, which makes the head taller),
  `packages/viewer/src/shell/store_inspect_split.ts:28-34` (`storedInspectShare`,
  which parses a stored share) and `:57-63` (`setInspectShare`, which sets the
  kept share),
  and `packages/viewer/src/standalone/preferences.ts:44` (the read of the
  stored share).
- **Reason:** The bug needs a kept share and a change of the split's height,
  or a short panel, which normal use seldom meets, so it waits for a branch
  after the merge.

- **Terms:**
  - **Split:** Inspect's body: the Layers tree at the top, a separator under
    it, and the details (Selection, Props, and Usage) below, which scroll
    apart.
  - **Share:** the fraction of the split's height that the tree may take.
    A standalone shell keeps it for each origin under
    `mokly:inspect-split:v1`, and an embedded viewer keeps it for the mount.
  - **Bounds:** the separator keeps the tree's head and three rows above it,
    and the Selection section's head below it.
- **Background:**
  - `docs/protocol/mokly-viewer-layers-layout.md`, section "Place And Size",
    requires the bounds, says that the split starts at two fifths, and says
    that the shell keeps the split as a share of the panel's body, so that
    it follows the window's height. The orchestrator chose the share on
    2026-12-09, because a height in pixels can pass a shorter window. The
    page also says that the separator's value is the tree's share of the
    split in percent.
  - The separator applies the bounds only to a move: `measure` computes the
    lower bound as the head's height, three 24px rows, and the 9px end of
    the rows' region, and the upper bound as the split less 32px, the
    Selection head. Where the bounds cross, the upper bound wins. A drag and
    the Up and Down keys go through `moved`, and Home and End take the bounds
    directly, so every move keeps them.
  - The implementor of the package tree made a design call on 2026-12-09:
    the package measures the split and bounds the share, because only the
    package can measure the bounds. Rejected: a share in pixels, and bounds
    in the host.
  - The stylesheet then draws the tree up to the share of the split's height
    with no bound. A double click restores the starting share without the
    bounds.
  - Review round 2 of pull request #797 gave the separator one measured
    bounds state on 2026-12-09: `useSplitBounds` measures the bounds at the
    first render and at each size change of the split and the head. The
    separator's range, Home, and End read it, the bounds round inward to whole
    percent, and the value is the share bounded into the range. The drawn
    tree does not read it yet.
  - The bound values copy the stylesheet: `TREE_END = 9` is the rows
    region's 8px bottom padding and the tree's 1px hairline of
    `layers-tree.css`, `DETAILS_HEAD = 32` is the Selection section's 14px
    padding and 18px head of `packages/ui/src/inspect-panel/inspect-panel.css`,
    and `ROW_HEIGHT = 24` is a row's height. A change of the stylesheet alone
    moves the drawn parts and leaves the bounds behind.
  - The catalogue's width, which the layout page names as the split's model,
    keeps its bound at each width (`useNavigationBounds` at
    `packages/viewer/src/shell/nav_resize.ts:92-113`, and
    `setNavigationMaximum` at `packages/viewer/src/shell/store_actions.ts:189-197`).
- **Problem:** The drawn split can leave the bounds in four cases, found by a
  read of the code and the CSS, not run in a browser:
  - A kept share at one window height and a shorter split later. A share at
    the lower bound of a 1300px split is about 0.11, and on a 650px split it
    gives the tree about 70px, its head and part of one row. A share near the
    upper bound of a 700px split, about 0.95, leaves the details about 15px
    of a 300px split, under the 32px Selection head.
  - A change of the head's height at the same window height. The head gains
    its element-details line, about 22px, while the usage is ready, so the
    lower bound rises.
  - The starting share of two fifths in a split under about 350px, with no
    kept share.
  - An embedded viewer's mount that changes its height without the window.
- **Screenshot:** The review asked for a picture of Inspect of a desktop
  screen page, after the separator moved to its lowest place in a tall
  window and the window then became short, with a box on the details region
  under the tree, which then hides the Selection head. It saved no picture.
- **Impact if no action:** After a change of the window, the screen, or the
  head, the tree can show no whole row, or the details can hide the
  Selection head, until the reader moves the separator again.
- **Root question:** How does the drawn split stay inside the separator's
  bounds after each change of the split's height or the head's height, for
  every share that it draws: kept, starting, or restored?
- **Options:**
  - **A.** Bound the drawn tree in the package with the measured bounds
    state that the separator already keeps. `useSplitBounds` is private to
    `layers-separator.tsx`, and `LayersSeparatorHandle` calls it, so move it
    into `LayersTree`, or pass its state up, so that the range, the value,
    and the drawn tree read one measure. It already observes the split and
    the head, and the separator's value already takes the bounded share.
    Bound every share that the tree draws: the kept share, the starting
    share, and the share of a double click. Write the bounded cap into the
    custom property that only the wide rule at `layers-tree.css:268-270`
    reads, `--mbk-layers-share`, not an inline `max-height`, which would beat
    the sheet's media rule at `:284-287`, so that the sheet keeps its cap of
    40% with no bounds, and keep the browser case "the phone's Inspect sheet
    draws no separator, and its tree takes up to two fifths of the sheet's
    body at each height, also with a share kept from a wide window" of
    `tests/browser/layers_tree.spec.ts` passing. Keep the host's share as the
    reader set it. Read the bound values from the drawn parts at the moment
    of the measure, as `measure` already reads the head: a row's height and
    the rows region's end for the lower bound, and the Selection head for the
    upper bound, so that `TREE_END` and `DETAILS_HEAD` go. They copy
    `layers-tree.css:16` (the hairline), `:57` (the 8px padding), and `:79`
    (the 24px row), and `packages/ui/src/inspect-panel/inspect-panel.css:14`
    (the 14px padding) and `:28` (the 18px head). State the rule for a value
    that a script and a stylesheet share in section "Development" of
    `packages/ui/README.md`. Add a package test with a split and a head that
    change their heights, with the `resize` and `renderSplit` helpers of
    `packages/ui/tests/layers-separator.test.tsx` and its case "a split or a
    head that changes its height measures the range again, which the value,
    Home, and End follow". Cost: the Selection head that the upper bound
    reads is a child that the host renders in `InspectSplit`, a tree with
    no rows has no row to measure, and the package tests stub more drawn
    sizes. Effort: Medium.
  - **B.** Let the package report its bounds as shares at each size change
    through a new callback, and let the host limit its kept share, as
    `setNavigationMaximum` limits the catalogue's width. It adds a public
    callback, a short window then changes the kept share, and the starting
    share stays unbounded. Effort: Medium.
  - **C.** Draw both bounds in the stylesheet: `min-height: 32px` on
    `.mbk-inspect-details`, so that the flex layout shrinks the tree first,
    and the wide cap
    `max(var(--mbk-layers-floor, 0px), var(--mbk-layers-share))`, with the
    share that the tree writes at each render,
    where the package writes the floor from a measure of the head at each
    change. Cost: the bound values live in the stylesheet and in
    `measure()`, the test must be a browser case, because happy-dom computes
    no layout, and the formula fails the test "the design palettes declare
    every token that a @mokly/ui stylesheet reads" of
    `tests/design_appearance.test.ts:252-284`: its `var(--mbk-layers-share)`
    has no fallback, and `--mbk-layers-floor` is no listed component
    parameter, so both need an entry with a neutral fallback.
    Effort: Small.
- **Left out:**
  - A bound when the standalone shell reads the stored share, because it
    runs before a head or a split exists to measure, and it misses a change
    during a visit, an embedded viewer, the head, and the starting share.
  - A CSS minimum for the details alone, because the lower bound stays open.
    C holds it as its upper half.
  - The kept value as a place between the bounds, because it changes the
    requirement that the shell keeps a share of the panel's body.
  - A split kept in pixels, which the call of 2026-12-09 rejected.
  - Bounds for the moves only, because the layout page keeps the rows and
    the Selection head in view at every height.
- **Wider fix:** A. One bound rule then serves the moves and the drawn split
  for each source of the share and each change of the split or the head.
- **Previous examples:** None found. The catalogue's width keeps its bound at
  each width.
- **Related:**
  - `plans/follow-ups/hidden-scroller-loses-reveal.md` and
    `plans/follow-ups/inspect-reveal-skipped-after-restore.md`: a weak link.
    They share the status line of `docs/protocol/mokly-viewer-layers-layout.md`,
    and each Done when removes its own part.
  - `plans/follow-ups/separator-misses-splitter-pattern.md`: the same
    separator's value and its `aria-controls`. Neither item waits for the
    other.
  - `plans/follow-ups/starting-values-in-script-and-css.md`: the same class of
    copied values in other package parts. Neither item waits for the other.
  - `plans/follow-ups/mockups-inspect-split-own-markup.md`: the mockups' own
    copy of this split, with the same cap and the sheet's 40%. Its option A
    makes the mockups render `InspectSplit`, which then takes the bounds of A
    here. Neither item waits for the other.
  - `plans/follow-ups/scroll-thumb-theme-role.md`: a weak link. It changes
    the `scrollbar-color` of `.mbk-inspect-details`, and option C here adds
    `min-height: 32px` to the same rule. Neither item waits for the other.
  - `plans/follow-ups/right-panel-tabs-share-one-scroller.md`: the same split
    and tab body. Its option B gives each tab body its own scroller, which
    keeps the split's height. Neither item waits for the other.
- **Recommendation:** A. It keeps one bound rule in the package, with the
  state that the separator already measures, where the
  implementor's call of 2026-12-09 above puts it, bounds the starting share that B
  leaves open, and its test runs in milliseconds.
- **Action:** fix after merge, apply A, because a rare product bug that is not
  High waits for a branch after the merge.
- **Done when:** the drawn split stays inside the separator's bounds after
  each change of the split's height or the head's height, for the kept, the
  starting, and the restored share; a test checks it; the bound values come
  from the drawn parts; and this item's part of the status line of
  `docs/protocol/mokly-viewer-layers-layout.md` is gone.
