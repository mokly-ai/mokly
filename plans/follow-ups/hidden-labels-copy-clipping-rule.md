# Hidden labels each copy the clipping rule

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-11-29, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 2,
  finding 82. It is the wider fix C, which the branch split off its direct
  fix. On 2026-12-04, review round 1 of the branch
  `calummoore/expandable-file-cards-in-comparison-ngb7`, finding 5, updated
  it. It added the count label of the evidence file cards, two copies that
  the item missed, and option F.
- **Location:**
  - `packages/ui/src/reset/reset.css`, the stylesheet that gets the shared
    class.
  - The seven copies that hide their element in every state, with the element
    that each one hides:
    - `packages/ui/src/external-link/external-link.css:13`,
      `.mbk-external-link-note`, drawn at
      `packages/ui/src/external-link/external-link.tsx:66`.
    - `packages/ui/src/change-mark/change-mark.css:19`,
      `.mbk-view-changed-text`, drawn at
      `packages/ui/src/change-mark/change-mark.tsx:33`.
    - `packages/ui/src/frames-filter/frames-filter.css:162`,
      `.mbk-frames-description`, drawn at
      `packages/ui/src/frames-filter/frames-filter.tsx:171`.
    - `packages/ui/src/canvas-frame/canvas-frame.css:162`,
      `.mbk-canvas-frame-step-word`, drawn at
      `packages/ui/src/canvas-frame/frame-label.tsx:128`.
    - `packages/ui/src/inspect-panel/inspect-panel.css:214`,
      `.mbk-inspect-variant-changed-text`, drawn at
      `packages/ui/src/inspect-panel/inspect-variants.tsx:58`.
    - `packages/ui/src/comparison-evidence/comparison-evidence.css:173`,
      `.mbk-evidence-count-text`, drawn at
      `packages/ui/src/comparison-evidence/file-card.tsx:62`.
    - `packages/ui/src/avatar-stack/avatar-stack.css:122`,
      `.mbk-avatar-stack-status-text`, drawn at
      `packages/ui/src/avatar-stack/avatar-stack.tsx:57`.
  - `packages/ui/src/shell-layout/shell-layout.css:40`, `.mbk-route-status`,
    the same rule in an older form, drawn at
    `packages/ui/src/shell-layout/shell-layout.tsx:86`.
  - The three copies that hide their element in some states only, which
    stay: `packages/ui/src/appearance-selector/appearance-selector.css:85`,
    `packages/ui/src/catalogue-tree/catalogue-tree.css:216-221`, and
    `packages/ui/src/entry-bar/entry-bar.css:62`.
  - `docs/design/design-library/canvas/canvas-frame.css:94`,
    `.cv-frame-step-word`, a mockup copy in every state, drawn at
    `docs/design/specs/library/canvas/canvas-frame.view.tsx:136`.
  - `docs/design/design-canvas-inspect.css:172`, `.cv-variant-changed-text`,
    a mockup copy in every state, drawn at
    `docs/design/specs/canvas/parts/inspect_variants.tsx:31`.
  - `docs/design/design-library/chrome/appearance-selector.css:17`, a
    mockup copy under the compact flag.
  - The tests that name these classes in their expected markup:
    - The four package tests `packages/ui/tests/external-link.test.tsx:21`,
      `packages/ui/tests/change-mark.test.tsx:70`,
      `packages/ui/tests/shell-layout.test.tsx:54`, and
      `packages/ui/tests/embedded-layout.test.tsx:53`.
    - The package test and the test helper that name the count label:
      - `packages/ui/tests/comparison-evidence.test.tsx:111`.
      - `tests/helpers/evidence_card_markup.ts:54`, the expected card markup
        that the evidence tests under `tests/` and `packages/viewer/tests`
        share.
  - `packages/ui/README.md`:
    - `:52`, the paragraph of the reset class.
    - `:641`, the rule that the reset class is last in each class list.
    - `:703`, the file entry of `src/reset/reset.css`.
- **Reason:** The shared class changes the markup and the styles of controls
  besides the link, outside the diff of the branch that found it.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Reset class:** `mbk-reset` in `packages/ui/src/reset/reset.css`. Each
    `@mokly/ui` component puts it on every element that it renders.
  - **Clipping rule:** The six declarations that hide text from sight and
    keep it for assistive technology: `position: absolute`, `width: 1px`,
    `height: 1px`, `overflow: hidden`, `clip-path: inset(50%)`, and
    `white-space: nowrap`.
  - **New-tab label:** The text ` (opens in a new tab)` that `ExternalLink`
    puts after the words and the icon of the link, in a `span` with the class
    `mbk-external-link-note`.
  - **Count label:** The words of the count of a comparison evidence file
    card, such as `2 changed styles`, in a `span` with the class
    `mbk-evidence-count-text`.
