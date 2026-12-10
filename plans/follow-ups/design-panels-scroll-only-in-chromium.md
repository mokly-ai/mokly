# Design panels scroll to sections only in Chromium

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from the review of pull request #727, branch
  `calummoore/element-inspection-phone-sheet-mockups-ui49`: finding 4 of its
  second round, with the documents outside the scope that the check of that
  finding found.
- **Location:**
  - `examples/basic/design-canvas-sections.css:16-18`, the rule
    `.cv-initial { scroll-initial-target: nearest; }`, which opens a panel or
    Inspect's details at the marked section.
  - `packages/ui/src/layers-tree/layers-tree.css:151-156`, the selected row
    of the Layers tree, with `scroll-initial-target: nearest` at line 153.
    The design part `inspector/layers-tree` renders the package tree, and
    its sheet `examples/basic/design-library/inspector/layers-tree.css`
    imports this package stylesheet. In the product, a script of the package
    tree scrolls the selected row into view, so only a static depiction needs
    the property.
  - The parts that mark a section with `cv-initial`, under
    `examples/basic/specs/design/canvas`: `parts/inspect.tsx:45-46`,
    `parts/inspect_selection.tsx:39`, `parts/changes.tsx:120`, and
    `components/parts/changes.tsx:76`.
  - `examples/basic/specs/design/canvas/inspect/sections.tsx:37`, where the
    phone details of `design/canvas/inspect/sections` open at Usage.
  - `playwright.config.ts:11`, the one Chromium project of the browser specs.
  - `docs/protocol/mokly-design-links.md:55-56`, "Design documents carry no
    consumer scripts", and `tests/helpers/design_rules.ts:133`,
    `scriptViolations`, which checks every served view for a script.
  - `examples/basic/design-library/README.md:56-61`, which records the limit
    since 2026-12-05.
- **Reason:** The work waits until after the merge, because the limit comes
  from rules that predate Milestone 30 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-30-mockups-of-answer-144), and
  under that plan's process of 2026-12-05 a review finding that is not a
  defect of the milestone's own changes goes to an item for after the merge.
  Milestone 30 added one state to the class through the same rule: on a
  phone, `design/canvas/inspect/sections` opens its details at Usage
  (`examples/basic/specs/design/canvas/inspect/sections.tsx:37`).

- **Source:** Review.
- **Category:** Mockup.
- **Terms:**
  - **Design document:** a static page of the design mockups under
    `examples/basic/specs/design`, which the example catalogue publishes
    under `design/`, in a light and a dark render.
  - **Initial section:** the section that a drawn panel opens in view, as
    after a selection. The class `cv-initial` marks it.
  - **`scroll-initial-target`:** a CSS property that scrolls its scroll
    container to the marked element when the page loads.
  - **Compact sheet:** on a phone, the panel sheet at its first height, over
    the lower 64% of the work area.
  - **Layers tree:** the tree at the top of Inspect that lists one frame's
    components and elements. Its selected row marks the selection.
- **Background:**
  - The design mockups draw some panels opened at a section, such as Usage,
    or with the selected row of the Layers tree in view. Only the CSS
    property `scroll-initial-target: nearest` does it: on each initial
    section, at `examples/basic/design-canvas-sections.css:16-18`, and on the
    selected row, at `packages/ui/src/layers-tree/layers-tree.css:154`.
  - MDN browser compatibility data, release 8.1.12, read on 2026-12-04, marks
    the property as experimental. Chrome supports it from version 133, and
    Edge and the other Chromium browsers follow Chrome. Safari, Safari on
    iOS, and Firefox do not support it. They ignore the rule and open each
    such panel at its top.
  - Every browser on iPhone and iPad uses WebKit, the engine of Safari, apart
    from the other engines that Apple allows in the European Union. So almost
    every iPhone reader of a phone document sees each such panel at its top.
  - Design documents carry no consumer scripts
    (`docs/protocol/mokly-design-links.md:55-56`), and `scriptViolations` in
    `tests/helpers/design_rules.ts:133` rejects a script in any served view.
  - The viewer frames each design document with `sandbox="allow-same-origin"`
    and no script permission (`packages/frame/src/adapters/same_origin_mount.ts:259`,
    `packages/viewer/src/shell/stages.tsx:4`, and
    `docs/protocol/mokly-frame-adapter-same-origin.md:64`). So a script in a
    design document would run only on a direct visit, or in a frame that
    allows scripts.
  - The browser specs run in one Chromium project (`playwright.config.ts:11`),
    so no test opens a design document without the property.
  - On 2026-12-04, Milestone 30 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-30-mockups-of-answer-144) redrew the
    phone `design/canvas/inspect/sections` at the compact height, with its
    details open at Usage (`examples/basic/specs/design/canvas/inspect/sections.tsx:37`).
    Before that, its expanded sheet showed Usage and the selected Layers row
    with no scroll.
  - A browser check of commit `fd7af21a5` on 2026-12-04 turned the property
    off. At 390 × 844, the Usage heading of the phone `inspect/sections` then
    stood at y 918.3, below the details region's bottom at y 844. Its selected
    Layers row stood at y 616.6, below the tree region's bottom at y 569.7.
  - A document needs the property when, with the property off, the heading of
    a marked section or the selected Layers row starts below the bottom of its
    scroll region. Under `design/canvas`, 13 light phone documents at
    390 × 844 and 10 light desktop documents at 1440 × 900 need it. The three
    library samples of the Layers tree, `design/library/inspector/layers-tree/deep`,
    `/element`, and `/slot`, also hide their selected row, in both viewports.
    So over every design document, 16 light phone documents and 13 light
    desktop documents need it, 29 in all.
  - Among them are `inspect/sections`, `components/usage`,
    `components/affected/direct`, the three states `evidence/styles`,
    `evidence/styles/unnamed`, and `evidence/styles/unresolved`, and the
    selected rows of `elements/hover`, `elements/path`, and `layers/sheet`,
    under `design/canvas`.
  - To repeat the count, open each light design document in Chromium at its
    viewport's size. Scroll each region that holds a marked section or a
    selected row back to its top, and measure whether the element starts
    below the region's bottom.
  - An end position, a scroll region that opens at its end, would show Usage
    of the phone `inspect/sections`: Usage is 102px high there, in a region
    that scrolls 163px at 390 × 844. It fails for `components/usage`, where
    Usage is 377px high in a region of 362px.
