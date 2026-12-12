# The separators miss parts of the splitter pattern

- **Severity:** Low. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Updated:** 2026-12-11, from the branch `calummoore/resizer-right-panel-ab6b`: the panel separators now have `aria-controls`.
- **Added:** 2026-12-09, from review round 2 of pull request #797, the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`: two new problems of
  the check of finding 303, one with the same case in the check of finding 404.
- **Location:** `packages/ui/src/layers-tree/layers-separator.tsx`, the
  attributes of the Layers separator (`aria-label="Resize Layers"`,
  `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, and `aria-valuetext`),
  and `packages/ui/src/layers-tree/layers-tree.tsx`, the tree's section that
  the separator sizes. The catalogue's and the right panel's separators of
  `packages/ui/src/floating-panel/panel-resize.tsx` name their panel through
  `aria-controls` since the branch `calummoore/resizer-right-panel-ab6b`
  (review round 2, finding 12), so only the Layers separator remains.
- **Reason:** The orchestrator's final call of review round 2 deferred both
  gaps, the catalogue's separator is older than the branch that found them,
  and the value text needs one more observed height.

- **Terms:**
  - **Window splitter pattern:** the WAI-ARIA pattern for a separator that a
    reader moves. It gives `aria-valuenow` the separator's place,
    `aria-valuemin` and `aria-valuemax` the first pane's smallest and largest
    size, and `aria-controls` the pane that the separator sizes.
  - **Share:** the fraction of Inspect's split that the Layers tree may take.
    The shell keeps it, and the tree takes less while its open rows need
    less.
- **Background:**
  - The Layers separator splits Inspect's height between the Layers tree and
    the details. `docs/protocol/mokly-viewer-layers-layout.md`, section
    "Place And Size", says that the separator is named `Resize Layers`, that
    its value is the tree's share of the split in percent, and that its range
    is its measured bounds, with the value inside that range. The value rule
    is an implementor's design call of 2026-12-09, which rejected values in
    pixels; the orchestrator added the measured range in review round 2 of
    pull request #797.
  - While the open rows need less than the share, the tree draws shorter than
    its share, and the separator stands at the tree's bottom. In an 800px
    split with a 60px head, five rows end at about 24 percent while the value
    says 40, and one Up press of 16px then announces 22 percent.
  - Neither the Layers separator nor the catalogue's separator has
    `aria-controls`. The Layers section has no id
    (`packages/ui/src/layers-tree/layers-tree.tsx:90-95`), so a fix needs one
    from `useId`, as `frames-filter.tsx:132-133` does. The catalogue's `nav`
    takes an optional host `id` (`catalogue-navigation.tsx:157-165`), so a fix
    needs a fallback for a host that gives none.
  - The separator reads the drawn tree's height only when a key or a drag
    acts; its measured bounds state observes only the split and the head.
  - The first case of `packages/ui/tests/layers-separator.test.tsx` and
    `packages/ui/tests/catalogue-navigation-resize.test.tsx:50-81` pin the
    attributes.
- **Problem:** The Layers separator's value names the share, not its place, so
  a screen reader can announce a jump at the first key press. Neither
  separator names the pane that it sizes.
- **Impact if no action:** A screen reader user hears a value that does not
  match where the separator stands, and cannot learn from the separator which
  pane it sizes. The cost is low.
- **Root question:** How do the shell's separators tell assistive technology
  their place and the pane that they size, as the window splitter pattern
  does?
- **Options:**
  - **A.** Give both separators `aria-controls` with the id of the pane that
    they size: the Layers tree's section and the catalogue's column. Keep the
    share as the Layers value, and let `aria-valuetext` also say when the
    tree draws less than its share, such as `40 percent, 24 percent drawn`.
    Cost: the separator must also observe the drawn tree's height, and both
    tests change. Effort: Small.
  - **B.** A, and make the Layers value the separator's drawn place in
    percent. Cost: it reverses the implementor's call on the value, and a
    tree of fewer than three rows then has a value under the lower bound, so
    the range needs another rule. Effort: Small.
  - **C.** One separator control in `@mokly/ui` for both separators. It owns
    the drag, the keys, the double click, the range, and the splitter
    attributes, so each separator gets the pattern from one place. Cost: it
    changes the catalogue's separator, and the two differ in unit and bound
    source, so the shared part is the event handling. Effort: Medium.
- **Left out:** No change, because the gaps stay against the pattern that the
  separators follow.
- **Wider fix:** C. One control then gives every separator the pattern.
- **Previous examples:** The same review found that the Layers separator's
  range of 0 to 100 was out of reach of its moves, and fixed it.
- **Related:**
  - `plans/follow-ups/inspect-split-draws-outside-its-bounds.md`: the same
    separator's bounds, which its fix draws too. Neither item waits for the
    other.
  - `plans/follow-ups/package-pictures-act-like-controls.md`: a weak link.
    It changes the picture form of the same `ResizeHandle`.
- **Recommendation:** A. It names the pane with no change of the recorded
  value rule, and the value text closes the gap that a reader hears. C shares
  only the event handling, because the other separator already gives its own
  real range.
- **Action:** fix after merge, apply A, because the change touches the
  catalogue's separator outside the branch that found the gap.