- **Background:**
  - The section "The Story And Storybook Rows" of
    `docs/protocol/mokly-storybook-links.md` says that an icon and a
    screen-reader label say that the link opens a new tab.
  - `ExternalLink` draws two forms: the live link with an address, and the
    static picture without one. Both hold the new-tab label, and
    `external-link.css` hides it with the clipping rule.
  - A view that does not load that stylesheet shows the label as visible text
    beside the icon. A design view loads it only through the registered use of
    `controls/external-link`, under the `$componentStylesheets` rule of the
    design part in `mokly.config.json`.
  - The viewer loads `reset.css` before every component stylesheet, at
    `packages/ui/src/styles.css:3`. Only `theme.css` comes before it.
  - Every design view loads `reset.css` too. Both design rules of
    `mokly.config.json` start with `design.css`, which imports
    `reset.css` at `docs/design/design.css:17`.
  - Eleven rules under `packages/ui/src` hide text from sight. Ten use the
    clipping rule. The route status uses the older form
    `clip: rect(0, 0, 0, 0)`, with `padding: 0`, `margin: -1px`, and
    `border: 0`.
  - Seven of the ten copies and the route status hide their element in every
    state. Three of the seven came after 2026-11-29:
    - Commit `a52bb078a` of 2026-12-02 added
      `.mbk-inspect-variant-changed-text`, the word `Changed` of a changed
      variant row of Inspect, and its mockup copy `.cv-variant-changed-text`.
    - The branch `calummoore/expandable-file-cards-in-comparison-ngb7` added
      the count label on 2026-12-04. The pill of the count shows the number,
      which assistive technology skips, and the count label names it.
      `docs/protocol/mokly-css-evidence-shell.md:45-46` requires that
      assistive technology reads the count as words.
    - Commit `fdc20df03` of 2026-12-04, on the branch
      `calummoore/live-presence-cursors-implementation-degj`, added
      `.mbk-avatar-stack-status-text`. It is the word `Reconnecting`, in a
      `span` with `role="status"`, that the people stack gives assistive
      technology while the people wait for a reconnect.
  - The other three copies hide their element in some states only:
    - the value of the Appearance control, below a window width of 56.25rem;
    - the changed text of a catalogue row, only in a changed row, with
      `display: none` in every other row;
    - the kind tag of the entry bar, only with a frame picker and a status.
  - The example design styles have three more copies. `.cv-frame-step-word`
    of the design library and `.cv-variant-changed-text` of
    `docs/design/design-canvas-inspect.css` hide in every state. The value
    of the Appearance control of the design library hides under the compact
    flag.
  - `packages/ui/README.md:688` says that the reset class is last in the class
    list of each element.
  - On 2026-11-29 the branch extended `tests/browser/storybook_links.spec.ts`.
    It takes a screenshot of Details, removes the new-tab label in the page,
    and expects the same pixels. So the spec fails when the label shows.
  - The cloud contract fixtures under `crates/mkc-mokly-contract/fixtures/`
    carry a frozen copy of the browser build of `@mokly/viewer`, in
    `viewer-client.tar.gz`. So a change of the viewer markup or styles, as in
    each option of this item, leaves them unchanged, and
    `cargo xtask mokly-fixtures` needs no run.
- **Problem:** Each hidden label carries its own copy of the clipping rule, in
  its own component stylesheet. So the label shows as visible text in each view
  that misses that one stylesheet. Each new hidden label adds one more copy.
- **Screenshot:** None, because no known view shows the problem now. A picture
  would box the words ` (opens in a new tab)` beside the Storybook link, in a
  view that misses `external-link.css`.
- **Impact if no action:** A view that misses a component stylesheet shows the
  hidden words beside the visible ones. The copies can drift apart, as the
  older form of the route status shows.
- **Root question:** How does each label that only assistive technology reads
  stay out of sight in every view that draws it?
