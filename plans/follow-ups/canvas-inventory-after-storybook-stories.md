# Canvas indexes predate the Storybook stories folder

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-25, from the branch
  `calummoore/storybook-milestone-1a-canvas-mockups-omnr`, review round 1,
  finding 5.
- **Location:**
  - `docs/protocol/mokly-shell-canvas-inventory.md:7-12`, the folder summary,
    and `:88-90`, the family totals.
  - `docs/protocol/mokly-shell-design-catalogue.md#depicted-branches`, the section
    "Depicted Branches" and its table.
  - `examples/basic/README.md:173-174`, the same totals, which option C
    removes.
- **Reason:** The pages lay outside the files that the branch that found it
  could edit, and the Storybook support merged into `main` as commit
  `e7631becf` (#664) without the fix.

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
    folder `design/canvas/stories`, "Storybook stories". The folder holds two
    screens and two saved variants.
  - The branch also added the saved variants
    `design/canvas/props/states/later-edit` and
    `design/canvas/props/states/later-pending`.
  - Three pages list the family. The Canvas inventory lists six folders, the
    loading, search and evidence inventory lists three, and the component
    design inventory lists three.
  - The three folders of the component design inventory are Component
    explorer, Props and controls, and Storybook stories.
  - Their tables list 22, 9, and 12 screens, and 28, 16, and 27 saved
    variants. That is 43 screens and 71 saved variants in twelve folders.
  - The source agreed on 2026-11-25. `examples/basic/specs/design/canvas/`
    held 43 `defineScreen` calls, 71 saved variants in its `artboardStates`
    calls, and twelve `_folder.json` files. The twelve folders are the
    `Canvas viewer` folder and eleven child folders.
  - At commit `402ec545e`, line 7 of
    `docs/protocol/mokly-shell-canvas-inventory.md` says "seven of the
    family's twelve folders". The sentence after it names only two folders
    of the component design inventory, so the twelve leave out the
    Storybook stories folder.
  - Line 88 of that page says "The family holds 46 screens and 69 saved
    variants."
  - On 2026-12-03, the branch `calummoore/element-inspection-mockups-m16-a9kk`
    added the Canvas folders Browse and Layers. At its commit `bb430c1b7`,
    the family holds 58 screens and 94 saved variants in fifteen folders:
    the `Canvas viewer` folder and fourteen child folders. The Canvas
    inventory does not list the Browse and Layers folders yet.
  - The same branch recounted the totals of `examples/basic/README.md:173-174`
    from a fresh build, the stories folder included. So the README needs no
    change.
  - The table of the section "Depicted Branches" of
    `docs/protocol/mokly-shell-design-catalogue.md` names each depicted branch
    of its own: its change, its Changes count, and its Canvas states. It has
    no row for the stories branch.
  - The stories mockups draw a Story row directly after Source, then a
    Storybook row. The section "Storybook Stories" of
    `docs/protocol/mokly-component-design.md` gives these rows.
  - Commit `a071bfcd6` of 2026-11-28 made the shell draw these two rows. It
    added them after Source in the order of the Details rows at
    `docs/protocol/mokly-shell-design.md:155-157`, and it removed the status
    line of `docs/protocol/mokly-component-design.md` that named them. So the
    order of the Details rows needs no change.
- **Problem:** The family totals, the folder summary, and the branch table
  describe the catalogue before the stories folder.
- **Impact if no action:** Readers get obsolete totals and an incomplete list
  of the depicted branches.
- **Root question:** How do readers find the complete set of Canvas designs
  and their depicted branches?
- **Options:** The letters follow the options of the review finding and of
  its finding check on the source branch. On 2026-11-25 the branch chose D
  of the check: the orchestrator applies A after the merge.
  - **A.** Keep the totals, and update every page. Effort: Small.
    - Recount from the source first. Count the `defineScreen` calls and the
      saved variants under `examples/basic/specs/design/canvas/`. Or count
      the `design/canvas/` entries in the `mokly-viewer/index.json` of a
      fresh build, where an entry with `variantOf` is a saved variant.
    - A change that adds the Browse and Layers folders to the Canvas
      inventory also rewrites the folder summary and the totals. When that
      change counts the Storybook stories folder too, only the row of the
      section "Depicted Branches" remains of A.
    - In `docs/protocol/mokly-shell-canvas-inventory.md:7-12`, write how many
      of the family's fifteen folders the page lists: nine, once it lists
      the Browse and Layers folders. Name the Component explorer, Props and
      controls, and Storybook stories folders of the component design
      inventory.
    - In `docs/protocol/mokly-shell-canvas-inventory.md:88`, write the
      recounted totals: 58 screens and 94 saved variants at commit
      `bb430c1b7`.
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
    These are the "twelve" at line 7 and the sentence at line 88 of the
    Canvas inventory, and the totals of the example README. The totals then
    cannot go stale again. C removes text that is on `origin/main`, so it
    needs the user's approval. Effort: Small.
- **Left out:**
  - Removing the new designs: it undoes the mockup milestone.
  - Moving the stories states into an existing folder: the Component
    explorer and the Props and controls folders each hold five screens. That
    is the cap at `docs/protocol/mokly-shell-canvas-inventory.md:89-90`.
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
    `docs/protocol/mokly-shell-design.md:155-158`. Commit `a071bfcd6` already
    gave that list the Story and Storybook rows, so this item no longer
    changes it.
  - [removal-branch-action-row-target.md](removal-branch-action-row-target.md):
    its option B adds Canvas states and recounts the same totals. The branch
    that lands second recounts them again.
  - [example-readme-passes-300-lines.md](example-readme-passes-300-lines.md):
    its options move the totals of `examples/basic/README.md:173-174`, which
    option C here removes.
- **Recommendation:** A. It makes the indexes agree with the authored
  catalogue, keeps their format, and removes no text from `origin/main`.
- **Action:** fix after merge, apply A, because the pages lay outside the
  files that the branch that found it could edit.
