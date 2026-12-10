# Two places draw the Story and Storybook rows

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-11-25, from the branch
  `calummoore/storybook-milestone-1a-canvas-mockups-omnr`, review round 2,
  finding 10. It was the wider fix E of the finding check, which the branch
  split off its direct fix. On 2026-11-28 the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 54, gave the Changes part of the rule one home. This item keeps
  the wider fix B of that finding.
- **Location:**
  - `packages/viewer/src/shell/story_rows.tsx`, `StoryRows`, which draws the
    rows in the shell.
  - `examples/basic/specs/design/canvas/stories/parts/browse.tsx`,
    `StorybookLink` and `StoryHead`, which draw the rows in the mockups.
  - `packages/model/src/catalogue/storybook_link.ts:13`,
    `showsStorybookLink`, which `StoryRows` and `linksStorybook` of
    `examples/basic/specs/design/canvas/stories/parts/branch.ts` call. Its
    test is `packages/model/tests/storybook_link.test.ts`.
  - `packages/ui/src/metadata-row/metadata-row.tsx:24`, `MetadataRow`, and
    `packages/ui/src/external-link/external-link.tsx`, `ExternalLink` and
    `webAddress`.
  - `examples/basic/specs/design/parts/metadata_row.tsx`, `MetaRow`, and
    `examples/basic/specs/design/library/controls/external-link.tsx`, the
    registered link.
  - `tests/fixtures/design/expectations.json`, the `viewFacts` rows of the
    story artboards.
  - `docs/protocol/mokly-storybook-links.md`, sections "The Story And
    Storybook Rows" and "Added And Removed Entries", and
    [Storybook Stories](../../docs/protocol/mokly-component-design.md#storybook-stories).
- **Reason:** The package row reaches `@mokly/ui`, the viewer, the design
  library, and the mockups, beyond the rule fix of the branch that found it.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Story row:** The Details row of a stories entry's page that names the
    story that the page renders.
  - **Storybook row:** The Details row after the Story row. Its link,
    `Open in Storybook`, opens the same story in the published Storybook in
    a new tab.
  - **Storybook row rule:** A story page shows its Storybook row when its
    story URL is a web address. Changes must also be not ready, or report the
    entry as anything but added.
  - **Web address:** An absolute `http:` or `https:` URL with a host and
    without user info.
- **Background:**
  - On 2026-11-25 the user answered where a story page links when the
    published Storybook does not hold the shown story. The page of an added
    entry has no Storybook link. A changed story keeps its link. While
    Changes is not ready, and in a build without Changes, every story page
    shows its link.
  - The sections "The Story And Storybook Rows" and "Added And Removed
    Entries" of `docs/protocol/mokly-storybook-links.md` state the rows and
    the rule. [Storybook Stories](../../docs/protocol/mokly-component-design.md#storybook-stories)
    states the rows of the design. The page has no status line for them.
  - The shell rows shipped on 2026-11-28 without a package row. `StoryRows`
    draws a `MetadataRow` labelled `Story`. It then draws a `MetadataRow`
    labelled `Storybook`, which holds an `ExternalLink` with the words
    `Open in Storybook`.
  - The mockups draw the same rows in `StoryHead`: a `MetaRow` named `story`,
    then a `MetaRow` named `storybook` that holds `StorybookLink`, then the
    Schemes row. `MetaRow` renders the registered `inspector/metadata-row`,
    and `StorybookLink` renders the registered `controls/external-link`. So
    both draw the same package components.
  - On 2026-11-28 the branch put the Changes part of the rule in
    `showsStorybookLink` of `@mokly/model`, which takes the entry's own
    `CatalogueChanges`. `StoryRows` and `linksStorybook` call it, and the
    mockups give each depicted story its Changes facts.
  - The same day the branch made `StoryRows` check the story URL with
    `webAddress` of `@mokly/ui/external-link`. `ExternalLink` takes only the
    checked value. The mockups draw the link without an address.
  - So the Changes part of the rule has one home. The labels `Story` and
    `Storybook`, the link words `Open in Storybook`, and the order of the two
    rows still live in both `StoryRows` and `StoryHead`.
  - The design catalogue test "Props retries and Storybook Details show the
    expected values" reads the `viewFacts` rows of the story pages. They
    require the Story and the Storybook rows on
    `design/canvas/stories/storybook` and `design/canvas/stories/failed`.
    They require the Story row alone on
    `design/canvas/stories/storybook/added`.
  - `AGENTS.md` puts every element of the shell in `@mokly/ui`. A package
    component takes props in and sends callbacks out. A design library
    component for a package component renders the package component.
- **Problem:** The shell and the mockups each compose the Story and
  Storybook rows: their labels, the link words, and their order. A change to
  one copy does not reach the other.
- **Impact if no action:** The shell and the mockups can show different
  labels or a different order, and only the view facts of three pages would
  notice.
- **Root question:** How do the shell and the mockups draw the Story and
  Storybook rows from one source?
- **Options:** The letters follow the options of the finding check of
  2026-11-28. The branch applied A, the function `showsStorybookLink`. This
  item's earlier options were E, a package row that holds the rule, G, which
  A applied, and H, no change.
  - **B.** Give `@mokly/ui` one Storybook row component. Effort: Medium.
    - It takes the story name, the story URL, and the entry's Changes facts
      as props.
    - It calls `showsStorybookLink` and `webAddress`, so it keeps the whole
      Storybook row rule.
    - It draws the Story row, then the Storybook row with the link, with the
      labels and the link words.
    - `StoryRows` passes the entry's facts. A new registered design component
      renders the package row in its form without an address, and
      `StoryHead` uses it.
    - Test the rows once under `packages/ui/tests`, and keep the three view
      facts passing.
    - Cost: a new package component and its stylesheet. It also needs a new
      design library entry with its saved variant, and the edits of each
      list that a new library variant needs.
  - **C.** Change nothing more. The Changes part of the rule has one home,
    and the labels and the order stay in two places. Effort: Small.
- **Left out:** A read model that leaves out the Storybook URL of an added
  entry. The link must show until Changes is ready, so the rule needs the
  live Changes state.
- **Wider fix:** B. One package row then holds the rule, the labels, and the
  order, so the shell and the mockups cannot disagree.
- **Previous examples:**
  - Commit `54e0a948e` of 2026-11-24 gave each story of the mockups a
    `storybook` flag beside its change status.
  - Commit `0774e6226` of 2026-11-25 derived that flag from the status.
  - On 2026-11-28 the branch moved the Changes part of the rule into
    `@mokly/model`.
- **Related:**
  - `plans/follow-ups/design-library-variant-single-list.md`: B adds a
    library component with a saved variant. That item removes one of the
    lists that each new variant must change. Apply it first, or edit the
    lists that it names.
  - `plans/follow-ups/design-views-draw-unregistered-links.md`: options that
    conflict. Its options C and D require each drawn link to lie in an
    instance range of `controls/external-link`. The design component of B
    draws the link inside its own range, so those checks must accept it.
  - `plans/follow-ups/index-readers-accept-any-story-url.md`: the same story
    URL. The package row of B must keep the web-address check, whatever that
    item decides for the readers.
  - `plans/follow-ups/ui-design-package-import.md`: B adds design library
    files that import `@mokly/ui` by repository path. That item decides how
    those imports look.
  - `plans/follow-ups/inspect-long-words-overflow.md`: the same Story row.
    That item lets a long story name wrap through one default on the root of
    the package Inspect panel. It covers the package row of B wherever that
    panel draws it, but not in the design mockups, which draw their own
    Inspect. They do not conflict.
  - `plans/follow-ups/hidden-labels-copy-clipping-rule.md`: the same
    `ExternalLink`. That item moves the rule that hides its new-tab label to
    a shared class. The package row of B draws the same link, so the two
    items do not conflict.
  - [story-mockup-details-rows.md](./story-mockup-details-rows.md): the same
    `StoryHead`. Option E of that item, one package component for the Details
    rows, also closes this item.
  - [canvas-component-heads-details-rows.md](./canvas-component-heads-details-rows.md):
    option C of that item, one package component for the Details rows, also
    closes this item.
  - [canvas-mockup-texts-misdescribe-panels.md](./canvas-mockup-texts-misdescribe-panels.md):
    the same Storybook row. That item rewords two comments that promise the
    row on every story state. B here moves the rule that leaves the row out
    into one package row.
- **Recommendation:** B. One package row serves the shell and the mockups,
  and one package test covers it.
- **Action:** fix after merge, apply B, because B reaches four packages and
  areas beyond the purpose of the branch that found it.