- **Options:** The letters follow the options of the finding and of its finding
  check on the source branch. The branch applied A. A is under **Left out**.
  - **B.** Give the live link its accessible name from its words and the
    new-tab label, through `aria-label`. Keep the hidden text in the static
    form. Cost: it covers the live link only, and the static form keeps the
    copy. Effort: Medium.
  - **C.** One shared class for text that only assistive technology reads.
    Effort: Medium.
    - Add one class, for example `mbk-visually-hidden`, with the clipping rule
      to `packages/ui/src/reset/reset.css`.
    - Give the class to the seven elements whose copy hides them in every
      state, and delete those seven copies. Move the route status to the class
      too.
    - Put the class before `mbk-reset`, which stays last in each class list.
    - Keep the three copies that hide their element in some states only,
      because a class applies in every state.
    - Use the class for `.cv-frame-step-word` of the design library and for
      `.cv-variant-changed-text` of `docs/design/design-canvas-inspect.css`
      too. Both sheets are configured design styles, so run the mockup check
      of `AGENTS.md`: `npm run build`, then
      `npm run mockups:check`.
      Then smoke-test the changed pages through `npm run mockups:serve`.
    - Update the expected markup of the four package tests, and of the
      package test and the test helper of the count label. Update the
      paragraph of the reset class and the file entry of
      `packages/ui/README.md`.
    - Cost: a component rule for the same element wins over the class,
      because `reset.css` loads before the component stylesheets. So give such
      an element no other rule for these properties.
  - **D.** Put the new-tab label on the icon, with `role="img"` and
    `aria-label`, and delete the hidden span. Cost: it covers the link only,
    and the other hidden labels keep their copies. Effort: Medium.
  - **E.** Store a cropped screenshot of the Storybook row as a baseline, and
    compare each run with it. Cost: it is the first stored screenshot baseline
    of the suite, and it checks the link only. Effort: Medium.
  - **F.** C with a component. The finding check of the evidence file cards
    gave this option the letter D, which this item already used. Effort:
    Medium.
    - Add a `@mokly/ui` component, for example `HiddenText`, that draws a
      `span` with the shared class of C, before `mbk-reset`.
    - Use it for the count label and for each other label in a `span` that
      hides in every state. The route status is a `p` with its own role, so
      it takes the class directly.
    - Cost: one more component, its export, its test, and its README entry.
    - Gain: the component sets the class order that
      `packages/ui/README.md:688` requires, and authors find it among the
      package components.
- **Left out:**
  - A, which the branch applied on 2026-11-29: the browser check of the
    visible result. It finds a lost rule for the link only.
  - Two forms that name the count of a file card alone, which the evidence
    file cards branch weighed on 2026-12-04. One puts the whole spoken name on
    the card header. The other names the pill with `role="img"` and
    `aria-label`. Each fixes the count alone, and the other hidden labels keep
    their copies. The header form also repeats the file's title in an
    attribute.
  - A check of the markup alone. It cannot see a missing clipping rule.
  - Remove the new-tab label. The links page requires it.
  - Reuse `fo-sr-only` of the cloud app under `packages/app`. Mokly never
    depends on the cloud.
  - A lint that rejects a copy of the clipping rule outside `reset.css`. A new
    lint needs the user, and C removes the copies that it would find.
- **Wider fix:** C. The rule then lives once, in the stylesheet that every view
  loads before its component stylesheets, and a new hidden label reuses it.
  C ranks above F, its form with a component. Both are structural fixes. The
  class reaches every hidden label, the `p` of the route status and the plain
  `span` labels of the design mockups included. F draws only a `span`, so it
  still needs the class for those, and it adds a second way to apply one
  rule. Its one gain, the class order, is already a rule at
  `packages/ui/README.md:688`.
- **Previous examples:**
  - `design-views-draw-unregistered-links.md` recorded the same visible
    label in a design view that missed the link stylesheet. Its proposed
    checks closed when the design tests were removed.
  - The route status keeps an older form of the same rule.
  - Since 2026-11-29, three more package copies and one more mockup copy came
    in, as **Background** says.
