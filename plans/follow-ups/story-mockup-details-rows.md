# Story artboards draw the wrong Details rows

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 402.
- **Location:** `examples/basic/specs/design/canvas/stories/parts/inspect.tsx:53-76`, the `StoryHead` function, which draws `Schemes` at lines 68-70. `examples/basic/specs/design/canvas/stories/failed.tsx:29-49`, the Failed story artboard. `examples/basic/specs/design/canvas/stories/storybook.tsx:28` and `:54`, the `MenuPage` and `AddedStory` artboards. `packages/viewer/src/shell/inspect_head_rows.tsx:94-135`, the viewer's Details rows. `packages/viewer/src/shell/details_rows.tsx:29-46`, the `ChangedViewsRow` function, and `:147-175`, the `VariantOfChip` function. `packages/viewer/src/shell/view_marks.ts:32-40`, the `changedViewsLabel` function. `docs/protocol/mokly-shell-design.md:156-167`, the Details rows of Inspect.
- **Reason:** The mockup and the viewer show different Details rows, and the fix decides which side is right, so the item waits for the user. On 2026-11-30 the user chose to decide the open items of the Storybook branch `calummoore/mokly-storybook-integration` after it merged, and it merged as #664 on 2026-12-03.

- **Source:** Review.
- **Category:** Mockup.
- **Terms:**
  - **Inspect:** the viewer panel that shows the selected entry's Details
    rows and its frames.
  - **Artboard:** one drawn state of a screen in the design mockups under
    `examples/basic/specs/design`.
  - **Canvas family:** the design mockups of the product's Browse screens
    under `examples/basic/specs/design/canvas`. Its shared head parts draw
    the head of Inspect.
  - **Stories entry:** the component entry that Mokly makes from a stories
    file, with a parent page for the first story and a variant page for
    each other story.
  - **Changed views:** the Details row that names the views, a viewport and
    a colour scheme each, that the comparison marked as changed.
- **Background:**
  - The three story pages of the Menu stories entry use `StoryHead`: the
    Menu parent page in `MenuPage`, its Expanded variant on the Failed story
    artboard, and its added Disabled variant in `AddedStory`.
  - The Failed story artboard draws Expanded, a variant of Menu whose Light
    and Dark renders fail on the branch, at `failed.tsx:29-49`.
  - The viewer draws these Details rows, at `inspect_head_rows.tsx:94-135`:
    Path, then Source, then Story and Storybook, then Address for a screen, Moved from,
    and Schemes for a screen when the catalogue has dark fragments.
  - It then draws Changed views for a screen or a component, Location for a
    removed entry, Variant of for a variant, Tags, Related docs, and Used by
    for a screen.
  - The `Changed views` row is hidden while it names no view, at
    `details_rows.tsx:29-46`. It names each view as `Viewport · Scheme`, at
    `view_marks.ts:32-40`, mobile before desktop and light before dark,
    under `docs/protocol/mokly-shell-design.md:164-167`. The viewer lists an
    added view as changed.
  - The protocol list of the Details rows, at
    `docs/protocol/mokly-shell-design.md:157-159`, is: Path, Source, Story,
    Storybook, Address, Moved from, Schemes, Changed views, Tags, Related
    docs, Dependencies, and Used by. Line 178 of that page adds the
    `Location` row of a removed entry. No protocol page names a `Variant of`
    row. The list names a `Dependencies` row, which the viewer does not
    draw. So the viewer and the protocol page also differ.
- **Problem:** `StoryHead` draws `Schemes` after the Storybook link, and it
  draws no `Changed views` or `Variant of` row. A static render of the
  viewer's Details for Expanded on 2026-12-01 showed both rows that the
  artboard leaves out. The command of that render is not recorded. The
  viewer draws `Schemes` only for screens.
- **Screenshot:** None, because no picture was taken. On the Failed story
  artboard, Inspect shows a `Schemes` row below the Storybook link, and no
  `Changed views` or `Variant of` row.
- **Impact if no action:** The design gives reviewers and implementers the
  wrong Details rows for the story pages.
- **Root question:** What should Details show on the story pages of a stories
  entry?
