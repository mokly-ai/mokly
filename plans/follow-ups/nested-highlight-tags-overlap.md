# Nested highlight tags cover each other

- **Severity:** Low. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix in this branch.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`: item 2 of the fix round
  of its second review, which a design call of 2026-12-03 answered with
  option A until the user chooses.
- **Location:** `packages/viewer/src/shell/workspace_inspection_labels.tsx:77`
  and `packages/viewer/src/viewer/inspection_layer.tsx:236` give the shipped
  label offset. `packages/ui/src/canvas-selection/canvas-selection.css:85-111`
  gives the viewer's name tag and size tag.
  `examples/basic/specs/design/components/parts/label_places.ts:129-161`
  gives `placeLabels` in the mockups. Lines 7-24 give the label's offset,
  height, and padding. Lines 32-37 give `labelWidth`. Lines 77-85 give the
  smallest rectangle of an instance's boxes.
  `examples/basic/specs/design/components/parts/highlight.tsx:28-82`
  gives `HighlightLayer`, which skips the selected instance's label at
  line 64. `examples/basic/specs/design/parts/depicted_view.tsx:83-119`
  gives `selected`, `FrameLabelsScope`, and `useFrameLabels`.
  `examples/basic/specs/design/canvas/parts/stage.tsx:124-132` gives the
  `selection` prop of `CanvasStage`.
  `examples/basic/specs/design/canvas/parts/stage_frame.tsx:32-98`
  gives `StageFrame`.
  `examples/basic/specs/design/canvas/parts/frame_labels.tsx:47-78`
  gives `FrameLabels`.
  `examples/basic/specs/design/canvas/layers/parts/highlight.tsx:43-83`
  and lines 130-169 give the nested regions in `welcomeNestedHighlight`
  and `NestedHighlight`. The mockups' selection part gives both tags in
  `examples/basic/specs/design/library/canvas/selection.view.tsx` and
  `examples/basic/design-library/canvas/selection.css:69-95`. The pages are
  `docs/protocol/mokly-component-explorer.md:142-162`,
  `docs/protocol/mokly-component-workspace-design.md:36-50`, and
  `docs/protocol/mokly-viewer-selection-presentation.md:19-20` and lines
  39-43 in "Selected Instance". The last page gives the fixed label size at
  lines 68-73. `docs/protocol/mokly-viewer-selection-canvas.md:171-173`
  gives the copy that a label selects. "Browse and Inspect", part
  "Highlight components", in `plans/element-inspection.md` records the
  Milestone 26 calls.
- **Reason:** Before the merge into `main`, Milestone 27 aligns the pages
  with the Milestone 26 mockups, and Milestone 19 builds option C.

- **Source:** Implementation.
- **Category:** Product bug.
- **Terms:**
  - **Highlight components:** a switch that dims each shown frame and
    outlines and labels the frame's registered components. The shipped
    viewer holds it in Inspect's Frames section
    (`packages/viewer/src/shell/inspect_frames.tsx:90`), and
    `plans/element-inspection.md` moves it to the Browse tab.
  - **Highlight label:** the rounded chip that names a highlighted instance,
    such as `Action · primary`, 22px above the top of the instance's first
    box, or below the instance where a design call of 2026-12-04 moves it.
  - **Nested depth:** the highlight after a reader selects a nested
    component in Inspect: the selected component and its siblings keep their
    outlines and labels, and the rest of the page dims.
  - **Name tag and size tag:** the two tags of the canvas selection: the name
    tag above the top-left corner of the selected box names an instance's
    component, or an element's tag and first class, and the size tag below
    its middle gives its size.
  - **Holding component:** the component instance that holds an element on
    the page. For slot content, it is the component that holds the slot.
- **Background:**
  - The explorer contract gives the nested depth at
    `docs/protocol/mokly-component-explorer.md:142-162`. A selected nested
    instance takes the focus so its controls are visible in a large container.
    A design call of 2026-12-03 shows that instance and its siblings with
    labels. The rest of the page dims again. The viewer still needs this depth.
  - The viewer uses a 22px offset above an instance's first box. The mockups
    use the same `LABEL_OFFSET` at
    `examples/basic/specs/design/components/parts/label_places.ts:7-8`.
    A label is 19px high, with 13px of text and 3px of padding above and
    below. The shipped code clamps each label with `Math.max(0, …)`.
    `workspace_inspection_labels.tsx:77` clamps it to the window's top.
    `inspection_layer.tsx:236` clamps it to the label layer's top.
    Near that edge, a label stands less than 22px above its box. The label
    covers its box when the box's top is less than 19px below the edge.
    The top bar covers that edge in the standalone shell and embedded layout.
    The decision about keeping the clamp is in
    `plans/follow-ups/highlight-label-clamp-has-no-rule.md`.
  - The 20px name tag ends 6px above the selection box, and the size tag starts
    8px below it. See `packages/ui/src/canvas-selection/canvas-selection.css:85-111`
    and `docs/protocol/mokly-viewer-selection-presentation.md:19-20`.
    The mockups draw the same tags with `.cv-sel-name` and `.cv-sel-size`
    in the selection part named in **Location**.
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
  - The orchestrator of Milestone 26 made five design calls on 2026-12-04
    for option C. The plan records them in "Browse and Inspect", part
    "Highlight components".
    - In Inspect, the name tag takes the place of the selected instance's
      label on the selected frame while Highlight components is on. The
      name tag names the component from above the selected box.
      Other frames keep the label because a selection belongs to one
      frame. Browse and Changes have no component selection, so they keep
      the label. The name tag stays above its box at every depth, with or
      without the highlight.
    - An instance with several copies has one label. The Milestone 26 call
      puts it at the first copy. That label gives way when the reader
      selects the copy whose box places it, even when the label moved
      below. When the reader selects another copy, the label stays unless
      the name tag overlaps it. This call answers a question of 2026-12-04.
      The options were to hide the label for any selected copy, use the
      overlap test for every label, or use this refinement. The labeled
      copy shows its name once when selected. An overlap test alone could
      keep a moved label next to the same copy's name tag.
    - A label stands 22px above the top of its instance's first box, at
      that box's left edge. The test uses the label's width and height.
      When that place overlaps a box of another highlighted instance in
      the same frame, the label moves. It stands 3px below the smallest
      rectangle that holds all the boxes of its instance, at that
      rectangle's left edge. This gap keeps the label clear of its
      instance. Only other highlighted boxes in the same frame count.
      The test excludes the dimmed page, frame edges, and selection tags.
      A label that moves stays below even if a box there hides it. Option
      C calls for one move. With boxes both above and below, either place
      can cover a neighbour.
    - The size tag keeps its place below the middle of the selected box
      at every depth, even when it covers a stacked neighbour. Each option
      in this item kept that place.
    - A label gives way to the name tag of any selection that would cover
      it. An element's name tag stands above its top-left corner. The tag
      of a nested component's top element can cover the component's label.
      The label then draws no chip.
      The test checks if the name tag's rectangle overlaps the label's
      rectangle, above its box or moved below it. The holding component's
      name stays in the Selection section's chip. No artboard shows an
      element selected under the highlight, so the mockups omit this case.
      On 2026-12-04 the orchestrator of Milestone 27 asked how to handle
      this overlap. The options were no rule, this rule, or moving the
      label below. The orchestrator recommended this rule because option
      C can handle the same overlap for every kind of selection. Moving
      the label below can cover the size tag of a small box such as an
      Action and cover a stacked neighbour on a phone.
  - The mockups drew these places on 2026-12-04. Static mockups lack a
    label measurement. They estimate its width at 5.5px per character
    plus 14px of padding, up to 230px.
    Each depicted region has one box, so it also gives its enclosing
    rectangle. In `design/canvas/layers/default/highlight-nested`, only
    `Action · secondary` moves, on Mobile · Light and Mobile · Dark. Its
    top moves from y 266.875 to y 317.875 of the page, below the second
    Action. The new Mobile · Light picture shows the name tag `Action`
    alone above the first Action and the label `Action · secondary` below
    the second Action. The size tag `107 × 26` still covers the second
    Action's text. It is 20px high and starts 8px below the selected box,
    2px inside the second Action. The mockups use the same selection part.
  - At 390 × 844 the open Inspect sheet covers the second Action and its
    moved label. Close panel opens the saved state
    `design/canvas/layers/default/highlight-nested-closed`. It shows the
    same selection and moved label with the sheet closed. Its phone pill
    and dock open the sheet again. Its desktop artboard matches the open
    state. All other artboards keep their labels in place.
  - The mockups scale a label with its frame, so their test gives the same
    result at every zoom. The shipped viewer and the protocol keep the label
    at its size while the boxes scale (`workspace_inspection_labels.tsx:58-59`
    and line 77, and `docs/protocol/mokly-viewer-selection-presentation.md:68-73`).
    The 6px between the stacked Actions are 4.3px at 72% zoom. From about
    367% zoom the label fits above its box. A design call of 2026-12-04 in
    "Highlight components" uses the sizes the canvas draws for the test.
    It compares the fixed label size with the boxes at the canvas's zoom
    to prevent the overlap the reader sees.
- **Problem:** The viewer still uses the 22px offset with the top clamp.
  It also draws the selected instance's label where the name tag stands.
  Before the mockups of 2026-12-04, the phone render of
  `design/canvas/layers/default/highlight-nested` showed three overlaps. The
  name tag covered the label `Action · primary`, the label
  `Action · secondary` covered the lower half of the selected first Action,
  and the size tag covered the second Action. The boxes stand 6px apart,
  closer than a label's height.
- **Screenshot:** The marked picture of Mobile · Light before the change
  showed all three in one box: the name tag `Action` over the label
  `Action · primary`, the label `Action · secondary` over the selected
  Action's text, and the size tag `107 × 26` over the text of the second
  Action.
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
    `welcomeNestedHighlight`, into one record. The label places live in the
    drawing part `examples/basic/specs/design/components/parts/label_places.ts`,
    so the two changes do not meet.
  - [viewer-label-click-shares-boxes.md](viewer-label-click-shares-boxes.md):
    the same label code of `packages/viewer/src/viewer/inspection_layer.tsx`.
    That item copies the boxes that a label click passes, and B or C here
    moves the labels. The two changes touch other lines.
  - [docs-deny-package-canvas-parts.md](docs-deny-package-canvas-parts.md):
    its option C makes the mockups' selection part render the package's
    `CanvasSelection`. Under the design calls of 2026-12-04, C here changes
    no selection part, because both tags keep their places, so the two
    changes do not meet.
  - [instance-copies-share-one-outline.md](instance-copies-share-one-outline.md):
    the same section "Selected Instance" of
    `docs/protocol/mokly-viewer-selection-presentation.md`. That item uses
    the boxes of the chosen copy's range for the outline and size tag. This
    item sets the places of the name tag and the labels. Milestone 27
    stated both rules there. The rules work independently and meet when
    the reader selects another copy. Its name tag stands above that copy.
    The label stays at the copy whose box places it, unless the name tag
    covers the label. In the Milestone 26 call, the label is at the first
    copy.
  - [phone-selection-under-open-sheet.md](phone-selection-under-open-sheet.md):
    the same artboard, and the moved label that the sheet hides. On a phone,
    the open Inspect sheet
    covers the label `Action · secondary` below the second Action. That item
    asks whether the canvas pans a selection, with its tags and its labels,
    above the open sheet.
  - [highlight-label-clamp-has-no-rule.md](highlight-label-clamp-has-no-rule.md):
    the same lines. Milestone 19 of `plans/element-inspection.md` rewrites
    `workspace_inspection_labels.tsx:77` and `inspection_layer.tsx:236` for
    option C here. That item decides whether the rewrite keeps the clamp
    that holds a label at the top edge of its label layer.
  - [canvas-covered-link-sweep.md](canvas-covered-link-sweep.md): the same
    label places. Both items rest on the design call of 2026-12-03 that a
    highlight label takes the clicks over its own area. Its option B checks
    each visible page link that no highlight label covers, so the label
    places of option C here decide which links its sweep checks. The covered
    link of **Previous examples** is one such link.
- **Recommendation:** C, which Cal chose on 2026-12-04, not the recommended
  A. It places every stacked label, not only the selected instance's. The
  first recommendation was A, which kept today's label and tag rules in
  Inspect, as the design calls of 2026-12-02 and 2026-12-03 did.
- **Action:** fix now, apply C, because Cal chose C on 2026-12-04 and
  approved the placement rule for every label at every depth. Milestone 26
  drew it on the highlight artboards on 2026-12-04, with the calls of that
  day. Milestone 27 stated it in "Highlight Components" of
  `docs/protocol/mokly-component-explorer.md`, "Frames Filter And
  Highlighting" of `docs/protocol/mokly-component-workspace-design.md`, and
  "Selected Instance" of `docs/protocol/mokly-viewer-selection-presentation.md`.
  The status lines link Milestone 19. The open Milestone 27 task in
  `plans/element-inspection.md` aligns the pages with the mockups. It adds
  a decision line with the recorded reason both selection tags keep their
  places. It states where a label stands and when it gives way for the copy
  whose box places the label. Milestone 19 builds the Layers tree, the
  nested depth, and the placement rules in the viewer. It deletes this item
  when the viewer draws these places.
