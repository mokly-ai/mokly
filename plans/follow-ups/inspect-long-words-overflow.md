# Long unbroken names overflow the Inspect panel

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-29, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 2,
  finding 80, with option D and the two places outside the scope of its
  finding check.
- **Location:**
  - `packages/ui/src/inspect-panel/inspect-panel.css:5`, `.mbk-inspect`, the
    root rule of Inspect.
  - `packages/ui/src/inspect-panel/inspect-panel.css:63`,
    `.mbk-inspect-title > h2`, the entry title, and `:161`,
    `.mbk-inspect-variant`, a variant row, with `height: 30px` at line 166.
  - `packages/ui/src/inspect-panel/inspect-panel.css:130`,
    `.mbk-inspect .mbk-meta-v`, the value of a Details row, and `:135`,
    `.mbk-inspect .mbk-code`, the wrapping rule of a path chip.
  - `packages/ui/src/metadata-row/metadata-row.css:20`, `.mbk-meta-v`, and
    `:58`, `.mbk-path`, the shared value and path rules.
  - `packages/ui/src/floating-panel/floating-panel.css:86`, the scroll body of
    the right panel.
  - `packages/ui/src/inspect-panel/inspect-head.tsx:70-76`, the title, and
    `packages/ui/src/inspect-panel/inspect-variants.tsx:40`, `VariantContent`,
    the label of a variant row.
  - `packages/viewer/src/shell/story_rows.tsx:53`, the Story row,
    `packages/viewer/src/shell/workspace_browse.tsx:39`, the sections of the
    Browse tab in the viewer, and
    `packages/viewer/src/shell/workspace_inspect.tsx:79`, the sections of
    Inspect.
  - `docs/mockups/src/screens/product/viewer/published-browse.tsx`, a cloud
    mockup that draws the Browse tab with the package Inspect panel.
  - `packages/ui/README.md:222-223`, the sentence of `InspectPanel`, in the
    paragraph at lines 214-256.
  - `tests/browser/storybook_links.spec.ts` and
    `tests/browser/storybook_links_fixture.ts`, the browser test of the Story
    row and its built catalogue.
- **Reason:** The overflow needs one long unbroken word, and the fix reaches
  Inspect text beyond the Story row that the branch added.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Inspect panel:** The body of two tabs of the right panel of the viewer
    shell, which `InspectPanel` of `packages/ui/src/inspect-panel` draws. The
    right panel has the tabs Browse, Inspect, and Changes. The Browse tab
    shows the selected entry's title, its Details rows, and its variants.
    Inspect shows the Layers tree of `@mokly/ui/layers-tree` above the
    selection, Props, and Usage. A Layers row never wraps: its region scrolls
    sideways.
  - **Details:** The rows below the title in the Browse tab, such as Source,
    Story, and Storybook. `MetadataRow` draws each row as a label column and a value
    column.
  - **Story row:** The Details row of a stories entry that names the story
    that the page renders.