- **Options:**
  - **A.** Match the story artboards to the viewer, with the viewer's exact
    rows:
    - Drop `Schemes` from `StoryHead`.
    - On the Expanded page, draw `Variant of` with the Menu parent, and a
      `Changed views` row. With both viewports on the artboard, the row names
      four views: `Mobile · Light, Mobile · Dark, Desktop · Light,
Desktop · Dark`.
    - On the added Disabled page, draw `Variant of` and a `Changed views`
      row, because the viewer lists added views as changed.
    - The Menu parent page only loses `Schemes`.
    - Run the mockup check of `AGENTS.md`: `npm run build`, then
      `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`.
      Then smoke-test the three story pages through `npm run dev`.
    - Cost: `StoryHead` stays a copy of the viewer's rules, so the rows can
      drift again. The artboards then draw a `Variant of` row that no
      protocol page states, so the mockup follows the viewer, not the
      protocol list.
    - Effort: Small.
  - **B.** Share the rules for which Details rows appear, as a pure function
    in `@mokly/model`, the package of catalogue rules that the viewer
    already uses. Give the artboards entry and comparison data that use
    those rules. Cost: the artboards need catalogue-shaped data. Effort:
    Medium.
  - **C.** Add a `Schemes` row to the product's component Details, and add
    the missing rows to the artboards. This adds a row to other component
    pages too. Effort: Medium.
  - **D.** Fix the shared head parts of the family in place.
    `ComponentHead` and `SubjectRows` take the kind, the parent, and the
    changed views of each drawn entry. They drop `Schemes` on component
    pages, and they draw `Changed views` and `Variant of`. `StoryHead` passes
    its Story and Storybook rows to `ComponentHead`. It edits `StoryHead` and
    the 12 call sites of `ComponentHead` and `SubjectRows`, all on
    `origin/main`. Effort: Large.
  - **E.** Give `@mokly/ui` one Details rows component that takes the row
    facts as props. The viewer's container turns the catalogue into those
    facts, and the design heads render the same component. It changes
    mockups on `origin/main`. Effort: Large.
- **Left out:**
  - Crop the artboard to the Story and Storybook rows. The design draws the
    full Inspect state.
  - Remove the rows from the viewer. The viewer's rows are right, and A is
    better on every point.
  - Fix the whole family later and leave these pages as they are. The
    pages that this branch adds then break the rule of the `mockups` skill
    that mockups stay aligned with the implementation at all times.
  - Render the viewer's own head in the artboards. It reads the store and
    links to product routes.
- **Wider fix:** E. The viewer and the mockups then take the presence of
  each row from the same facts.
- **Previous examples:**
  - [storybook-row-rule-single-source.md](./storybook-row-rule-single-source.md):
    separate copies of the Story and Storybook rows of the same `StoryHead`.
  - [workspace-presentation-rule-not-exported.md](./workspace-presentation-rule-not-exported.md):
    the cloud mockups copy the viewer's `Changed views` rule.
- **Related:**
  - [canvas-component-heads-details-rows.md](./canvas-component-heads-details-rows.md):
    the same class outside the scope of this branch. Every Canvas component
    head on `main` draws `Schemes` and no `Changed views` or `Variant of`
    row. D and E here fix both items.
  - [storybook-row-rule-single-source.md](./storybook-row-rule-single-source.md):
    the same `StoryHead`. E here also closes that item.
  - [workspace-presentation-rule-not-exported.md](./workspace-presentation-rule-not-exported.md):
    the same class in the cloud mockups.
  - [moved-code-pointers-have-no-report.md](./moved-code-pointers-have-no-report.md):
    the same class. A split of the viewer's `inspect_head.tsx` on 2026-12-08
    left this item's pointer on the old file. Its option C, which waits for the
    user, would list such pointers at the change.
  - [design-copies-of-package-parts.md](./design-copies-of-package-parts.md):
    the same design head. `StoryHead` renders the design copy of
    `InspectHead` at `examples/basic/specs/design/canvas/parts/inspect.tsx:133`,
    and that item's option B replaces the copy with the package
    `InspectHead`. A here changes only the rows that `StoryHead` passes, so
    it holds after B. Neither item waits for the other.
- **Recommendation:** A. It matches the viewer's existing Details rules on
  the pages that this branch adds. E best protects the other rows against
  drift.
- **Action:** ask the user, because the mockup and the viewer show different
  Details rows, and the fix decides which side of that mismatch is right.
