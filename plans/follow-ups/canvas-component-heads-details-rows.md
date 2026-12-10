# Canvas component heads draw the wrong Details rows

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`: two new problems outside the scope that the check of finding 402 found.
- **Location:**
  - `examples/basic/specs/design/canvas/parts/inspect_sets.tsx:39`, the `ComponentHead` function, which draws `Schemes` at lines 56-58.
  - `examples/basic/specs/design/canvas/parts/inspect_entries.tsx:34`, the `SubjectRows` function of screen pages.
  - The 10 call sites of the two functions, all under `examples/basic/specs/design/canvas/`: `parts/inspect_sets.tsx:95` and `:144`, `parts/inspect_entries.tsx:100`, `parts/browse_screen.tsx:64`, `components/parts/browse.tsx:21` and `:55`, `evidence/parts/inspect.tsx:70`, `evidence/parts/inspect_entries.tsx:27`, and `loading/parts/inspect.tsx:55` and `:82`. Find them again with `grep -rn '<ComponentHead\|<SubjectRows' examples/basic/specs/design/canvas`.
  - `packages/viewer/src/shell/inspect_head_rows.tsx:94-135`, the viewer's Details rows.
  - `docs/protocol/mokly-shell-design.md:126-138`, the list of Details rows and the rule of the Changed views row.
- **Reason:** The heads and the list are on `origin/main` since commit `6d4f4f6cf`, the Canvas redesign of pull request 488, so the problems are outside the scope of this branch. Each fix decides which side of a mismatch between the mockups, the viewer, and the shell design page is right.

- **Source:** Review.
- **Category:** Mockup.
- **Terms:**
  - **Inspect:** the viewer panel that shows the selected entry's Details
    rows and its frames.
  - **Canvas family:** the design mockups of the product's Browse screens
    under `examples/basic/specs/design/canvas`. Its shared head parts draw
    the head of the Browse tab on each page.
  - **Changed views:** the Details row that names the views, a viewport and
    a colour scheme each, that the comparison marked as changed.
- **Background:**
  - The shell design page lists the Details rows of the head of the Browse
    tab: "Path, Source, Story, Storybook, Address, Moved from, Schemes,
    Changed views, Tags, Related docs, Dependencies and Used by, in that
    order", at `docs/protocol/mokly-shell-design.md:126-130`. Cal chose on
    2026-12-02 and 2026-12-03 that the right panel has the tabs Browse,
    Inspect, and Changes, and that the Browse tab holds the head with its
    Details rows. The viewer's Browse tab holds the head.
  - The same page says that the Changed views row names each view as
    `Viewport · Scheme`, mobile before desktop and light before dark, and
    that the row is hidden while it names no view, at lines 137-140.
  - The viewer draws Schemes for a screen, when the catalogue has dark
    fragments, and Changed views for a screen or a component, at
    `inspect_head_rows.tsx:111-116`. It draws `Variant of` for a variant, at
    line 122. It draws no `Dependencies` row.
  - The Canvas family draws the head of a component page with
    `ComponentHead`, and the rows of a screen page with `SubjectRows`. Each
    artboard passes the drawn entry, such as `CHANGED_DEFAULT` of the Action
    component, and the heads draw rows with the design part `MetaRow` of
    `examples/basic/specs/design/parts/metadata_row.tsx`.
  - No protocol page names the viewer's `Variant of` row.
- **Problem:**
  - `ComponentHead` draws `Schemes` on every component page, and no family
    head draws `Changed views` or `Variant of`. So the changed Action
    `Default` page, a variant, and the changed Welcome screen pages differ
    from the viewer's Details. The `Schemes` row of `SubjectRows` is right,
    because the viewer draws it for a screen.
  - The shell design page names a `Dependencies` row that neither the viewer
    nor any mockup draws, and it does not name `Variant of`.
- **Screenshot:** None, because no picture was taken. On the changed Action
  `Default` page of the Canvas family, the head of the Browse tab shows a
  `Schemes` row and no `Changed views` row.
- **Impact if no action:** The design and the shell design page give
  reviewers and implementers the wrong Details rows. A new page that copies
  a family head copies the wrong rows, as the story pages did.
- **Root question:** Which Details rows does each page show, so that the
  shell design page, the viewer, and the Canvas mockups agree?
- **Options:**
  - **A.** Change only the shell design page. Remove `Dependencies`, and name
    `Variant of` in the list. Cost: the mockups keep their wrong rows.
    Effort: Small.
  - **B.** Do A, and fix the shared head parts of the family in place:
    - The design data gives no parent and no changed views today.
      `CanvasEntry`, at `examples/basic/specs/design/canvas/parts/entries.ts:14-35`,
      holds only `title`, `slug`, `path`, `kind`, `status`, `inspectable`, and
      `changed`.
      `SubjectRows` takes a subject id. B adds the parent and the changed
      views to that data.
    - `ComponentHead` drops `Schemes`, and both heads draw `Changed views`
      and `Variant of`. This edits the 10 call sites.
    - Run the mockup check of `AGENTS.md`: `npm run build`, then
      `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`.
      Then smoke-test the changed pages through `npm run dev`.
    - Cost: each head keeps a copy of the viewer's rules.
    - Effort: Large.
  - **C.** Do A, and give `@mokly/ui` one Details rows component that takes
    the row facts as props. It draws each row with the package's
    `MetadataRow`, at `packages/ui/src/metadata-row/metadata-row.tsx`, inside
    the package's `InspectHead`, at
    `packages/ui/src/inspect-panel/inspect-head.tsx`. The
    viewer's container turns the catalogue into those facts, and the design
    heads render the same component. Cost: a new package component and a
    change of each design head. Effort: Large.
  - **D.** Build the `Dependencies` row in the viewer, and fix the mockups as
    in B. This adds behaviour that no item plans. Effort: Large.
  - **E.** Add a `Schemes` row to the viewer's component Details, and add the
    missing rows to the mockups. This keeps the `Schemes` row of the
    component heads, but it adds a row to every component page of the
    product. Effort: Medium.
- **Left out:**
  - Remove the rows from the viewer. The viewer's rows follow the kind and
    the comparison of each entry, so they are the right side.
  - Change nothing. The mockups and the shell design page keep giving the
    wrong rows.
- **Wider fix:** C. The viewer and the mockups then take the presence of
  each row from the same facts, so a new page cannot copy wrong rows.
- **Previous examples:** The story pages of the Canvas family copied the rows
  of `ComponentHead` on the branch `calummoore/mokly-storybook-integration`.
  `StoryHead` now draws that `Schemes` row at
  `examples/basic/specs/design/canvas/stories/parts/browse.tsx:55-57`.
- **Related:**
  - [story-mockup-details-rows.md](./story-mockup-details-rows.md): the
    same class for the three story pages that the branch added. Its options
    D and E are B and C here, and they fix both items. Its option C is E
    here.
  - [storybook-row-rule-single-source.md](./storybook-row-rule-single-source.md):
    separate copies of the Story and Storybook rows. C here also closes it.
  - [workspace-presentation-rule-not-exported.md](./workspace-presentation-rule-not-exported.md):
    the same class in the cloud mockups, which copy the viewer's
    `Changed views` rule.
  - [moved-code-pointers-have-no-report.md](./moved-code-pointers-have-no-report.md):
    the same class. A split of the viewer's `inspect_head.tsx` on 2026-12-08
    left this item's pointers on the old file. Its option C, which waits for the
    user, would list such pointers at the change.
  - [design-copies-of-package-parts.md](./design-copies-of-package-parts.md):
    the same design head. `ComponentHead` and `SubjectRows` pass their rows to
    the design copy of `InspectHead` at
    `examples/basic/specs/design/canvas/parts/inspect.tsx:138`. That item's
    option B replaces the copy with the package `InspectHead`, and B and C
    here change the rows that the design heads pass. Apply them in one
    change, or apply that item's B first, so that the design heads change
    once.
  - `plans/follow-ups/wrapping-parts-shared-component.md`: the same mockup code. Its option C makes `WrappingPath` render a shared package parts component, which the Path row of option C here replaces. Make the two changes agree on the Path row. Neither item waits for the other.
- **Recommendation:** C. One package component then draws the rows in the
  viewer and in every design head, and A fixes the shell design page in the
  same change.
- **Action:** decide after merge, because each option decides which side of a
  mismatch between the mockups, the viewer and the shell design page is right.