- **Background:**
  - A story name is the story's `name`, else its `storyName`, else
    Storybook's start case of the export name.
    `packages/mokly/src/sidecar/story-reader.ts:147-152` reads it in that
    order.
  - Start case puts a space at each change from a lower-case to an upper-case
    letter, at each digit, and at each `_`, `-`, or `.`. So `VeryLongName`
    gives `Very Long Name`, but `Supercalifragilisticexpialidocious` stays
    one word. An authored `name` or `storyName` can hold any word.
  - The entry title of a stories entry is the last part of the meta `title`.
    Without one, it is the name of the meta `component`, else the file name,
    in `entryTitle` at `story-reader.ts:271-285`. Start case does not change
    it.
  - The Story row shows the name as plain text. Each row of the variant list
    shows the name of a variant. The head shows the entry title in an `h2`.
  - The right panel is 312px wide, and 284px below a window width of
    73.75rem, at `floating-panel.css:66` and `:104`, unless a current host
    tab of an embedding app gives it another width. In the Browse tab, a
    Details row has an 84px label column and an 8px gap, at
    `inspect-panel.css:115`, inside
    14px of padding. A value then has about 190px.
  - The scroll body of the panel, `.mbk-float-body[data-floating-scroll]` at
    `floating-panel.css:86`, sets `overflow-y: auto`. So the browser also
    scrolls it sideways when a line is wider than the panel.
  - The head, the Details rows, and the variant list set no `overflow-wrap`
    for plain text. Only a path chip has a rule there:
    `.mbk-inspect .mbk-code` and `.mbk-path` set `overflow-wrap: break-word`,
    and `.mbk-path-part` keeps each folder name whole with
    `white-space: nowrap`.
  - So a path wraps only after a `/`, as
    `docs/protocol/mokly-shell-design.md:132` says.
  - Other sections of Inspect already wrap a long word with
    `overflow-wrap: anywhere`:
    - the prop names of the Selection section, at
      `packages/ui/src/inspect-selection/inspect-selection.css:55`, and its
      source path, at `:85`;
    - the field labels of Props, at
      `packages/ui/src/prop-field/prop-field.css:20`;
    - the saved values, at `packages/ui/src/props-panel/props-panel.css:22`.
  - The reset class `mbk-reset` of `packages/ui/src/reset/reset.css` sets no
    `overflow-wrap`. So a value that `.mbk-inspect` sets reaches every element
    of Inspect.
  - In the viewer, two files put these sections in the Inspect panel:
    - `workspace_browse.tsx`, from line 39, puts the head with its Details
      rows, the evidence, the variant list, and Frames in the Browse tab;
    - `workspace_inspect.tsx`, from line 78, puts the Layers tree above
      Selection and the folds Props and Usage in Inspect.
  - The cloud mockup `published-browse.tsx` draws the Browse tab with the
    package Inspect panel.
    Its view, `published-viewer.tsx:7`, loads `@mokly/ui/styles.css`, which
    imports `inspect-panel.css` at `packages/ui/src/styles.css:18`.
  - The design mockups under `examples/basic` draw their own Inspect parts,
    and they do not load `inspect-panel.css`.
  - The cloud contract fixtures under `crates/mkc-mokly-contract/fixtures/`
    carry a frozen copy of the browser build of `@mokly/viewer`, in
    `viewer-client.tar.gz`. So a change of the viewer markup or styles, as in
    each option of this item, leaves them unchanged, and
    `cargo xtask mokly-fixtures` needs no run.
- **Problem:** A word that is wider than its column runs past the panel edge in
  three places. They are the value of a Details row, such as the Story row,
  the title, and the label of a variant row. The title and the label are flex
  items, and a wrapped label would overflow the fixed `30px` of a variant row.
- **Screenshot:** None, because the review that found the problem took no
  picture, and no later branch captured the screen. A picture would box the
  Story value where a long unbroken story name crosses the edge of the Browse tab.
- **Impact if no action:** Readers must scroll sideways to read the full name.
  The scroll also moves the other Details rows out of view.
- **Root question:** How does Inspect show each complete name and value within
  the width of the panel, also a long word without spaces?
- **Options:**
  - **A.** Let the Story value wrap a long word. Add a narrow-panel browser
    case for a long unbroken name. Cost: the title and the variant rows still
    overflow. Effort: Small.
  - **B.** Let the shared Details value column of Inspect wrap a long word by
    default. Keep the path chip rules. Add the same browser case. Cost: the
    title and the variant rows still overflow. Effort: Small.
  - **C.** Add a shared component for plain Details values that wraps long
    text, and move each plain-text value to it. Cost: every plain value moves,
    and the title and the variant rows still overflow. Effort: Medium.
  - **D.** Wrap all text of Inspect by default. Effort: Small.
    - Set `overflow-wrap: anywhere` on `.mbk-inspect` in
      `packages/ui/src/inspect-panel/inspect-panel.css`. Every element of
      Inspect inherits it.
    - Use `anywhere`, not `break-word`. Only `anywhere` lowers the minimum
      content width of a long word. So a flex item, such as the title or a
      variant label, can shrink and wrap.
    - Change `height: 30px` of `.mbk-inspect-variant` to `min-height: 30px`,
      so that a wrapped label makes its row taller.
    - The path chip rules set their own `overflow-wrap`, which overrides the
      inherited value. So a path still wraps only after a `/`. An element with
      `white-space: nowrap` keeps its one line.
    - Add one sentence to the `InspectPanel` paragraph of
      `packages/ui/README.md`: Inspect wraps a word that is wider than its
      column at any point.
    - Add a browser case with a long unbroken `name` on the first story and
      on a variant. At the width of the panel, check that the scroll body has
      no sideways scroll. Check that the Story value and the variant row stay
      inside the panel.
    - Run the cloud mockup check of `docs/mockups/README.md`,
      `npm run mockups:check`.
    - Cost: a flex item of Inspect can now shrink below its longest word.
      Compare each section of Inspect before and after the change at the
      narrow panel width, in the viewer and in the cloud mockup.