- **Problem:** In Safari, Safari on iOS, and Firefox, each design panel that
  the mockups draw open at a section, or with the selected Layers row in
  view, opens at its top. The reader then sees another part of the panel than
  the state depicts, as on the phone `inspect/sections`, whose Usage heading
  stands at y 918.3, below the region's bottom at y 844.
- **Screenshot:** The finding asked for a picture of the phone
  `design/canvas/inspect/sections` in Safari at 390 × 844, with a mark on the
  visible details where the Usage heading should stand. The review saved no
  picture.
- **Impact if no action:** A reader of the design catalogue in Safari, in
  Firefox, or on an iPhone or iPad sees each such panel at its top and must
  scroll to the section or the row that the state depicts. No browser spec
  catches it, because they run in Chromium only.
- **Root question:** How does each design panel that the mockups draw open at
  a section or a selected row show that state in the browsers of its readers?
- **Options:**
  - **A.** Keep the property and record the limit: in Safari, in Firefox, and
    on iPhone and iPad, these panels open at their top, and the reader scrolls
    once to the drawn section or row. It adds no code. It adds a requirement
    that no protocol page states today, the browsers that design documents
    support. Effort: Small.
  - **B.** A shared end position for a panel that opens at its last section,
    where that section fits its region, such as a reversed column in the
    scroll region, which opens at its end in every browser. The regions are
    the panel's body (`examples/basic/design-library/panels/floating-panel.css:43`)
    and Inspect's details (`examples/basic/design-canvas-sections.css:60`).
    The branch that applies B first measures which of the 29 documents open
    at a last section that fits its region. It shows Usage of
    `inspect/sections` but no selected Layers row, and it fails where the last
    section is taller than its region, as in `components/usage`. Effort:
    Medium.
  - **C.** A Playwright project for WebKit and one for Firefox, beside the
    Chromium project of `playwright.config.ts:11`, with a check that each
    marked section and each selected row stands in its region at load. It
    detects the class in CI at the cost of two more browser runs of the
    suite. It fails today on the 29 documents, so it needs one of the other
    options too. Effort: Large.
  - **D.** A browser check over every design document with the property
    turned off, a test for the class. It fails today on the 29 documents, so
    it needs one of the other options too. Effort: Large.
  - **E.** Redraw each state so that no panel needs an initial scroll, with a
    section order or a sheet height that shows the section or the row at the
    top. It changes the drawing of the 29 light documents that need the
    property, and of their dark renders. Effort: Large.
- **Shared assumptions:**
  - The fix lives in each design document, its stylesheets, or a test, not in
    the viewer that frames the documents. Source: the viewer frames design
    documents as any consumer page, with no script permission. The frame
    runtime under **Left out** drops it.
  - The browser specs stay Chromium-only. Source: `playwright.config.ts:11`.
    C drops it.
