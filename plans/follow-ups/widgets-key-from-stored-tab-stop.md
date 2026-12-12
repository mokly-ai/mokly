# Widgets key from a stored tab stop

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from review round 2 of pull request #797, the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`: the wider fix C of
  finding 301, with the two changes of its check.
- **Location:** `packages/ui/src/layers-tree/layers-rows.tsx` (`LayersRowsTree`,
  its tab stop `active` and the key handler, and `tabIndex` at line 190),
  `packages/ui/src/layers-tree/layers-keys.ts` (`layersKeyAction`),
  `packages/ui/src/panel-tabs/panel-tabs.tsx:121-134` (the panel tabs' key
  handler, which keys from the selected tab), and
  `packages/ui/src/tag-picker/tag-picker.tsx:139-150` and `:200-202` (the tag
  picker's chips, which key from `focusedIndex`).
- **Reason:** The helper changes the panel tabs and the tag picker outside the
  branch that found the class, and the one case of the defect that remains, the
  panel tabs under a held tab, is rare and has its own item.

- **Terms:**
  - **Widget with one tab stop:** a group of items that Tab reaches once, on
    the item with `tabIndex` 0, while arrow keys move between the items. The
    package has three: the Layers tree, the panel tabs, and the tag picker's
    chips.
  - **Roving tab stop:** the pattern in which the one tab stop moves with the
    focus from item to item.
- **Background:**
  - Review round 2 of pull request #797 found that the Layers tree read each
    key's row from its stored tab stop, not from the row that held the
    focus. After a selection change that the tree did not make, such as an
    Escape that steps up or a canvas click, the tab stop moved to the new
    marked row while the focus stayed. Enter then pressed another row.
  - The orchestrator's design call of 2026-12-09 fixed the tree: while a row
    holds the focus, a new selection's row takes the focus too, and a
    selection without a row leaves the focus and the tab stop on the focused
    row. So the focus, the tab stop, and the keys act on one row. The section
    "Pointer And Keys" of `docs/protocol/mokly-viewer-layers.md` states it.
  - The panel tabs key from the selected tab. Their selection follows their
    focus while the viewer owns the tab. Since 2026-12-11, a host can hold the
    tab through the viewer's `panelTab` prop: the viewer then only asks the
    host, so the focus moves and the selected tab stays, and a second arrow
    press starts again from the held tab. `plans/follow-ups/panel-strip-arrow-keys.md`
    records that case. The tag picker's host holds the focused
    chip as `focusedIndex` with `onFocusChange`, and an effect focuses
    `chips[focusedIndex]` at each change (`tag-picker.tsx:125-130`), so its
    focus follows its stored item; a chip that `renderChip` draws takes no
    tab stop (`:102-107`).
  - In the Layers tree, a selection's focus move uses `preventScroll`,
    because `useKeptMarkedRow` of `layers-keep.ts` scrolls the marked row,
    and a key move scrolls with `scrollRowIntoView`.
  - The keys are stated in `docs/protocol/mokly-viewer-layers.md`, section
    "Pointer And Keys", `docs/protocol/mokly-shell-design-tag-picker.md`,
    section "Focus And Keys", and `packages/ui/README.md` (the Layers tree
    and the tag picker). Their tests are `packages/ui/tests/layers-tree-keys.test.tsx`,
    `layers-tree-focus.test.tsx`, `panel-tabs.test.tsx`, `tag-picker.test.tsx`,
    and `tag-picker-focus.test.tsx`.
  - Each widget keeps its own rule. A new widget with one tab stop can key
    from a stored item again.
- **Problem:** No shared helper owns the roving tab stop, so each widget can
  part its focus from its key's item, as the Layers tree did and as the panel
  tabs do under a held tab.
- **Impact if no action:** The next widget with one tab stop can repeat the
  defect, and only a review finds it.
- **Root question:** How does each widget with one tab stop of `@mokly/ui`
  keep its focus, its tab stop, and its keys on one item?
- **Options:**
  - **A.** One roving tab stop helper in `@mokly/ui`. It reads each key's
    item from the focused element, and moves the tab stop with the focus. Its
    contract is the Layers rule: a new preferred item, such as a new
    selection, takes the tab stop, and, while the widget holds the focus, the
    focus too. The Layers tree, the panel tabs, and the tag picker's chips use
    it; the tag picker can join only if its host gives the helper its
    focused chip, else it stays out with its own effect. Cost: under the
    Layers rule, the panel tabs would move the focus when the host changes the
    selected tab while a tab holds the focus (`store.setPanelTab` at
    `packages/viewer/src/shell/workspace_selection_view.tsx:231` and
    `comparison_intent.ts:54`), a behaviour that no page states, so the
    helper's contract must say when a preferred item takes the focus.
    Effort: Medium.
  - **B.** Keep each widget's own rule, and add the Layers rule to the
    section "Development" of `packages/ui/README.md` as a rule for authors.
    Cost: the rule guides authors, but it stops no new widget from keying
    from a stored item. Effort: Small.
- **Left out:** A focus model with `aria-activedescendant` on the widget,
  because it needs a new focus ring and a check with screen readers for each
  widget, and the roving pattern already works.
- **Wider fix:** A. No widget with one tab stop can then key from a stale item.
- **Previous examples:** The Layers tree's keys before the fix of review round
  2 of pull request #797, and the panel tabs' keys under a held tab, which
  `plans/follow-ups/panel-strip-arrow-keys.md` records.
- **Related:**
  - `plans/follow-ups/panel-strip-arrow-keys.md`, same cause and same code, a
    shared wider fix: it fixes the panel tabs' key handler alone, and A here
    can take in its read of the focused button and its direction mapping.
    Whichever lands first, the other keeps both.
  - `plans/follow-ups/panel-strip-reveal-misses-cases.md`, same code: its
    option B makes the key handler focus with `preventScroll: true` and then
    reveal the tab, so the helper must keep that call.
  - `plans/follow-ups/layers-row-outline-outlives-row.md`: the same
    `LayersRowsTree`; its option D adds an effect on a change of `rows` beside
    the focus effects that A replaces. Neither item waits for the other.
  - `plans/follow-ups/layers-open-row-draws-every-child.md`: its option B,
    which draws only the rows near the view, changes the keys and the focus
    of the same rows, so a roving helper must handle a focused row that leaves
    the page.
  - `plans/follow-ups/tag-picker-ignores-frame-input.md`: a weak link. It
    names the picker's key handler, which A moves into the helper.
  - `plans/follow-ups/panel-strip-hidden-tab-takes-focus.md`, same code. Under its option B, every scripted focus of a panel tab passes `preventScroll: true`, so the helper of A here must keep that call.
- **Recommendation:** A. One helper removes the class from every widget with
  one tab stop.
- **Action:** fix after merge, apply A, because it changes two package widgets
  outside the branch that found the class, and the panel tabs' one case is rare
  and has its own item.
