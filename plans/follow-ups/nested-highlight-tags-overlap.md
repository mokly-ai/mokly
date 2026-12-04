# Nested highlight tags cover each other

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix in this branch.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`: item 2 of the fix round
  of its second review, which a design call of 2026-12-03 answered with
  option A until the user chooses.
- **Location:** `examples/basic/specs/design/canvas/layers/parts/highlight.tsx:43-83`
  (`welcomeNestedHighlight`) and `:130-158` (`NestedHighlight`);
  `examples/basic/specs/design/components/parts/highlight.tsx:27-34`, the
  mockups' label offset; `packages/viewer/src/shell/workspace_inspection_labels.tsx:77`
  and `packages/viewer/src/viewer/inspection_layer.tsx:236`, the shipped label
  offset; `packages/ui/src/canvas-selection/canvas-selection.css:85-111`, the
  selection's name tag and size tag in the viewer, and
  `examples/basic/design-library/canvas/selection.css:69-95` with
  `examples/basic/specs/design/library/canvas/selection.view.tsx`, the same
  tags in the mockups;
  `docs/protocol/mokly-component-explorer.md:142-162`;
  `docs/protocol/mokly-component-workspace-design.md:36-50`; and
  `docs/protocol/mokly-viewer-selection-presentation.md:19-20` and lines 39-43
  (section "Selected Instance").
- **Reason:** The work waits for Milestones 26, 27, and 19 of
  `plans/element-inspection.md`, which draw, state, and build option C
  before that plan's branch merges into `main`. Milestone 27 stated the rule,
  and it still takes the places of the Milestone 26 mockups into the pages.

- **Source:** Implementation.
- **Category:** Mockup.
- **Terms:**
  - **Highlight components:** a switch in Browse that dims each shown frame
    and outlines and labels the frame's registered components.
  - **Highlight label:** the rounded chip that names a highlighted instance,
    such as `Action · primary`, 22px above the top of the instance's box.
  - **Nested depth:** the highlight after a reader selects a nested
    component in Inspect: the selected component and its siblings keep their
    outlines and labels, and the rest of the page dims.
  - **Name tag and size tag:** the two tags of the canvas selection: the name
    tag above the top-left corner of the selected box names its component,
    and the size tag below its middle gives its size.
- **Background:**
  - The explorer contract gives the nested depth
    (`docs/protocol/mokly-component-explorer.md:167-171`, at commit
    `402ec545e`): a selected nested instance takes the focus, so that a large
    shared container does not hide its nested controls, and the content that
    is not selected dims again. The built viewer never drew this depth. A
    design call of 2026-12-03 says what it draws: the selected nested
    component and its siblings with their labels.
  - The viewer draws each label 22px above the top of its instance's first
    box (`workspace_inspection_labels.tsx:77` and `inspection_layer.tsx:236`
    under `packages/viewer/src`). The mockups copy the offset as
    `LABEL_OFFSET` (`components/parts/highlight.tsx:27-34` under
    `examples/basic/specs/design`). A label is 19px high: 13px of text and
    3px of padding above and below.
  - The selection draws its 20px name tag with its bottom 6px above the
    selected box, and its size tag 8px below the box
    (`packages/ui/src/canvas-selection/canvas-selection.css:85-111`;
    `docs/protocol/mokly-viewer-selection-presentation.md:19-20`). The mockups
    draw the same tags with their own selection part: `.cv-sel-name` and
    `.cv-sel-size` in `examples/basic/design-library/canvas/selection.css:69-95`,
    from `examples/basic/specs/design/library/canvas/selection.view.tsx`.
  - `design/canvas/layers/default/highlight-nested` draws the nested depth:
    Welcome on Inspect at 100%, with the Toolbar's first Action selected from
    its Layers row. `welcomeNestedHighlight` places a phone frame's boxes at
    the instance records, where the Toolbar stacks its two Actions 6px apart,
    and a desktop frame's boxes in one row, 6px apart.
  - The workspace design says that a label is a separate chip with a small
    gap above an intact outline, and that the chip must not overlap the
    outline's corner or obscure the component, at outer and nested regions
    alike (`docs/protocol/mokly-component-workspace-design.md:36-42`). It
    now also states the places of option C: "a label stands 22px above the
    top of its box. A label moves below its box when the box above it would
    hide the label." These rules hold for every label at every depth, and
    the canvas selection gives the place of the selected instance's label to
    the selection's name tag. Cal's decision of 2026-12-04 stands at lines
    44-50.
  - A design call of 2026-12-03 kept today's places at the nested depth:
    each label stands 22px above its box, and the selection's tags draw as
    today. Reason: the highlight keeps today's rules in Inspect, under a
    design call of 2026-12-02, and a placement rule adds canvas behaviour
    that no requirement covers. Cal's answer C of 2026-12-04 replaced that
    call in `plans/element-inspection.md`, design section "Highlight
    components". The explorer contract now says at
    `docs/protocol/mokly-component-explorer.md:157-161`: "Each label stands
    where the label rule puts it, and the selection's tags stand where the
    canvas selection puts them." The label rule is that of the workspace
    design above. A design call of 2026-12-04 of the orchestrator of
    Milestone 27, which the orchestrator of the plan accepted, keeps Cal's
    decision and the 22px place once, in that label rule. Reason: each fact
    lives in one place, and the explorer contract links the label rule.
  - The section "Selected Instance" of
    `docs/protocol/mokly-viewer-selection-presentation.md` adds: "When the
    selected instance has a highlight label, the name tag takes the place of
    that label, so the two never cover each other. The name tag and the size
    tag keep their places, and the label gives way to the name tag." (lines
    39-43). That the two tags keep their places is a design call of
    2026-12-04 of the orchestrator of Milestone 26, which the orchestrator of
    the plan accepted.
- **Problem:** On the phone render of
  `design/canvas/layers/default/highlight-nested`, the name tag covers the
  label `Action · primary`, the label `Action · secondary` covers the lower
  half of the selected first Action, and the size tag covers the second
  Action. The boxes stand 6px apart, closer than a label's height.
- **Screenshot:** The marked picture of Mobile · Light showed all three in
  one box: the name tag `Action` over the label `Action · primary`, the
  label `Action · secondary` over the selected Action's text, and the size
  tag `107 × 26` over the text of the second Action.
- **Impact if no action:** The viewer builds the nested depth with these
  places. A phone reader can then lose the selected instance's label under
  its name tag, and see a neighbour's label over the selected instance.
- **Root question:** Where do the highlight's labels and the selection's tags
  stand at the nested depth, when the highlighted boxes stand closer than a
  label's height?
- **Options:**
  - **A.** Keep today's places, as drawn: each label 22px above its box, and
    the selection's tags as today. It adds no canvas rule, and a tag or a
    label can cover a label or a stacked neighbour. Effort: Small.
  - **B.** The selection's name tag takes the place of the selected
    instance's label, so the two never cover each other. The label of a
    stacked neighbour still covers the selected instance. It adds a rule to
    the highlight and the selection, in the viewer's label code and in the
    mockups' highlight and selection parts. Effort: Small.
  - **C.** B, and a label moves below its box when the box above it would
    hide the label. It adds a placement rule to every label, at every depth.
    Effort: Medium.
- **Left out:**
  - Hiding every label while an instance is selected, because it loses the
    names that the nested depth exists to show.
  - A label inside its box, because the workspace design forbids a chip that
    obscures its component.
- **Wider fix:** C, because it places every stacked label, not only the
  selected instance's.
- **Previous examples:** On `design/canvas/browse/highlight`, the
  `Toolbar · toolbar` label covers half of the page link "Open the details
  screen". A design call of 2026-12-03 lets a label take the clicks over its
  own area, and every other click of Browse reach the page.
- **Related:**
  - [canvas-tab-links-pair-by-hand.md](canvas-tab-links-pair-by-hand.md): a
    weak link through `canvas/layers/parts/highlight.tsx`. Its option E
    moves each highlighted state's regions and focus, such as those of
    `welcomeNestedHighlight`, into one record. The label places stay in the
    drawing part, so the two changes do not meet.
  - [viewer-label-click-shares-boxes.md](viewer-label-click-shares-boxes.md):
    the same label code of `packages/viewer/src/viewer/inspection_layer.tsx`.
    That item copies the boxes that a label click passes, and B or C here
    moves the labels. The two changes touch other lines.
  - [docs-deny-package-canvas-parts.md](docs-deny-package-canvas-parts.md):
    its option C makes the mockups' selection part render the package's
    `CanvasSelection`. B or C here then changes the package part only, so
    apply that item first, or change both parts.
  - [instance-copies-share-one-outline.md](instance-copies-share-one-outline.md):
    the same section "Selected Instance" of
    `docs/protocol/mokly-viewer-selection-presentation.md`. That item sets the
    box, and with it the size tag, of a selected copy. This item sets where
    the name tag and the labels stand. Milestone 27 of
    `plans/element-inspection.md` stated both in that section. Neither answer
    depends on the other.
- **Recommendation:** C, which Cal chose on 2026-12-04, not the recommended
  A. It places every stacked label, not only the selected instance's. The
  first recommendation was A, which kept today's label and tag rules in
  Inspect, as the design calls of 2026-12-02 and 2026-12-03 did.
- **Action:** fix now, apply C, because Cal chose C on 2026-12-04,
  and so approved the placement rule for every label at every depth. In
  `plans/element-inspection.md`, Milestone 26 draws it on the highlight
  artboards. Milestone 27 stated it in the section "Highlight Components" of
  `docs/protocol/mokly-component-explorer.md`, the section "Frames Filter And
  Highlighting" of `docs/protocol/mokly-component-workspace-design.md`, and
  the section "Selected Instance" of
  `docs/protocol/mokly-viewer-selection-presentation.md`, with status lines
  that link Milestone 19. After Milestone 26 merges, Milestone 27 brings these
  pages in line with its mockups. It also gives the design call that the name
  tag and the size tag keep their places a decision line on the page, with
  the reason that the merged call records. Milestone 19 builds it in the
  viewer and deletes this item.
