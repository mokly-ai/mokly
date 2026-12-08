# Canvas indexes predate the Storybook stories folder

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-25, from the branch
  `calummoore/storybook-milestone-1a-canvas-mockups-omnr`, review round 1,
  finding 5.
- **Location:**
  - `docs/protocol/mokly-shell-canvas-inventory.md:7-12`, the folder summary,
    and `:90-93`, the family totals.
  - `examples/basic/README.md:173-175`, the same totals.
  - `docs/protocol/mokly-shell-design-catalogue.md#depicted-branches`, the section
    "Depicted Branches" and its table.
- **Reason:** The branch that found it could edit only the component and
  controls design pages, and the Storybook support work merged into `main`
  with commit `e7631becf` on 2026-12-03 without the change.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Canvas family:** the design mockups of the Canvas viewer, authored
    under `examples/basic/specs/design/canvas/`, whose entry paths start with
    `design/canvas/`.
  - **Saved variant:** a design entry that belongs to a screen, through its
    catalogue field `variantOf`.
  - **Stories branch:** the depicted branch of the Storybook stories mockups,
    whose catalogue also holds the Menu stories file.
- **Background:**
  - On 2026-11-25, the branch
    `calummoore/storybook-milestone-1a-canvas-mockups-omnr` added the Canvas
    folder `design/canvas/stories`, "Storybook stories". The folder now holds
    two screens and three saved variants. The third,
    `design/canvas/stories/storybook/changes-filter`, came later.
  - The branch also added the saved variants
    `design/canvas/props/states/later-edit` and
    `design/canvas/props/states/later-pending`.
  - Three pages list the family. The Canvas inventory lists six folders, the
    loading, search and evidence inventory lists three, and the component
    design inventory lists three.
  - The three folders of the component design inventory are Component
    explorer, Props and controls, and Storybook stories.
  - On 2026-12-08 their tables list 22, 9, and 12 screens, and 38, 18, and
    28 saved variants. That is 43 screens and 84 saved variants in twelve
    folders.
  - The source agrees on 2026-12-08. `examples/basic/specs/design/canvas/`
    holds 43 `defineScreen` calls and twelve `_folder.json` files. A build of
    the example catalogue gives 43 `design/canvas/` screens and 84 entries
    with `variantOf` in its `mokly-viewer/index.json`. The twelve folders are
    the `Canvas viewer` folder and eleven child folders.
  - Line 7 of `docs/protocol/mokly-shell-canvas-inventory.md` still says "six
    of the family's eleven folders". The sentence after it names only two
    folders of the component design inventory.
  - Lines 91-92 of that page say "The family holds 41 screens and 79 saved
    variants."
  - `examples/basic/README.md:173-174` says "41 screens and 79 saved variants
    in eleven folders".
  - The table of the section "Depicted Branches" of
    `docs/protocol/mokly-shell-design-catalogue.md` names each depicted branch
    of its own: its change, its Changes count, and its Canvas states. It has
    no row for the stories branch.
  - The stories mockups draw a Story row directly after Source, then a
    Storybook row. The section "Storybook Stories" of
    `docs/protocol/mokly-component-design.md` gives these rows.
  - Commit `a071bfcd6` of 2026-11-28 made the shell draw these two rows. It
    added them after Source in the order of the Details rows at
    `docs/protocol/mokly-shell-design.md:156-159`, and it removed the status
    line of `docs/protocol/mokly-component-design.md` that named them. So the
    order of the Details rows needs no change.
- **Problem:** The family totals, the folder summary, and the branch table
  describe the catalogue before the stories folder.
- **Impact if no action:** Readers get obsolete totals and an incomplete list
  of the depicted branches.
- **Root question:** How do readers find the complete set of Canvas designs
  and their depicted branches?
- **Options:** The letters follow the options of the review finding and of
  its finding check on the source branch. On 2026-11-25 the branch chose
  the check's option D, which this item does not list: apply A after the
  merge, outside that branch.
  - **A.** Keep the totals, and update every page. Effort: Small.
    - Recount from the source first. Count the `defineScreen` calls and the
      saved variants under `examples/basic/specs/design/canvas/`. Or count
      the `design/canvas/` entries in the `mokly-viewer/index.json` of a
      fresh build, where an entry with `variantOf` is a saved variant.
    - In `docs/protocol/mokly-shell-canvas-inventory.md:7-12`, write "six of
      the family's twelve folders". Name the Component explorer, Props and
      controls, and Storybook stories folders of the component design
      inventory.
    - In `docs/protocol/mokly-shell-canvas-inventory.md:91-92`, write that
      the family holds 43 screens and 84 saved variants.
    - In `examples/basic/README.md:173-174`, write the same totals, in twelve
      folders.
    - In the section "Depicted Branches" of
      `docs/protocol/mokly-shell-design-catalogue.md`, add a row for the
      stories branch.
    - Its Change cell: the catalogue also holds the Menu stories file, its
      Expanded story could not render, and the branch adds its Disabled
      story. Its Changes count: `2: Expanded and Disabled`. Its Canvas states:
      `design/canvas/stories/failed`, `design/canvas/stories/storybook`, and
      their variants.
  - **B.** Remove the repeated family totals. Let the index point to the
    owning inventories and to the description of the stories branch. Readers
    follow these links for the details. B removes text that is on
    `origin/main`, so it needs the user's approval. Effort: Small.
  - **C.** Do A, but remove the family totals in place of updating them.
    These are the "eleven" at line 7 and the sentence at lines 91-92 of the
    Canvas inventory, and the totals of the example README. The totals then
    cannot go stale again. C removes text that is on `origin/main`, so it
    needs the user's approval. Effort: Small.
- **Left out:**
  - Removing the new designs: it undoes the mockup milestone.
  - Moving the stories states into an existing folder: the Component
    explorer and the Props and controls folders each hold five screens. That
    is the cap at `docs/protocol/mokly-shell-canvas-inventory.md:92-93`.
  - A generator, a test, or a lint of the totals: `AGENTS.md` forbids a test
    that asserts the words of a protocol page, and a new gate needs the
    user's approval.
- **Wider fix:** None. The `documentation` skill already requires related
  pages to agree with the change.
- **Previous examples:** Commit `3e09c6150` added a design variant and left a
  copied test count stale, as
  [design-screen-lists-single-source.md](design-screen-lists-single-source.md)
  records.
- **Related:**
  - [canvas-component-heads-details-rows.md](./canvas-component-heads-details-rows.md):
    a weak link, the same Details rows at
    `docs/protocol/mokly-shell-design.md:156-159`. Commit `a071bfcd6` already
    gave that list the Story and Storybook rows, so this item no longer
    changes it.
  - [removal-branch-action-row-target.md](./removal-branch-action-row-target.md):
    the same totals. Its option B recounts the family at
    `docs/protocol/mokly-shell-canvas-inventory.md:91-92` and
    `examples/basic/README.md:173-174`. The change that lands second
    recounts from the source. Neither item waits for the other.
- **Recommendation:** A. It makes the indexes agree with the authored
  catalogue, keeps their format, and removes no text from `origin/main`.
- **Action:** fix after merge, apply A, because the pages lie outside the
  files that the branch that found it may edit.
