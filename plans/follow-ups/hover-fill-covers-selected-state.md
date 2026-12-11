# A hover fill can cover a selected state

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from review round 2 of pull request #797, the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`: the wider fix D of
  finding 302, which its check proposed.
- **Location:** the hover rules of `@mokly/ui` that hand-write an exclusion
  of a selected state: `packages/ui/src/layers-tree/layers-tree.css:143-146`
  (`:not([data-layer-marked])` on the `:hover` selector at line 143; the
  static picture selector `.mbk-layer[data-layer-hovered]` at line 144 keeps
  the marked fill only by rule order, because the marked rule at `:151-156`
  comes later), `packages/ui/src/tag-chip/tag-chip.css:45-52`
  (`:not(.active)`), and `packages/ui/src/compare-modes/compare-modes.css:48-54`
  (`:not([aria-current="page"], [aria-pressed="true"])`) with the chips' rule
  at `:133-139`; and
  `packages/ui/src/icon-control/icon-control.css:25-40`, whose pressed fill
  wins over its hover fill only by the order of its rules.
  `packages/ui/README.md`, section "Development", whose rules for authors
  give the focus glow rule (lines 637-653) but no hover rule.
- **Reason:** The shared rule changes three component stylesheets and the tag
  chip's markup outside the branch that found the class, and those
  components do not meet the defect today.

- **Terms:**
  - **Hover fill:** the background that a control or a row takes under the
    pointer, mostly `--chrome-hover`, a neutral grey.
  - **Selected state:** a control's selected, pressed, current, or marked
    state, which draws its own fill, mostly `--cv-signal-soft`.
- **Background:**
  - Review round 2 of pull request #797 found that the Layers tree's hover
    rule `:is(a, [role="treeitem"]).mbk-layer:hover` was more specific than
    its marked rule, so a row that the reader had just pressed showed the
    grey hover fill until the pointer left. The orchestrator's design call of
    2026-12-09 made the selected fill win under the pointer, and the hover
    rule now leaves out the marked row. The section "Indent And Width" of
    `docs/protocol/mokly-viewer-layers-layout.md` states it.
  - Pull request #251 (`7edabc306`) fixed the same class on the tag chip:
    "the tag chip's hover fill applies only to a resting link or button, so
    hover never lowers a selection". `tests/browser/tag_chip_selection.spec.ts:22-49`
    protects it.
  - The compare tiles and chips leave their selected state out of the same
    hover fill. The icon button keeps its pressed fill only by rule order.
  - Each component hand-writes its exclusion, so a new component can forget
    it.
- **Problem:** The package has no shared hover rule, so a new hover rule can
  draw over a selected state, as the Layers tree's did.
- **Impact if no action:** A selected control can look unselected under the
  pointer in the next component that forgets the exclusion.
- **Root question:** How does every hover fill of `@mokly/ui` leave a
  selected, pressed, current, or marked element alone?
- **Options:**
  - **A.** One shared hover rule in `@mokly/ui`. It draws the hover fill, from
    a custom property that each component can set, only on a link, a button,
    or a tree row without `aria-selected="true"`, `aria-pressed="true"`, or an
    `aria-current` state. The hover rules of the Layers rows, the compare
    tiles and chips, the tag chip, and the icon button go. A selected form
    without an ARIA state, such as the tag chip's link at
    `packages/ui/src/tag-chip/tag-chip.tsx:42-53`, gets one. The README tells
    authors to use the rule. Check the computed fill of each hover state, and
    keep `tests/browser/layers_tree.spec.ts:52-62`, which checks that the
    marked row keeps its fill under the pointer. A static depiction draws a
    hovered row with `[data-layer-hovered]`, which has no `:hover`, so the
    shared rule takes that marker too. The other `:hover` rules of the
    package, such as `canvas-dock.css:70`, `inspect-panel.css:170`, and
    `panel-tabs.css:24`, join where their element has a selected state. The
    catalogue tree's `::before` fill and the separators' grips stay outside
    the rule. Cost: three component stylesheets and the tag chip's markup
    outside the branch that found the class, a new shared rule, and a check
    of each hover state. Effort: Medium.
  - **B.** A rule for authors in the style rules of `packages/ui/README.md`,
    beside the focus glow rule in section "Development": each hover rule leaves out the selected,
    current, pressed, or marked state of its element. It guides authors and
    reviews, but it stops no new hover rule. Effort: Small.
- **Left out:**
  - A hover layer that tints every fill, because it breaks the tag chip's
    tested rule that hover never lowers a selection.
  - A stylesheet lint or a test for the class, because A is a structural fix,
    and a new check needs the user.
- **Wider fix:** A. The class cannot recur in a component that uses the rule,
  and the rule reads the state that assistive technology already needs.
- **Previous examples:** The tag chip in pull request #251, and the Layers
  rows in review round 2 of pull request #797.
- **Related:**
  - `plans/follow-ups/package-pictures-act-like-controls.md`: a shared rule
    of the same kind. Its answer B of 2026-10-31 keeps the hover off picture
    forms, and A here keeps it off selected forms. A's element filter also
    keeps the fill off pictures, so one later branch can build both. Neither
    waits for the other.
  - `plans/follow-ups/focus-glow-inset-keeps-outer-outline.md`: a weak link. Its option B rewrites the focus paragraph of `packages/ui/README.md`, beside which option B here adds a rule. Neither item waits for the other.
- **Recommendation:** A. It removes the class for each component that uses the
  rule.
- **Action:** fix after merge, apply A, because it changes three components
  outside the branch that found the class, and they do not meet the defect.
