# Nested highlight tags cover each other

- **Severity:** Low. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix in this branch.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`: item 2 of the fix round
  of its second review, which a design call of 2026-12-03 answered with
  option A until the user chooses.
- **Location:** `packages/viewer/src/shell/workspace_inspection_labels.tsx:77`
  and `packages/viewer/src/viewer/inspection_layer.tsx:236`, the shipped label
  offset; `packages/ui/src/canvas-selection/canvas-selection.css:85-111`, the
  selection's name tag and size tag in the viewer. The mockups' new places:
  `examples/basic/specs/design/components/parts/label_places.ts:129-161`
  (`placeLabels`), with `:7-24` (the label's offset, height, and padding),
  `:32-37` (`labelWidth`), and `:77-85` (the smallest rectangle of an
  instance's boxes);
  `examples/basic/specs/design/components/parts/highlight.tsx:28-82`
  (`HighlightLayer`, which draws no label for the selected instance at line
  64); `examples/basic/specs/design/parts/depicted_view.tsx:83-119`
  (`selected`, `FrameLabelsScope`, and `useFrameLabels`);
  `examples/basic/specs/design/canvas/parts/stage.tsx:124-132`, the
  `selection` prop of `CanvasStage`;
  `examples/basic/specs/design/canvas/parts/stage_frame.tsx:32-98`
  (`StageFrame`); and
  `examples/basic/specs/design/canvas/parts/frame_labels.tsx:47-78`
  (`FrameLabels`). The nested depth's regions:
  `examples/basic/specs/design/canvas/layers/parts/highlight.tsx:43-83`
  (`welcomeNestedHighlight`) and `:130-169` (`NestedHighlight`). The
  mockups' selection part, which keeps both tags:
  `examples/basic/design-library/canvas/selection.css:69-95` with
  `examples/basic/specs/design/library/canvas/selection.view.tsx`. The pages:
  `docs/protocol/mokly-component-explorer.md:142-161`;
  `docs/protocol/mokly-component-workspace-design.md:35-37`; and
  `docs/protocol/mokly-viewer-selection-canvas.md:147-150` (section "Selected
  Instance").
- **Reason:** The work waits for Milestones 27 and 19 of
  `plans/element-inspection.md`, which state option C in the protocol pages
  and build it in the viewer before that plan's branch merges into `main`.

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
  - The explorer contract gives the nested depth
    (`docs/protocol/mokly-component-explorer.md:142-161`): a selected nested
    instance takes the focus, so that a large shared container does not hide
    its nested controls, and the content that is not selected dims again.
    The built viewer never drew this depth. A
    design call of 2026-12-03 says what it draws: the selected nested
    component and its siblings with their labels.
  - The viewer draws each label 22px above the top of its instance's first
    box (`workspace_inspection_labels.tsx:77` and `inspection_layer.tsx:236`
    under `packages/viewer/src`). The mockups copy the offset as
    `LABEL_OFFSET` (`components/parts/label_places.ts:7-8` under
    `examples/basic/specs/design`). A label is 19px high: 13px of text and
    3px of padding above and below. The shipped code also clamps each label
    with `Math.max(0, …)`: at the window's top in
    `workspace_inspection_labels.tsx:77`, and at the label layer's top in
    `inspection_layer.tsx:236`. Near that edge, a label stands less than 22px
    above its box, and it covers its own box when the box's top lies less
    than 19px below the edge. The top bar covers that edge in the standalone
    shell and in the embedded layout. Whether the viewer keeps this clamp is
    a decision for the user, in
    `plans/follow-ups/highlight-label-clamp-has-no-rule.md`.
  - The selection draws its 20px name tag with its bottom 6px above the
    selected box, and its size tag 8px below the box
    (`packages/ui/src/canvas-selection/canvas-selection.css:85-111`;
    `docs/protocol/mokly-viewer-selection-canvas.md:147-150`). The mockups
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
    alike (`docs/protocol/mokly-component-workspace-design.md:35-37`). It
    says nothing of a chip that covers another chip or another instance.
  - A design call of 2026-12-03 kept today's places at the nested depth:
    each label stands 22px above its box, and the selection's tags draw as
    today. Reason: the highlight keeps today's rules in Inspect, under a
    design call of 2026-12-02, and a placement rule adds canvas behaviour
    that no requirement covers. Cal's answer C of 2026-12-04 replaced that
    call in `plans/element-inspection.md`, design section "Highlight
    components". The explorer contract still states these places at
    `docs/protocol/mokly-component-explorer.md:157-160`: "Each label stands
    22px above its box, and the selection's tags stand where the canvas
    selection puts them, so a tag can cover a label." B and C change that
    sentence too.
  - Five design calls of 2026-12-04 settle the details of option C. The
    orchestrator of Milestone 26, the mockup milestone of
    `plans/element-inspection.md`, made them:
    - The name tag: in Inspect, on the frame that holds the selection, while
      Highlight components is on, the highlight draws no label for the
      selected instance. The name tag stands in the label's place, where the
      canvas selection draws it, and it still names the component. Every
      other frame keeps the label, because a selection belongs to one frame.
      The Browse tab and Changes draw no component selection, so they keep
      the label. The name tag does not move below its box, so the selection
      keeps one place for its tags at every depth, with or without the
      highlight.
    - The copies, which refines the call on the name tag: an instance with
      several copies has one label, at its first copy. That label gives way
      only when the reader selected that copy, above its box or moved below
      it. When the reader selects another copy, the label stays, unless the
      name tag of a selection covers it under the last call below. This call
      answers a question of 2026-12-04 with three options: the label goes
      whenever its instance is selected, the overlap test of the last call
      below decides every label, or this refinement. Reason: the selected
      instance never shows its name twice, also where its label moved below,
      and no other copy loses its name. The overlap test would keep a label
      that moved below beside the name tag of the same selected instance.
    - The move: a label stands 22px above its instance's first box, at that
      box's left edge. It moves when that place, with the label's height and
      width, would overlap a box of another highlighted instance in the same
      frame. The moved label stands 3px below the smallest rectangle that
      holds all the boxes of its instance, at that rectangle's left edge, so
      it never covers its own instance. Only the boxes of the frame's other
      highlighted instances count. The dimmed page, the frame's edges, and
      the selection's tags never move a label. A moved label stays below
      also where a box below would hide it, because option C names one move,
      and with boxes above and below, either place covers a neighbour.
    - The size tag keeps its place below the middle of the selected box at
      every depth, also where it covers a stacked neighbour, because no
      option of this item moved it.
    - The name tag of any selection: a label gives way to the name tag of any
      selection that would cover it. When the reader selects an element, such
      as the top element of a nested component, the element's name tag
      stands above the element's top-left corner. The label of its holding
      component can stand there, and that label then draws no chip. The
      test: the name tag's place, with its height and width, overlaps the
      label at the label's own place, above its box or moved below it. The
      Selection section's chip still names the holding component. No
      artboard shows an element selected under the highlight, so the mockups
      draw nothing for it. The orchestrator of Milestone 27, the
      documentation milestone, asked this question with three options: no
      rule, this rule, and a label that moves below its box. It recommended
      this rule. Reason: it applies option C to the same overlap for an
      element, with one rule for every selection. A label that moves below
      its box would stand on the size tag below a small box, such as an
      Action, and on a stacked neighbour on the phone.
  - The mockups drew these places on 2026-12-04. A static mockup cannot
    measure a label, so it estimates the width at 5.5px for each character
    plus 14px of padding, at most 230px. A depicted region marks its
    instance with one box, so its first box and its rectangle are the same.
    On `design/canvas/layers/default/highlight-nested`, only the label
    `Action · secondary` moves, on the phone frames Mobile · Light and
    Mobile · Dark. Its top moves from y 266.875 to y 317.875 of the page,
    below the second Action. On Mobile · Light, the name tag `Action` stands
    alone above the selected first Action. The size tag `107 × 26` still
    covers the text of the second Action: it is 20px high, and it starts 8px
    below the selected box, 2px inside the second Action. The mockups'
    selection part did not change. A picture of Mobile · Light with these
    places shows the name tag `Action` alone above the selected Action, the
    size tag over the text of the second Action, and the label
    `Action · secondary` below the second Action. On a phone of 390 × 844,
    the open Inspect sheet covers the second Action and its moved label. So
    the saved state `design/canvas/layers/default/highlight-nested-closed`
    draws the same selection with the sheet closed, where the label shows,
    and Close panel of the open sheet opens it. It draws the same view, so
    the label moves on its phone frames too. No label moves on any other
    artboard.
  - The mockups scale a label with its frame, so their test does not change
    with the zoom. The shipped viewer and the protocol keep a label at its
    size at every zoom, while the boxes scale
    (`workspace_inspection_labels.tsx:58-59` and `:77`, and
    `docs/protocol/mokly-viewer-selection-canvas.md:180-185`). So, in the
    product, whether a label's place overlaps another box depends on the
    zoom. The 6px between the stacked Actions are 4.3px at 72%, and from
    about 367% zoom the label fits above. A design call of 2026-12-04 in
    `plans/element-inspection.md`, part "Highlight components", settles the
    units: the test uses the sizes that the canvas draws, the label at its
    own size against the boxes at the canvas's zoom, because the rule exists
    to stop an overlap that the reader sees. So a label can stand above its
    box again at a high zoom.
  - The item stays until Milestone 19 of `plans/element-inspection.md`, which
    builds the Layers tree and the nested depth, builds these places in the
    viewer. Only the viewer's places end the problem, because the mockups
    only draw them.
- **Problem:** The viewer still places every label 22px above its instance's
  first box, and it still draws a label for the selected instance where the
  name tag stands. Before the mockups of 2026-12-04, the phone render of
  `design/canvas/layers/default/highlight-nested` showed what this does: the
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
    `docs/protocol/mokly-viewer-selection-canvas.md`. That item sets the box,
    and with it the outline and the size tag, of a selected copy: the boxes
    of the chosen copy's range. This item sets where the name tag and the
    labels stand. Milestone 27 of `plans/element-inspection.md` states both
    in that section. The two answers meet for a selected copy that is not
    the first. Its name tag stands above that copy, while the instance's
    label stands at the instance's first copy. Under the refinement of
    2026-12-04 of the name-tag call, that label stays, unless the name tag of
    a selection covers it.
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
- **Action:** fix now, apply C, because Cal chose C on 2026-12-04,
  and so approved the placement rule for every label at every depth. In
  `plans/element-inspection.md`, Milestone 26, the mockup milestone, drew it
  on the highlight artboards on 2026-12-04, with the design calls of that
  day. Milestone 27, the documentation milestone, states it in the explorer
  contract, the workspace design, and the canvas selection page. Milestone
  19, which builds the Layers tree, builds it in the viewer and deletes this
  item.
