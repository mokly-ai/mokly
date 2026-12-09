# Removal branch Action row opens Compact

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-25, from review round 1 of
  `calummoore/storybook-milestone-1a-canvas-mockups-omnr`. The check of
  finding 3 found the removal branch outside the review scope.
- **Location:**
  - `examples/basic/specs/design/canvas/components/parts/branch.ts:86-102`
    (`ACTION_ROWS`), `:144-161` (`REMOVAL_BRANCH_ROWS`), and `:208-248`
    (`REMOVAL_TARGETS` and `removalChanges`), the Action record, removal
    rows, and target maps for the three panel tabs.
  - `examples/basic/specs/design/canvas/components/parts/consumer.tsx:27-64`
    (`ConsumerArtboard`), where the two Farewell artboards use those targets.
  - `examples/basic/specs/design/canvas/components/removed.tsx:32-104`
    (`RemovedSet` and `RemovedComparison`), where the three Compact artboards
    select Compact.
  - `examples/basic/specs/design/canvas/parts/catalogue.tsx:105-134` and
    `examples/basic/specs/design/library/chrome/catalogue-navigation-sections.ts:96-109`,
    which assign the row's link and derive its current state.
  - The `links` entries of `tests/fixtures/design/expectations.json` whose
    `source` is a removal artboard under `design/canvas/components/removed`:
    the Action links, with the `namePattern` `^Action`, from `/consumer` and
    `/consumer-changes`, and the related navigation.
  - [Changes Rows](../../docs/protocol/mokly-variant-navigation.md#changes-rows),
    [Tree](../../docs/protocol/mokly-shell-design-navigation.md#tree),
    [Transitions](../../docs/protocol/mokly-shell-design-catalogue.md#transitions),
    [Navigation Controls](../../docs/protocol/mokly-design-links-navigation.md#navigation-controls),
    [Component Pages](../../docs/protocol/mokly-component-design.md#component-pages),
    and [Component Explorer](../../docs/protocol/mokly-component-design-inventory.md#component-explorer).
- **Reason:** The Storybook review found this in a separate Component
  Explorer scenario. Both options change links that #646 added to main.

- **Source:** Review.
- **Category:** Mockup.
- **Terms:**
  - **Removal branch:** The sample catalogue state that removed the Action's
    saved variant Compact and Farewell, a screen that rendered the Action.
  - **Changes filter:** The catalogue filter for changed, added, moved, and
    removed entries.
  - **Aggregate row:** An unmodified parent row that Changes shows because
    one of its variants is in Changes.
  - **Picture:** A drawn control without an address, used when no artboard
    shows its outcome.
  - **Artboard:** One mockup page that shows a specific viewer state.
- **Background:**
  - Changes lists Farewell first and Compact second. The unmodified Action
    has an aggregate row because Compact is in Changes. The Variants list of
    the Browse tab shows it as `Compact · Removed`. Cal chose on 2026-12-02
    and 2026-12-03 that the right panel has the tabs Browse, Inspect, and
    Changes, and that the Browse tab holds Variants.
  - The rule of 2026-12-02 in
    [Changes Rows](../../docs/protocol/mokly-variant-navigation.md#changes-rows)
    opens the Action's parent page from its catalogue row. The Browse tab's
    Variants list opens Compact's own page. The [Tree rule](../../docs/protocol/mokly-shell-design-navigation.md#tree)
    permits the Changes filter to stay selected while the active row remains
    visible. `tests/browser/comparison_variants.spec.ts:56-80` checks the
    parent navigation and filter for an unmodified parent.
  - The removal artboards are the artboards that draw the removal branch in
    the Changes filter, which means each caller of `removalChanges`. Today
    five artboards under `design/canvas/components/removed` call it. The base
    path, `/browse`, and `/changes` show Compact on Inspect, Browse, and
    Changes. The `/consumer` and `/consumer-changes` paths show Farewell on
    Browse and Changes, because a previous version has no Inspect. None
    shows the Action parent page on this branch.
  - Transitions keeps links within that sample catalogue state. Navigation
    Controls keeps the right panel's tab when the destination has an
    artboard on that tab. A control without its outcome is a picture.
  - `REMOVAL_TARGETS` gives the Action row the Compact artboard of the current
    tab. It gives the Farewell row the Farewell artboard of that tab. The
    fixture expectations record the Action links from both Farewell views
    separately from the Next change link to Compact. The current prototype
    link appears in [Component Pages](../../docs/protocol/mokly-component-design.md#component-pages).
- **Problem:** The Action row opens Compact from Farewell on each tab.
  The same row links to the shown artboard on each Compact view, where
  Compact's selection marks Action as current. The mockups lack an artboard
  for the unmodified Action parent on this branch.
- **Impact if no action:** A reviewer following the Action row sees the wrong
  selection and learns a navigation rule that the product has replaced.
- **Root question:** How should the removal mockup depict the link to the
  Action's parent page from the Changes filter?
- **Options:**
  - **A.** Remove the Action-to-Compact entries from `REMOVAL_TARGETS` so the
    Action row is a picture on each removal artboard. Give each Action
    expectation from a Farewell artboard a `null` target. Add the same
    expectation on each Compact artboard, which has none for Action
    today. Describe the picture in Component Pages. Keep the stepper link from
    Farewell to Compact and the link from Compact's affected list to
    Farewell. Effort: Small.
  - **B.** Draw the unmodified Action parent on the removal branch in the
    Changes filter, on Browse, Inspect, and Changes. Link to those parent
    artboards from the Action row and document the new destinations. Let the
    Variants list of the parent's Browse tab open Compact. Use the shared
    lookup in [canvas-aggregate-row-targets.md](canvas-aggregate-row-targets.md) when
    it is available. Update Component Pages, Navigation Controls, and
    the new entries in both test inventories:
    `tests/fixtures/design/inventory.json:18-21` and
    `tests/fixtures/design-library/browser-inventory.json:86-103`.
    Update the link expectations and the Component Explorer table in
    `docs/protocol/mokly-component-design-inventory.md:40-44`. Recount the
    family in `docs/protocol/mokly-shell-canvas-inventory.md:122-123` and
    `examples/basic/README.md:173-174`. Effort: Medium.
- **Left out:**
  - Keeping the catalogue link to Compact breaks the Changes Rows rule.
  - Linking the Action row to an existing parent artboard from another
    scenario breaks the design links rule for the depicted branch.
  - A change to the product would replace the rule of 2026-12-02. The two
    supported approaches are to draw the parent outcome or to depict the row
    without a link where that outcome has no artboard.
- **Wider fix:** None within this item. Option C in
  [canvas-aggregate-row-targets.md](canvas-aggregate-row-targets.md) owns
  the shared lookup. It supports the picture in A and the artboards in B.
- **Previous examples:**
  - The build of 2026-11-24 drew the Action row without a link on the four
    removal artboards. The product rule of that date led to Compact, so
    that picture was the original finding.
  - Commit `54e0a948e` gave the Menu row of the stories branch the wrong
    target. Commit `0bab89816` applied a local rule on 2026-11-25.
  - Commit `a52bb078a` (#646) added the current Action-to-Compact links on
    2026-12-02. Merge `94b5604b3` brought them into the Storybook branch.
- **Related:** [canvas-aggregate-row-targets.md](canvas-aggregate-row-targets.md)
  covers the shared target lookup and the Action row's variant-derived mark.
  The branch that applies its option C and this item's approved option closes
  both items. A standalone fix of the removal links closes this item.
  [canvas-narrow-desktop-dock-links.md](canvas-narrow-desktop-dock-links.md)
  covers a separate dock link on Farewell's Changes artboard.
  [design-screen-lists-single-source.md](design-screen-lists-single-source.md)
  tracks the test inventories that B updates.
  [package-pictures-act-like-controls.md](package-pictures-act-like-controls.md)
  covers the pointer cursor and hover styling of the pictures in A.
  [canvas-tab-links-pair-by-hand.md](canvas-tab-links-pair-by-hand.md) moves
  every catalogue row target into one record in its option D, this row's
  target among them.
  [example-readme-passes-300-lines.md](example-readme-passes-300-lines.md)
  moves the totals of `examples/basic/README.md:173-174` that B recounts.
  [design-rows-anchor-readers-by-css.md](design-rows-anchor-readers-by-css.md)
  changes the same code: its options B, C and D share the steps that merge
  readers into the row mapping of `CanvasCatalogue` that assigns these links.
  The two items do not conflict,
  so one branch rebases on the other.
- **Recommendation:** A. It depicts the correct control where the current
  mockup has no parent outcome. Option C of the Canvas item prevents a repeat.
- **Action:** ask the user, because A and B replace the removal mockup links
  that #646 added to main and revise their documented behaviour.

The [source item before the rule changed](https://github.com/mokly-ai/mokly/blob/68e0ccdf7bfcf98ac2479fa6348180f241052bb0/plans/follow-ups/removal-branch-action-row-target.md)
records the earlier options.