- **Left out:**
  - A small load script in the design documents that scrolls each marked
    region where the browser lacks the property. The viewer frames each design
    document with `sandbox="allow-same-origin"` and no script permission, so
    the script would run only on a direct visit or in a frame that allows
    scripts. It also changes the requirement that design documents carry no
    consumer scripts.
  - A frame runtime that scrolls each marked region after load where the
    browser lacks the property, because Mokly would then draw consumer pages
    differently from Safari and Firefox, and a direct visit still opens at the
    top.
  - CSS scroll snapping on the marked section, because mandatory snapping
    pulls the reader back while scrolling, and proximity snapping does not
    move a region at load.
  - An end-aligned scroll region for the phone `inspect/sections` alone, the
    first option of the review, because B covers it in the shared layout.
  - The expanded `inspect/sections` again, with a new compact saved state for
    the same selection. It reverses the redraw that followed the review of
    pull request #727, which found that the pill and the dock of
    `design/canvas/inspect/selection` opened the expanded sheet. The new
    state's selected row also still needs the property.
  - A link fragment to the section, because a direct visit to the document
    still opens the panel at its top.
  - Autofocus on the section, because it moves the starting point of the
    keyboard.
- **Wider fix:** E, because a redraw in which no panel needs an initial scroll
  lets the two `scroll-initial-target` rules go, so no later document can
  depend on the property. C and D are the detection fixes of the same class.
- **Previous examples:** Commit `6d4f4f6cf`, the Canvas redesign of
  2026-11-24, added the rule for the initial section of a panel. Commit
  `ac2f8717c` of 2026-12-03 added the rule for the selected Layers row. Each
  state that opens at a section or a row since then depends on the property.
- **Related:**
  - [scroll-thumb-theme-role.md](./scroll-thumb-theme-role.md): a weak link. It changes the thumbs of the same two mockup scroll rules that option B here changes.
  - [inert-frame-hold-chromium-only.md](./inert-frame-hold-chromium-only.md): the same one-engine browser project, `playwright.config.ts:11`, and the same fix, a second engine. One change can carry both.
  - [right-panel-tabs-share-one-scroller.md](./right-panel-tabs-share-one-scroller.md): the scroll of the shipped right panel, whose tab bodies share one scroller. Neither answer depends on the other.
  - [`design-catalogue-rule-checks.md` at commit `b28ac2068`](https://github.com/mokly-ai/mokly/blob/b28ac206832343ee7653a95305dadc935c80862b/plans/follow-ups/design-catalogue-rule-checks.md),
    deleted on 2026-12-07: the same kind of fix. D here is a check over every
    design document, which fits the whole-catalogue checks that that item
    asked about. Cal chose its option B on 2026-12-06, and
    `layersMarkViolations` in `tests/helpers/design_layers_marks.ts` now
    checks the Layers mark of every Inspect copy. It counts the marked rows,
    and it does not check that the selected row stands in view. Cal approved
    no check of this visibility rule, so D here still needs the user's
    approval. A check of this visibility rule with the property off would
    still fail on the selected Layers rows, which keep the limit under B
    here.
  - [the item `phone-selection-under-open-sheet.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/phone-selection-under-open-sheet.md):
    the same state. Milestone 19 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-19-the-layers-tree) built its
    answer in the product on 2026-12-09 and deleted the item. The redraw
    under Cal's answer C of 2026-12-04 there made
    the phone `design/canvas/inspect/sections` compact, with its details open
    at Usage, so that state now needs the property.
  - [canvas-tab-links-pair-by-hand.md](canvas-tab-links-pair-by-hand.md): the
    same state and the same source review. The review of pull request #727
    found that the pill and the dock of `design/canvas/inspect/selection`
    opened the expanded `inspect/sections`, and its fix redrew that state
    with its details at Usage. Neither answer depends on the other.
  - [unmarked-lists-lose-list-role.md](unmarked-lists-lose-list-role.md): the
    same kind of gap. It is another Safari difference that the Chromium-only
    tests cannot show. Neither answer depends on the other.
  - [inspect-body-owns-selection-section.md](inspect-body-owns-selection-section.md):
    the same details and the same Selection section. Its option D makes
    `InspectBody` draw the Selection section first in Inspect's details,
    `.cv-ins-details`, in every Inspect copy. A reversed column in that
    region under B here shows the first section last. The branch that comes
    second keeps the order that the other one sets. Neither answer depends
    on the other.
  - `plans/follow-ups/stages-comment-says-documents-run-no-scripts.md`: the same sentence. Its fix rewords or removes `stages.tsx:4`, which **Background** here cites. Use the adapter line beside it then. Neither answer depends on the other.
- **Recommendation:** B. `examples/basic/design-library/README.md:56-61`
  already records the limit as a fact of the mockups. No protocol page states
  the browsers that design documents support, and this item adds no such
  requirement. B shows a last section that fits its region in every browser.
  The selected Layers rows keep the limit, because no layout without a script
  opens a short region at a row in its middle. E shows every drawn section
  without a scroll, but no row either.
- **Action:** fix after merge, apply B, because the README records the
  limit since 2026-12-05, and B removes the limit for each last section that fits its
  region.
