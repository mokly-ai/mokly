# Canvas fixtures choose aggregate row targets

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-25, from the branch
  `calummoore/storybook-milestone-1a-canvas-mockups-omnr`, review round 1,
  finding 3. The branch split off the wider catalogue fix from its direct fix.
- **Location:**
  - `examples/basic/specs/design/canvas/parts/catalogue.tsx:105-134`, where
    `CanvasCatalogue` gets each row's destination.
  - `examples/basic/specs/design/canvas/stories/parts/branch.ts:167-205` and
    `:228-243`, where the stories branch sets the Menu's rows and targets.
  - `examples/basic/specs/design/canvas/components/parts/branch.ts:86-102`
    (`ACTION_ROWS`), `:144-161` (`REMOVAL_BRANCH_ROWS`), and `:208-248`
    (`REMOVAL_TARGETS` and `removalChanges`), the shared Action rows and
    removal targets.
  - `examples/basic/specs/design/parts/variant_nav_data.ts:26-68` and
    `examples/basic/specs/design/canvas/outcomes/parts/removed_branches.ts:142-152`,
    the rows and targets of Welcome's variant group.
  - `examples/basic/specs/design/library/chrome/catalogue-navigation.tsx:22-46`,
    the row schema.
  - `examples/basic/specs/design/library/chrome/catalogue-navigation-sections.ts:96-119`
    and
    `examples/basic/specs/design/library/chrome/catalogue-navigation.view.tsx:60-67`,
    which derive the variant mark and current row.
  - The Action and Menu link expectations: the `links` entries of
    `tests/fixtures/design/expectations.json` within `mbk-nav` whose
    `namePattern` starts with `^Action` or `^Menu`. Their `source` paths are
    `design/canvas/components/removed/consumer` and `/consumer-changes` for
    the Action, and `design/canvas/stories/storybook/added`,
    `design/canvas/stories/failed`, `/failed/changes`, and `/failed/inspect`
    for the Menu.
  - [Changes Rows](../../docs/protocol/mokly-variant-navigation.md#changes-rows),
    [Tree](../../docs/protocol/mokly-shell-design-navigation.md#tree),
    [Transitions](../../docs/protocol/mokly-shell-design-catalogue.md#transitions),
    [Navigation Controls](../../docs/protocol/mokly-design-links-navigation.md#navigation-controls),
    [Screen Variants](../../docs/protocol/mokly-design-links-navigation.md#screen-variants),
    [Component Pages](../../docs/protocol/mokly-component-design.md#component-pages),
    and [Storybook Stories](../../docs/protocol/mokly-component-design-inventory.md#storybook-stories).
- **Reason:** The shared fix also reaches the removal mockups outside the
  Storybook stories branch, where a separate item covers the link decision.

- **Source:** Review.
- **Category:** Mockup.
- **Terms:**
  - **Changes filter:** The catalogue filter that lists changed, added, moved,
    and removed entries. The All filter lists the whole catalogue.
  - **Aggregate row:** An unmodified parent row that Changes shows because
    one of its variants is in Changes.
  - **Picture:** A drawn control without an address, used when no artboard
    shows its outcome.
  - **Artboard:** One mockup page that shows a specific viewer state.
  - **Branch fixture:** The rows and targets for a depicted branch, a sample
    catalogue with its own changes.
- **Background:**
  - The rule of 2026-12-02 in
    [Changes Rows](../../docs/protocol/mokly-variant-navigation.md#changes-rows)
    opens the parent entry from its catalogue row. The Variants list of the
    Browse tab opens individual variants. Cal chose on 2026-12-02 and
    2026-12-03 that the right panel has the tabs Browse, Inspect, and Changes,
    and that the Browse tab holds Variants. The parent's dot comes from its
    variants.
    The unmodified parent adds no change to the count. The [Tree rule](../../docs/protocol/mokly-shell-design-navigation.md#tree)
    permits the Changes filter to stay selected while the active row remains
    visible.
  - `tests/browser/comparison_variants.spec.ts:56-80` checks the parent route,
    variant mark, and filter. `tests/browser/serve_removed_evidence.spec.ts:188-201`
    checks the mark and the Variants label when the only variant was removed.
  - `CanvasCatalogue` gives the active row the shown artboard. Each other row
    takes its key's entry in the view's `targets`, or its own `to`. A row
    without either is a picture. Navigation Controls keeps the panel tab
    where the entry has an artboard on it. Transitions keeps links inside
    the depicted branch.
  - The design library derives `changedVariants` and the parent's current
    state from the child records. The active key and links to the shown
    artboard also participate in the current-state check.
  - Three branches have an aggregate row. The Menu opens its own Changes
    filter artboard, `design/canvas/stories/storybook/changes-filter`, from
    every tab, also from Expanded's Changes tab. The Menu's page has no
    Inspect or Changes artboard, so that artboard shows the Browse tab, which
    Cal chose on 2026-12-03 beside Inspect and Changes. Welcome stands for
    its removed variant Save failed. Its row is a picture on that separate
    branch, whose All filter is also a picture.
  - The removal branch reuses `ACTION_ROWS` from the Action and direct-change
    branches, where the parent itself changed. On the removal branch, the
    Action is unmodified and Compact is removed. Commit `a52bb078a` (#646)
    added the Action link to Compact for both tabs on 2026-12-02.
  - [Component Pages](../../docs/protocol/mokly-component-design.md#component-pages)
    describes the prototype's return to Compact from the Action row. The
    same section calls for an aggregate mark when only a variant changed.
  - The product sets `data-changed-variants="true"` and omits
    `data-changed` for an aggregate row. The removal fixture sets
    `changed: true` on Action and omits the flag on Compact. The design
    tree renders `data-changed="true"` on Action. See
    `tests/browser/comparison_variants.spec.ts:62-63`,
    `tests/browser/serve_removed_evidence.spec.ts:189-191`, and
    `packages/ui/src/catalogue-tree/tree-link.tsx:100-101`.
- **Problem:** Fixture code still selects destinations separately for each
  branch. The Action row opens Compact from Farewell on each tab and links to
  the shown artboard when Compact is selected. The removal fixture also
  depicts a direct change to the Action.
- **Impact if no action:** A new branch fixture can again send a parent row to
  a variant or to an artboard in the wrong filter, tab, or branch. A copied
  parent flag can also depict a direct change where only its variant changed.
- **Root question:** How do Canvas fixtures open each aggregate row's own
  artboard and depict why the row appears in Changes?
- **Options:** The letters come from the original review. A and B targeted
  the Menu alone. D replaced them with a local rule. E was the current-row
  guard. The options below use the current parent navigation rule.
  - **D.** Keep destination maps local to each branch. Repair the Action
    links using the Menu's parent-target rule. Use a picture when the branch
    has no matching parent artboard. Split the removal branch's Action
    record from the directly changed Action records and mark Compact's
    variant record so the library derives the dot. Update Component Pages
    and the removal link expectations. Each future fixture must follow the
    same rules. Use the link outcome approved in the removal item.
    Effort: Small for each fixture.
  - **C.** Share the parent destination lookup in `CanvasCatalogue`. Give
    each depicted branch its parent artboards by entry, filter, and panel
    tab. Apply the same lookup to Menu, Action, and Welcome. When the
    branch has no matching parent artboard, draw a picture. A selected
    entry's own visible row keeps its self-link. A parent that inherits
    current state from a variant still uses the parent's destination.
    Correct the Action and Compact records on the removal branch. Use the
    existing mark records for Menu and Welcome. Apply the approved outcome
    of the removal item to each artboard that draws the removal branch in
    the Changes filter, which means each caller of `removalChanges`. Today
    these are the five artboards under `design/canvas/components/removed`:
    the base path, `/browse`, and `/changes` for Compact, and `/consumer`
    and `/consumer-changes` for Farewell.
    Update the link expectations and the affected design navigation,
    Component Pages, and inventory text.
    Effort: Medium.
  - **F.** Replace the Canvas fixture target maps with one registry of all
    Canvas artboards, keyed by depicted branch, entry, filter, and tab. Use
    it for every catalogue link and picture. Correct the removal marks and
    design docs as in C. This migrates other entries and their design links
    too. Effort: Large.
- **Left out:**
  - Hiding the aggregate row breaks the Changes Rows rule.
  - Linking a parent to the first changed variant breaks the rule of
    2026-12-02.
  - Drawing every aggregate row as a picture breaks the design links rule
    where a parent artboard shows the outcome.
  - E turned a row into a picture if its link opened the shown artboard.
    It kept the selected row's self-link. The original finding recorded
    zero duplicate current rows across 664 design views on 2026-11-24.
    E alone cannot change which entry a parent link opens.
  - Changing product navigation would replace the rule that its browser
    test already checks. A new repository-wide check needs approval.
- **Wider fix:** C. One lookup prevents this error for aggregate rows. The
  shared design library already derives their mark and current state.
- **Previous examples:**
  - Commit `549ab00a9` added the previous first-changed-variant rule to the
    product on 2026-09-20.
  - Commit `54e0a948e` initially made the Menu row open the Menu's All page.
    Commit `0bab89816` used the earlier rule on 2026-11-25. The current
    fixture opens the Menu's Changes filter page, on the Browse tab, from
    every tab.
  - Commit `a52bb078a` retargeted the Action row to Compact when the tree
    stopped listing variants.
- **Related:** [removal-branch-action-row-target.md](removal-branch-action-row-target.md)
  holds the decision about the removal links. The branch that applies C
  and the approved removal option closes both items.
  [ui-design-package-import.md](ui-design-package-import.md) shares the
  catalogue-library files and tracks their repository-path imports.
  [canvas-narrow-desktop-dock-links.md](canvas-narrow-desktop-dock-links.md)
  covers separate dock links on Farewell's Changes artboard and the two
  removed-variant artboards.
  [package-pictures-act-like-controls.md](package-pictures-act-like-controls.md)
  covers the pointer cursor and hover styling of pictures that the shared
  rule can produce.
  [storybook-row-rule-single-source.md](storybook-row-rule-single-source.md)
  shares the stories branch file and covers its link to published Storybook.
  [design-rows-anchor-readers-by-css.md](design-rows-anchor-readers-by-css.md)
  changes the same code: its options B, C and D share the steps that merge
  readers into the row mapping of `CanvasCatalogue` and set them in the record
  that `rowLink` builds. The two
  items do not conflict, so one branch rebases on the other.
  [canvas-tab-links-pair-by-hand.md](canvas-tab-links-pair-by-hand.md) puts
  every catalogue row target in one record in its option D. `rowTarget` in
  `examples/basic/specs/design/canvas/parts/row_targets.ts` already gives a
  row the link of its destination's tab strip for the current tab. C here
  and that option must agree on where a row's target comes from.
- **Recommendation:** C. It gives every aggregate row the same destination
  rule while keeping the branch-specific artboards and existing mark logic.
- **Action:** ask the user, because C depends on the removal item. Its
  options replace the prototype links that #646 added to main.

The [source item before the rule changed](https://github.com/mokly-ai/mokly/blob/68e0ccdf7bfcf98ac2479fa6348180f241052bb0/plans/follow-ups/canvas-aggregate-row-targets.md)
records the earlier options.
