# Docs say the package lacks the Canvas parts

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`: a problem outside the
  scope that the check of finding 19 of its second review found.
- **Location:** `docs/protocol/mokly-design-component-library-canvas.md:6-8`,
  `docs/protocol/mokly-design-components.md:14-23`,
  `examples/basic/specs/design/library/README.md:11-13`, and
  `examples/basic/README.md:189-194`; the package
  components under `packages/ui/src`; and the library parts under
  `examples/basic/specs/design/library/canvas/`, `panels/`, and `inspector/`.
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
    Milestone 19 of `plans/element-inspection.md` (2026-12-09), the Layers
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
  - Four places say that `@mokly/ui` does not provide the Canvas viewer
    parts, so each part implements its own markup and stylesheet:
    - `docs/protocol/mokly-design-component-library-canvas.md:6-8`, about
      the parts that the table of its section "Components And Saved
      Examples" lists;
    - `docs/protocol/mokly-design-components.md:20-22`, about "the Canvas
      viewer parts";
    - `examples/basic/specs/design/library/README.md:11-13`, about "the
      eleven parts of the Canvas viewer" and the pointer;
    - `examples/basic/README.md:189-194`, about "twelve shared parts", the
      pointer among them.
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
    tree part. Milestone 19 of `plans/element-inspection.md` added
    `LayersTree` of `@mokly/ui/layers-tree` on 2026-12-09. The Layers tree
    part now renders it, and its sheet imports the package stylesheet. The
    canvas page `docs/protocol/mokly-design-component-library-canvas.md:8-10`
    and `examples/basic/specs/design/library/README.md:14-15` say that the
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
  - The package components and the statements both came with the Canvas
    redesign, commit `6d4f4f6cf` of 2026-11-24. No record says why the parts
    keep their own markup.
- **Problem:** The four statements are false for the eleven parts that a
  package component matches, and those parts do not follow the contract's
  rule for a component that the package provides. For the pointer, the
  statements hold. They no longer name the Layers tree.
- **Impact if no action:** Readers believe that the package lacks these
  parts, and the mockup copies can drift from the shipped components.
- **Root question:** How do the Canvas viewer parts of the design library
  relate to the `@mokly/ui` components that already exist?
- **Options:**
  - **A.** Correct the four statements: the package provides these
    components, and the library parts still keep their own markup. It records
    a known exception to the contract's rule. Effort: Small.
  - **B.** Keep the parts, and add a decision to the contract that the Canvas
    viewer parts keep their own markup, with its reason. It changes the
    contract's rule for these parts. Effort: Small.
  - **C.** Make the eleven library parts render the package components, as
    the ten other components do, and correct the four statements. Each
    part's samples and stylesheet change, and the Canvas mockups must keep
    their static props. Effort: Large.
- **Left out:** Change nothing, because the four statements stay false.
- **Wider fix:** C. One implementation of each part cannot drift.
- **Previous examples:** Commits `14c6f9ec4`, `7edabc306`, `9f68de169`, and
  `8eb2b9a0f` of 2026-10-30 and 2026-10-31 moved the shell chrome, the
  controls, the inspector, and the layout and theme to `@mokly/ui`. Each
  replaced the own styles of the matching library components, such as
  `examples/basic/design-library/chrome/catalogue-navigation.css`, with
  imports of the package stylesheets.
- **Related:**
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
    19 of `plans/element-inspection.md` built Cal's answer C of 2026-12-04 to
    that item on 2026-12-09 and deleted the item. Under that answer, the name
    tag and the size tag keep the places where `CanvasSelection` draws them,
    so C here moves no tag.
  - [example-readme-passes-300-lines.md](example-readme-passes-300-lines.md):
    its options move the lines `examples/basic/README.md:189-194` that this
    item corrects.
- **Recommendation:** C. It follows the contract's decision, and the shipped
  components then serve the product and the mockups.
- **Action:** ask the user, because C replaces the own markup of eleven
  mockup parts that are on `origin/main`, and the Canvas artboards and the
  design tests address that markup by its own classes. A replacement of
  functionality on `origin/main` needs the user's approval.
