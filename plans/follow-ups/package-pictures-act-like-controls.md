# Package pictures look like working controls

- **Severity:** Low. **Likelihood:** Common. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-10-30, from the branch `calummoore/mokly-ui-controls`, review finding 4 and two problems outside its scope.
- **Location:** `packages/ui/src/catalogue-tree/catalogue-tree.css:59` and `:73`, which style the tree row picture of `packages/ui/src/catalogue-tree/tree-link.tsx`; `packages/ui/src/catalogue-navigation/catalogue-navigation.css:251` and `:274`, which style the separator picture of `packages/ui/src/catalogue-navigation/navigation-resize.tsx`; `packages/ui/src/icon-control/icon-control.css:17` and `:25`.
- **Reason:** The user chose B on 2026-10-31 as follow-up work. Its shared
  marker spans the picture forms of all five shell views pull requests.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Static depiction:** a page that draws the shell without running a
    script, such as an artboard of the design catalogue under
    `examples/basic/specs/design`.
  - **Picture form:** the element that a `@mokly/ui` component draws for a
    control in a static depiction when the control has no address: usually a
    `span`, often with `role="img"`. It looks like the control and does
    nothing.
  - **Action feedback:** the pointer cursor, the hover fill, and the press
    style that tell a reader that an element acts.
- **Background:**
  - Each package control that a static depiction draws has a link form for
    an address and a picture form without one. Examples are the top bar's
    brand, the canvas section's path chip, the tag chip, the tag
    button, the navigation filter options, Collapse all, the tree rows, and
    the navigation separator.
  - Each control's stylesheet gives its class the action feedback, so the
    picture form gets it too unless a rule limits the feedback to links and
    buttons.
  - The class has been fixed one picture at a time. Commit `e4c6d2c8` and
    commit `14c6f9ec` gave five pictures, such as `span.mbk-pathchip`, the
    default cursor. The bar's menu picture left with the menu in Milestone 11. On 2026-10-30 the branch
    `calummoore/mokly-ui-controls` limited the tag chip's and the tag
    button's pointer and hover fill to `:is(a, button)`.
  - Chrome confirms two pictures that still act like controls:
    - The tree row picture, drawn for a row without an address, takes
      `cursor: pointer` and the accent hover fill from `.mbk-nav-row`.
    - The separator picture, drawn when the navigation column is not
      operable, takes `cursor: col-resize` and the hover glow from
      `.mbk-nav-resize`. The responsive samples of the design library show
      it, through
      `examples/basic/specs/design/library/chrome/catalogue-navigation.view.tsx:99-100`
      and the package rule at
      `packages/ui/src/catalogue-navigation/catalogue-navigation.css:256`.
  - `.mbk-icon-button` gives every element form the pointer and a hover fill.
    A future picture of an icon control would inherit them.
- **Problem:** A picture that does nothing shows the pointer and a hover
  fill, so a reader expects it to act. Each new picture form repeats the
  defect unless its author remembers a per-control rule.
- **Impact if no action:** Readers of the design catalogue and other static
  hosts get false action feedback from the tree rows and the separator, and
  later pictures repeat it.
- **Root question:** How does every picture form of the package show that
  it does not act?
- **Options:**
  - **A.** Fix the two remaining pictures one at a time: give the pointer
    and the hover rules of `.mbk-nav-row` and `.mbk-nav-resize` only to their
    link and handle forms. Effort: Small.
  - **B.** One shared picture rule: every picture form carries one package
    marker, such as the class `mbk-picture`, whose rule sets
    `pointer-events: none` and `cursor: default`. No hover or press rule then
    reaches a picture. A picture loses its `title` tooltip, such as the
    Refresh picture of `packages/ui/src/compare-modes/compare-modes.tsx:55`.
    Effort: Large.
- **Left out:** A disabled button for each picture, because Chrome still draws
  the pointer and the hover fill on it with these sheets, and it tells a
  screen reader that the control is unavailable. A marker that sets only the
  cursor, because it cannot undo each control's own hover fill. A test or a
  lint for the class, because B removes the cause.
- **Wider fix:** B.
- **Previous examples:** Commits `e4c6d2c8` and `14c6f9ec`, and the tag chip
  and tag button fixes of 2026-10-30.
- **Related:**
  - `plans/follow-ups/design-canvas-parts-copy-package-parts.md`: the same picture forms. Its options B, C and D make the design views draw the picture forms of `@mokly/ui`, such as the compare modes with `interactive={false}`. The one picture rule of B here then styles them in the design views too. They do not conflict.
  - [hover-fill-covers-selected-state.md](./hover-fill-covers-selected-state.md): a shared rule of the same kind for the hover of selected forms, whose element filter also keeps the fill off pictures. One later branch can build both. Neither waits for the other.
  - [separator-misses-splitter-pattern.md](./separator-misses-splitter-pattern.md): a weak link. It changes the same `ResizeHandle`, whose picture form this item changes.
- **Recommendation:** B. One rule then covers every picture, also the ones
  that later components add.
- **Answer:** On 2026-10-31 the user chose B.
- **Action:** fix after merge, apply B, because the marker spans every
  picture form of the shell views stack, which lands in five pull requests.
