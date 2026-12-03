# Hidden labels each copy the clipping rule

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-11-29, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 2,
  finding 82. It is the wider fix C, which the branch split off its direct
  fix.
- **Location:**
  - `packages/ui/src/reset/reset.css`, the stylesheet that gets the shared
    class.
  - The four copies that hide their element in every state, with the element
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
      `packages/ui/src/canvas-frame/frame-label.tsx:123`.
  - `packages/ui/src/shell-layout/shell-layout.css:40`, `.mbk-route-status`,
    the same rule in an older form, drawn at
    `packages/ui/src/shell-layout/shell-layout.tsx:86`.
  - The three copies that hide their element in some states only, which
    stay: `packages/ui/src/appearance-selector/appearance-selector.css:85`,
    `packages/ui/src/catalogue-tree/catalogue-tree.css:205-210`, and
    `packages/ui/src/entry-bar/entry-bar.css:62`.
  - `examples/basic/design-library/canvas/canvas-frame.css:94`,
    `.cv-frame-step-word`, a mockup copy in every state, drawn at
    `examples/basic/specs/design/library/canvas/canvas-frame.view.tsx:136`.
  - `examples/basic/design-library/chrome/appearance-selector.css:17`, a
    mockup copy under the compact flag.
  - The four package tests that name these classes in their expected markup:
    `packages/ui/tests/external-link.test.tsx:21`,
    `packages/ui/tests/change-mark.test.tsx:70`,
    `packages/ui/tests/shell-layout.test.tsx:54`, and
    `packages/ui/tests/embedded-layout.test.tsx:53`.
  - `packages/ui/README.md`:
    - `:52`, the paragraph of the reset class;
    - `:507`, the rule that the reset class is last in each class list;
    - `:569`, the file entry of `src/reset/reset.css`.
  - `crates/mkc-mokly-contract/fixtures/dogfood.tar.gz`, the contract fixture
    whose `mokly-viewer/shell.css` holds `.mbk-external-link-note`.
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
- **Background:**
  - The section "The Story And Storybook Rows" of
    `docs/protocol/mokly-storybook-links.md` says that an icon and a
    screen-reader label say that the link opens a new tab.
  - `ExternalLink` draws two forms: the live link with an address, and the
    static picture without one. Both hold the new-tab label, and
    `external-link.css` hides it with the clipping rule.
  - A view that does not load that stylesheet shows the label as visible text
    beside the icon. A design view loads it only through the registered use of
    `controls/external-link`, under the `$componentStylesheets` rule of
    `examples/basic/mokly.config.json`.
  - The viewer loads `reset.css` before every component stylesheet, at
    `packages/ui/src/styles.css:3`. Only `theme.css` comes before it.
  - Every design view loads `reset.css` too. Both design rules of
    `examples/basic/mokly.config.json` start with `design.css`, which imports
    `reset.css` at `examples/basic/design.css:17`.
  - Eight rules under `packages/ui/src` hide text from sight. Seven use the
    clipping rule. The route status uses the older form
    `clip: rect(0, 0, 0, 0)`, with `padding: 0`, `margin: -1px`, and
    `border: 0`.
  - Four of the seven copies and the route status hide their element in every
    state. The other three hide it in some states only:
    - the value of the Appearance control, below a window width of 56.25rem;
    - the changed text of a catalogue row, only in a changed row, with
      `display: none` in every other row;
    - the kind tag of the entry bar, only with a frame picker and a status.
  - The example design library has two more copies. `.cv-frame-step-word`
    hides in every state, and the value of the Appearance control hides under
    the compact flag.
  - `packages/ui/README.md:507` says that the reset class is last in the class
    list of each element.
  - On 2026-11-29 the branch extended `tests/browser/storybook_links.spec.ts`.
    It takes a screenshot of Details, removes the new-tab label in the page,
    and expects the same pixels. So the spec fails when the label shows.
  - The contract fixture holds the built viewer. `cargo xtask mokly-fixtures`
    regenerates it, and the drift check of the gate fails until its output is
    committed.
- **Problem:** Each hidden label carries its own copy of the clipping rule, in
  its own component stylesheet. So the label shows as visible text in each view
  that misses that one stylesheet. Each new hidden label adds one more copy.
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
    - Give the class to the four elements whose copy hides them in every
      state, and delete those four copies. Move the route status to the class
      too.
    - Put the class before `mbk-reset`, which stays last in each class list.
    - Keep the three copies that hide their element in some states only,
      because a class applies in every state.
    - Use the class for `.cv-frame-step-word` of the design library too.
    - Update the expected markup of the four package tests. Update the
      paragraph of the reset class and the file entry of
      `packages/ui/README.md`.
    - Run `cargo xtask mokly-fixtures`, and commit its output.
    - Cost: a component rule for the same element wins over the class,
      because `reset.css` loads before the component stylesheets. So give such
      an element no other rule for these properties.
  - **D.** Put the new-tab label on the icon, with `role="img"` and
    `aria-label`, and delete the hidden span. Cost: it covers the link only,
    and the other hidden labels keep their copies. Effort: Medium.
  - **E.** Store a cropped screenshot of the Storybook row as a baseline, and
    compare each run with it. Cost: it is the first stored screenshot baseline
    of the suite, and it checks the link only. Effort: Medium.
- **Left out:**
  - A, which the branch applied on 2026-11-29: the browser check of the
    visible result. It finds a lost rule for the link only.
  - A check of the markup alone. It cannot see a missing clipping rule.
  - Remove the new-tab label. The links page requires it.
  - Reuse `fo-sr-only` of the cloud app under `packages/app`. Mokly never
    depends on the cloud.
  - A lint that rejects a copy of the clipping rule outside `reset.css`. A new
    lint needs the user, and C removes the copies that it would find.
- **Wider fix:** C. The rule then lives once, in the stylesheet that every view
  loads before its component stylesheets, and a new hidden label reuses it.
- **Previous examples:**
  - `plans/follow-ups/design-views-draw-unregistered-links.md` records the
    same visible label in a design view that misses the link stylesheet.
  - The route status keeps an older form of the same rule.
- **Related:**
  - `plans/follow-ups/design-views-draw-unregistered-links.md`: a shared
    wider fix, in part. After C, a design view that draws the link without
    its registered use still hides the label, because every design view
    loads `reset.css`. The missing usage record and stylesheet link of that
    item stay.
  - `plans/follow-ups/reset-class-coverage-check.md`: the same
    `packages/ui/src/reset/reset.css` and the same README paragraph. Its
    option B checks that each element carries `mbk-reset`, last in its class
    list. C keeps `mbk-reset` last, so the two items do not conflict.
  - `plans/follow-ups/storybook-row-rule-single-source.md`: the same
    `ExternalLink` and the same Storybook row. Its option B draws the link
    inside one package row, and C changes only the class of the hidden label.
    They do not conflict.
  - `plans/follow-ups/inspect-long-words-overflow.md`: the same README,
    `packages/ui/README.md`, and the same contract fixture. Each item edits
    another paragraph and another rule, so they do not conflict.
  - [docs-deny-package-canvas-parts.md](docs-deny-package-canvas-parts.md):
    the mockup copy at `examples/basic/design-library/canvas/canvas-frame.css:94`
    exists because the canvas frame part keeps its own markup. Option C
    there makes the part render `CanvasFrame` and removes that copy.
- **Recommendation:** C. Every view loads the one rule before its component
  stylesheets. So each hidden label stays out of sight, also in a view that
  misses a component stylesheet.
- **Action:** fix after merge, apply C, because the shared class changes the
  markup and the styles of controls outside the diff of the branch.
