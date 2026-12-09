# The palette rule misses the native checkbox

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from review round 2 of pull request #797, the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`: a new problem of the
  check of finding 502.
- **Location:** `packages/ui/src/prop-field/prop-field.css:53-58`, the Props
  checkbox with `accent-color: var(--mbk-accent-deep)`; and
  `docs/protocol/mokly-viewer-palette.md:185-190`, section "Recorded
  Contrast", the control rule.
- **Reason:** The checkbox and the older words of the rule are older than the
  branch that found the gap.

- **Terms:**
  - **Control rule:** the sentence of the palette page that says which
    colours control outlines, grips, field borders, focus rings, and the
    scroll thumbs that the shell colours use.
  - **Native checkbox:** an `input type="checkbox"` that the browser draws.
    `accent-color` sets its checked fill, and the browser draws its box
    outline in its own look.
- **Background:**
  - The control rule says: "Every control outline, grip, field border and
    focus ring, and each scroll thumb that the shell draws in its own colour,
    uses `--chrome-control-edge` or `--mbk-accent-deep` instead. A scroller
    that keeps the browser's own scrollbar is outside this rule." Review round
    2 of pull request #797 added the sentence on the browser's scrollbar on
    2026-12-09.
  - The Props checkbox of a boolean prop draws the browser's own box outline
    under `accent-color: var(--mbk-accent-deep)` with a 16px size
    (`prop-field.css:55-57`). Its box outline is not `--chrome-control-edge`.
    WCAG's non-text contrast leaves out a component whose look the browser
    sets and the author does not change. `accent-color` changes only the
    checked fill, and the size does not change the outline's colour, so the
    exception can cover the outline; nobody measured that outline's contrast
    against the field's surface in Light and Dark.
  - The package already draws its custom checkboxes, such as the switches of
    `frames-filter.tsx` and `compare-modes.tsx:155-162`, as a transparent
    native input over a drawn mark (`frames-filter.css:4`).
- **Problem:** The control rule names every control outline, so it is false
  for the native checkbox, whose outline the browser draws. The sentence on
  the browser's scrollbar does not cover it.
- **Impact if no action:** A review can report the checkbox as a broken rule,
  or a branch can restyle it to meet a rule that its own exception should
  cover.
- **Root question:** Does the control rule cover the outline of a native
  control that the browser draws?
- **Options:**
  - **A.** Widen the exception: a control that keeps the browser's own look,
    such as a native checkbox or a scrollbar, is outside the rule, and its
    look stays the browser's. Cost: the exception must say that
    `accent-color` keeps the browser's look, and a later check of the
    outline's contrast can still argue it. Effort: Small.
  - **B.** Draw the checkbox's box in `--chrome-control-edge`, as the
    package's switches draw a mark over a transparent native input, so the
    rule holds. Cost: the drawn box needs its checked, focus, disabled, and
    forced-colours states, and the Props field changes its look. Effort:
    Medium.
- **Left out:** No change, because the page then states a rule that the code
  breaks.
- **Wider fix:** A. One exception covers every native control that keeps the
  browser's look.
- **Previous examples:** The same review found that the control rule claimed
  every scroll thumb, and narrowed it to the thumbs that the shell colours.
- **Related:**
  - `plans/follow-ups/scroll-thumb-theme-role.md`: the same control rule and
    its exception for the browser's scrollbar. Neither item waits for the
    other.
  - `plans/follow-ups/right-panel-tabs-share-one-scroller.md`: a weak link.
    It restates the exception of the control rule that A widens.
- **Recommendation:** A. It states the rule that the code meets, with no
  change of the look.
- **Action:** fix after merge, apply A, because the checkbox and the rule are
  older than the branch that found the gap. A narrows the control rule for one
  more native control, an edge case of the rule that the orchestrator of the
  element inspection plan settled for scrollbars on 2026-12-09 (a scroller
  that keeps the browser's own scrollbar is outside the rule, because WCAG's
  non-text contrast leaves out a component whose look the browser sets), so
  it needs no new decision of the user.
