# Docs say the package lacks the Canvas parts

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`: a problem outside the
  scope that the check of finding 19 of its second review found. Updated on
  2026-12-09 from the branch `calummoore/json-data-views-mm0d`, review round
  5, finding 903: the design library's copy of the Canvas glyphs, and
  options D and E.
- **Location:** `docs/protocol/mokly-design-component-library-canvas.md:6-10`,
  `docs/protocol/mokly-design-components.md:14-23`,
  `examples/basic/specs/design/library/README.md:12-18`, and
  `examples/basic/README.md:189-197`; the package
  components under `packages/ui/src`; and the library parts under
  `examples/basic/specs/design/library/canvas/`, `panels/`, and `inspector/`;
  the glyph module `examples/basic/specs/design/library/canvas/glyphs.tsx`
  and the scaffold parts under `examples/basic/specs/design/canvas/parts/`
  that call `CanvasGlyph`; and the package glyphs in
  `packages/ui/src/icons/canvas-icons.tsx`.
- **Reason:** The statements are older than the branch that found them, and
  the recommended fix replaces mockup parts that are on `origin/main`.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Design library:** the shared mockup components of the example catalogue
    under `examples/basic/specs/design/library`, published under
    `design/library/`.
  - **Canvas viewer parts:** the library parts that draw the Canvas viewer:
    the `canvas` and `panels` groups, and the Frames filter, the box model,
    and the Layers tree of the `inspector` group. The `canvas` group's
    pointer pictures the reader's input, which the viewer never draws. Since
    Milestone 19 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-19-the-layers-tree) (2026-12-09), the Layers
    tree renders the package tree, and its row is in the library inventory
    `docs/protocol/mokly-design-component-library.md`.
- **Background:**
  - The design components contract says that a library component which
    `@mokly/ui` provides renders that package component and keeps no copy of
    its markup or CSS. Its decision: the mockup renders the package component,
    because two implementations drift
    (`docs/protocol/mokly-design-components.md:14-20`). Eleven library
    components render a package component in this way: the ten of the
    library inventory, and since 2026-12-09 the Layers tree.
  - Four places said that `@mokly/ui` does not provide the Canvas viewer
    parts, so each part implements its own markup and stylesheet. The merge
    of `main` into the live presence branch,
    `calummoore/live-presence-cursors-implementation-degj`, reworded them,
    because that branch's cursor, row readers and remote selection render
    `@mokly/ui` parts. They no longer say that the package lacks the parts:
    - `docs/protocol/mokly-design-component-library-canvas.md:6-10`: each
      part implements its own markup and stylesheet, apart from the cursor
      and the row readers, which render the `@mokly/ui` parts, and the
      selection draws another person's selection with the package selection
      of other readers;
    - `docs/protocol/mokly-design-components.md:20-23`: the Canvas viewer
      parts page says which Canvas parts render their package part and which
      keep their own markup and stylesheet;
    - `examples/basic/specs/design/library/README.md:12-18`: that page says
      which parts render their package part, and the pointer implements its
      own markup;
    - `examples/basic/README.md:189-197`: that page lists the shared parts
      and says which of them render their `@mokly/ui` part, and the pointer
      pictures the reader's input.
  - `packages/ui/src` exports a component for eleven of these parts. Each
    library part keeps its own markup:
    - `canvas/canvas-frame`: `CanvasFrame`, in `canvas-frame/`;
    - `canvas/zoom-pill`: `CanvasZoomPill`, in `canvas-zoom-pill/`;
    - `canvas/selection`: `CanvasSelection`, in `canvas-selection/`;
    - `canvas/swipe-divider`: `SwipeDivider`, in `swipe-divider/`;
    - `panels/floating-panel`: `FloatingPanel`, in `floating-panel/`;
    - `panels/panel-tabs`: `PanelTabs`, in `panel-tabs/`;
    - `panels/phone-dock`: `CanvasDock`, in `canvas-dock/`;
    - `panels/change-stepper`: `ChangeStepper`, in `change-stepper/`;
    - `panels/compare-modes`: `CompareModes`, in `compare-modes/`;
    - `inspector/frames-filter`: `FramesFilter`, in `frames-filter/`;
    - `inspector/box-model`: `BoxModel`, in `inspect-selection/box-model.tsx`.
  - The pointer has no package component. The branch
    `calummoore/element-inspection-mockups-m16-a9kk` added it and the Layers
    tree part. Milestone 19 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-19-the-layers-tree) added
    `LayersTree` of `@mokly/ui/layers-tree` on 2026-12-09. The Layers tree
    part now renders it, and its sheet imports the package stylesheet. The
    canvas page `docs/protocol/mokly-design-component-library-canvas.md:10-12`
    and `examples/basic/specs/design/library/README.md:16-17` say that the
    Layers tree renders the package tree, and its row and its data item moved
    to `docs/protocol/mokly-design-component-library.md`.
  - One drift of this kind, which the check of finding 201 of review round 1
    of pull request #797 found on 2026-12-09: the mockups' panel body draws a
    thin hairline thumb, `scrollbar-color: var(--cv-line-strong) transparent`
    and `scrollbar-width: thin` at
    `examples/basic/design-library/panels/floating-panel.css:45-46`, but the
    shipped panel body at `packages/ui/src/floating-panel/floating-panel.css:84-88`
    draws the browser's scrollbar. So the mockups do not show the product's
    panel scrollbar. The same review made each scroll thumb that the shell
    draws in its own colour a control graphic in the control edge colour,
    and a scroller that keeps the browser's own scrollbar stays outside that
    rule. The mockups' panel body draws its thumb in its own hairline colour,
    so it also breaks that rule. Option C removes the drift.
  - The Canvas artboards and the design tests address the parts by their own
    classes. For example, `tests/fixtures/design/expectations.json` scopes
    link cases to `cv-ptabs`, `cv-dock`, `cv-zoom`, and `cv-sel`.
  - The sentences at `mokly-design-component-library-canvas.md:5-8` and
    `mokly-design-components.md:20-23` no longer give the totals or the
    member lists of the library, so the inventory tables are the only list.
    The change that removed the totals kept the clause on the package, which
    this item corrects.
  - The design library keeps its own copy of the Canvas glyphs: `CanvasGlyph`
    in `examples/basic/specs/design/library/canvas/glyphs.tsx`, with 24 names
    and a stroke table. `@mokly/ui` draws the shipped set as `CanvasIcon` in
    `packages/ui/src/icons/canvas-icons.tsx`. 16 other files under
    `examples/basic/specs` call `CanvasGlyph`, among them the library parts
    and six scaffold files of the Canvas artboards. On 2026-12-09, review
    round 5 of the element inspection branch found the `slot` glyph of that
    copy with no drawer after Milestone 19 made the Layers part render the
    package tree, which draws its own `slot` icon. The fix of that day
    deleted the glyph.
  - Scaffold calls that the element inspection branch added draw the copy of
    `CanvasIcon` glyphs, such as
    `examples/basic/specs/design/canvas/parts/inspect_element.tsx:23-54` and
    `examples/basic/specs/design/canvas/parts/selection.tsx:179`. The rule at
    `docs/protocol/mokly-design-components.md:31-38` says that every other
    artboard part that a package component provides renders that component,
    the scaffolds included. No record says whether a glyph is such a part.
  - The package components and the statements both came with the Canvas
    redesign, commit `6d4f4f6cf` of 2026-11-24. No record says why the parts
    keep their own markup.
- **Problem:** The eleven parts that a package component matches keep their
  own markup and stylesheet, so they do not follow the contract's rule for a
  component that the package provides. Since the merge of live presence, the
  four statements no longer say that the package lacks the parts. They say
  that each part keeps its own markup, apart from the cursor and the row
  readers, and they record no exception to the rule. The design library
  also keeps a second copy of the package's Canvas glyphs, and a glyph can
  lose its last drawer and stay, as `slot` did.
- **Impact if no action:** The mockup copies can drift from the shipped
  components, and the docs keep an unexplained exception to the contract's
  rule.
- **Root question:** How do the Canvas viewer parts of the design library
  relate to the `@mokly/ui` components that already exist?
- **Options:**
  - **A.** State in the four statements that the package provides these
    components and that the library parts still keep their own markup. It
    records a known exception to the contract's rule. Effort: Small.
  - **B.** Keep the parts, and add a decision to the contract that the Canvas
    viewer parts keep their own markup, with its reason. It changes the
    contract's rule for these parts. Effort: Small.
  - **C.** Make the eleven library parts render the package components, as
    the ten other components do, and state in the four statements that they
    render them. Each
    part's samples and stylesheet change, and the Canvas mockups must keep
    their static props. Effort: Large.
  - **D.** Do C, and draw the package's `CanvasIcon` in the Canvas parts and
    scaffolds in place of the design library's own glyph set. Keep only the
    glyphs that the package lacks, such as the pointer. It replaces mockup
    markup on `origin/main`. Effort: Large.
  - **E.** Do C, and keep `CanvasGlyph` and its `svg.cv-glyph` wrapper, so no
    part's markup changes. Effort: Large.
    - `CanvasGlyph` takes the names of `CanvasIconName`. It draws their
      strokes from `packages/ui/src/icons/canvas-icons.tsx`, through a
      stroke function that the module exports. The public `icons` entry does
      not export that function, so the public surface of `@mokly/ui` stays
      the same.
    - `chevron-up`, `pointer`, and `refresh` move into the one part that
      draws each, each as a function. The pointer part,
      `examples/basic/specs/design/library/canvas/pointer.view.tsx:13`, draws
      `pointer`.
      The calls of `folder-branch`, `minus`, and `plus` take the package
      names `branch`, `zoom-out`, and `zoom-in`.
    - The design library then holds no glyph table. While each of the three
      own glyphs has one drawer, the existing
      `@typescript-eslint/no-unused-vars` rule fails when its part stops
      drawing it.
    - The drawn shapes stay the same, because the shared strokes are the
      same.
    - Cost: one export of package source that only the mockups use, and the
      mockup check build and a smoke of the Canvas pages.
- **Left out:** Change nothing, because the eleven parts then keep their own
  markup against the contract's rule, and the glyph copy stays.
- **Wider fix:** C, with E for the glyphs. One implementation of each part
  cannot drift. E removes the glyph copy and the glyph table and keeps each
  part's markup, and the existing unused-code rule then catches an own glyph
  that loses its part. D keeps a table of the glyphs that `CanvasIconName`
  lacks, and those can lose their drawers as `slot` did. D is the form for
  the scaffolds if the user reads the scaffold rule of the design components
  page as a rule for glyphs.
- **Previous examples:** Commits `14c6f9ec4`, `7edabc306`, `9f68de169`, and
  `8eb2b9a0f` of 2026-10-30 and 2026-10-31 moved the shell chrome, the
  controls, the inspector, and the layout and theme to `@mokly/ui`. Each
  replaced the own styles of the matching library components, such as
  `examples/basic/design-library/chrome/catalogue-navigation.css`, with
  imports of the package stylesheets.
- **Related:**
  - `plans/follow-ups/design-canvas-parts-copy-package-parts.md`: the same
    problem, from the live presence branch. Its options B, C and D also make
    the design parts render the `@mokly/ui` parts, and they change the same
    four statements. Answer the two items together, and let the branch of
    the answer close both.
  - `plans/follow-ups/canvas-glyphs-lack-shape-test.md`: the same glyph copy. Under E, the mockups draw the package strokes, so the claim of that item that most mockups draw their own copy no longer holds, and its table test covers the mockups too. Neither answer depends on the other.
  - [scroll-thumb-theme-role.md](scroll-thumb-theme-role.md): the mockups' panel body thumb, which that item's role also serves.
  - [mockups-inspect-split-own-markup.md](mockups-inspect-split-own-markup.md):
    the same class of problem for Inspect's split, which `@mokly/ui/layers-tree`
    provides as `InspectSplit`. An answer here sets the answer there.
  - [ui-design-package-import.md](ui-design-package-import.md): C adds
    repository-path imports of `@mokly/ui`, a view and a sheet for each
    part. The answer there decides the form of those imports.
  - [hidden-labels-copy-clipping-rule.md](hidden-labels-copy-clipping-rule.md):
    the mockup copy of the clipping rule at
    `examples/basic/design-library/canvas/canvas-frame.css:94` exists because
    the canvas frame part keeps its own markup. C removes that copy.
  - [the item `nested-highlight-tags-overlap.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/nested-highlight-tags-overlap.md):
    C makes the mockups' selection part render `CanvasSelection`. Milestone
    19 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-19-the-layers-tree) built Cal's answer C of 2026-12-04 to
    that item on 2026-12-09 and deleted the item. Under that answer, the name
    tag and the size tag keep the places where `CanvasSelection` draws them,
    so C here moves no tag.
  - [example-readme-passes-300-lines.md](example-readme-passes-300-lines.md):
    its options move the lines `examples/basic/README.md:189-197` that this
    item corrects.
- **Recommendation:** C, with E for the glyphs. It follows the contract's
  decision, and the shipped components and glyph strokes then serve the
  product and the mockups.
- **Action:** ask the user, because C replaces the own markup of eleven
  mockup parts that are on `origin/main`, and the Canvas artboards and the
  design tests address that markup by its own classes. A replacement of
  functionality on `origin/main` needs the user's approval.