- **Left out:**
  - Cut the name with an ellipsis. It hides the information that the Story
    row exists to show.
  - Put the label of each Details row above its value. It changes the panel
    layout for a problem that wrapping solves.
  - `overflow-wrap: break-word` on `.mbk-inspect`. It wraps the Details value,
    but not the title or a variant label, because a flex item keeps the width
    of its longest word.
  - `word-break: break-all`. It breaks every word at the end of a line, also a
    short word that fits on the next line.
- **Wider fix:** D. One default on the root of Inspect covers each name and
  value that Inspect draws, also a later row.
- **Previous examples:** The Canvas redesign, commit `6d4f4f6cf` of
  2026-11-24, gave the prop names and the source path of the Selection
  section `overflow-wrap: anywhere`, at
  `packages/ui/src/inspect-selection/inspect-selection.css:55` and `:85`.
- **Related:**
  - `plans/follow-ups/storybook-row-rule-single-source.md`: the same Story
    row. Its option B moves the Story and Storybook rows into one `@mokly/ui`
    row. D covers that row where the package Inspect panel draws it, in the
    viewer and in the cloud mockup. The two items do not conflict.
  - `plans/follow-ups/browser-cleanup-misses-running-setup.md`: the same
    fixture, `tests/browser/storybook_links_fixture.ts`, when the browser case
    of D uses it. That item changes the cleanup of the fixture, and D adds
    sources to it. They do not conflict.
  - `plans/follow-ups/hidden-labels-copy-clipping-rule.md`: the same README,
    `packages/ui/README.md`, and the same variant row. That item moves the
    rule that hides the word `Changed` of a variant row to a shared class.
    Each item edits another paragraph and another rule, so they do not
    conflict.
  - `plans/follow-ups/wrapping-parts-shared-component.md`: the same overflow
    in Inspect, and the same `metadata-row.css`. D keeps the path chip rules,
    so a path segment wider than the chip still runs past its edge after D.
    That item lets such a segment wrap inside the chip. They do not conflict.
  - `plans/follow-ups/unmarked-lists-lose-list-role.md`: the same variant
    list, in `inspect-variants.tsx` and `inspect-panel.css`. That item gives the
    list its list role, and D changes the label and the height of each row.
    They do not conflict.
  - `plans/follow-ups/evidence-type-in-package-sheet.md`: the same text of
    the evidence of the Inspect panel, which D lets wrap a long word. That item gives the
    text its type and its inset. They do not conflict.
  - `plans/follow-ups/moved-code-pointers-have-no-report.md`: the same class.
    A split of `inspect-head.tsx` on 2026-12-08 left this item's pointers on
    the old file. Its option C, which waits for the user, would list such
    pointers at the change.
  - `plans/follow-ups/design-copies-of-package-parts.md`: a weak link, the
    same stylesheet. The design mockups draw their own Inspect parts and do
    not load `inspect-panel.css`, so D here does not reach them. That item's
    option B renders the package parts in the design mockups, which then get
    D's default too. They do not conflict.
- **Recommendation:** D. One inherited default keeps every name and value of
  Inspect inside the panel, and the path chips keep their rule.
- **Action:** fix after merge, apply D, because the overflow needs one long
  unbroken word, and D reaches Inspect text beyond the diff of the branch.