- **Related:**
  - `plans/follow-ups/reset-class-coverage-check.md`: the same
    `packages/ui/src/reset/reset.css` and the same README paragraph. Its
    option B checks that each element carries `mbk-reset`. C keeps
    `mbk-reset` on each element, last in its class list, so the two items do
    not conflict.
  - `plans/follow-ups/storybook-row-rule-single-source.md`: the same
    `ExternalLink` and the same Storybook row. Its option B draws the link
    inside one package row, and C changes only the class of the hidden label.
    They do not conflict.
  - `plans/follow-ups/inspect-long-words-overflow.md`: the same README,
    `packages/ui/README.md`, and the same row of the Variants list. That item
    lets the label of a variant row wrap and makes the row grow. C changes the
    class of the hidden word `Changed` in the same row. Each item edits
    another rule, so they do not conflict.
  - [docs-deny-package-canvas-parts.md](docs-deny-package-canvas-parts.md):
    the mockup copy at `docs/design/design-library/canvas/canvas-frame.css:94`
    exists because the canvas frame part keeps its own markup. Option C
    there makes the part render `CanvasFrame` and removes that copy.
  - `plans/follow-ups/unmarked-lists-lose-list-role.md`: the same Variants
    list and the same README. That item gives the list of variants its
    list role, and C changes the hidden word inside a variant row. They do
    not conflict.
  - `plans/follow-ups/wrapping-parts-shared-component.md`: the same
    `file-card.tsx` and `comparison-evidence.css`. That item moves `Parts` and
    the part rule out, and C changes the class of the count label in
    `StyleCount`. They do not conflict.
  - `plans/follow-ups/evidence-type-in-package-sheet.md`: the same
    `comparison-evidence.css`. That item moves the type of the evidence into
    the sheet, and C deletes the clipping rule of the count label from it.
    They do not conflict.
  - `plans/follow-ups/evidence-paired-props-unstyled.md`: the same
    `comparison-evidence.css`. That item adds the rules of the paired props
    to the sheet, and C deletes the clipping rule of the count label from it.
    They do not conflict.
  - `plans/follow-ups/evidence-cards-keep-state-across-pages.md`: the same
    `file-card.tsx`. Its option E changes the disclosure of `FileCard`, and C
    changes the class of the count label. They do not conflict.
  - `plans/follow-ups/evidence-cards-share-state-across-a-variant-set.md`: the
    same `file-card.tsx`. Its option C changes the disclosure of `FileCard`,
    and C here changes the class of the count label. They do not conflict.
  - `plans/follow-ups/viewer-frame-failure-note-placement.md`: the same
    `packages/ui/src/canvas-frame/canvas-frame.css`. C deletes the rule
    `.mbk-canvas-frame-step-word` at lines 162-169, which moves line 295 that
    that item cites. Update that pointer with C. They do not conflict.
  - `plans/follow-ups/moved-code-pointers-have-no-report.md`: the same class.
    A split of `inspect-head.tsx` on 2026-12-08 left this item's pointer on
    the old file. Its option C, which waits for the user, would list such
    pointers at the change.
  - [design-copies-of-package-parts.md](./design-copies-of-package-parts.md):
    the same mockup copy. Its option B renders the package `InspectVariants`
    in the design mockups and deletes the copied `.cv-variant-changed-text`
    of `docs/design/design-canvas-inspect.css:172`, which C here moves to
    the shared class. When B lands first, C has one mockup copy less to
    change. Neither item waits for the other.
  - [follow-up-code-lists-go-stale.md](./follow-up-code-lists-go-stale.md):
    this item is a case of that class. Its list of copies missed the three
    copies that came after 2026-11-29, as **Previous examples** says. That
    item's option B would give the list its pattern and its command.
  - `plans/follow-ups/compare-controls-cover-small-frames.md`: the same files.
    Its option C lets a frame label and its tags run past the edge of a narrow
    frame, in `packages/ui/src/canvas-frame/canvas-frame.css` and
    `frame-label.tsx`, where C here changes the clipping of hidden labels.
  - `plans/follow-ups/design-canvas-parts-copy-package-parts.md`: the same
    code. Its options C and D make the design frame render the package
    `CanvasFrame`, which removes the mockup copy `.cv-frame-step-word` at
    `docs/design/design-library/canvas/canvas-frame.css:94`. C here then
    covers the step word through the package copy only. They do not
    conflict.
  - `plans/follow-ups/bounded-host-text-part.md`: the same approach and
    possibly the same file. Its option B gives `@mokly/ui` one bounded text
    part for host text, such as a name or a place, and can put its class in
    `packages/ui/src/reset/reset.css` beside the class of C. They do not
    conflict, and neither waits for the other.
- **Recommendation:** C. Every view loads the one rule before its component
  stylesheets. So each hidden label stays out of sight, also in a view that
  misses a component stylesheet.
- **Action:** fix after merge, apply C, because the shared class changes the
  markup and the styles of controls outside the diff of the branch.
