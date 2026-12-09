# The first click can come before the map

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix in this branch.
- **Added:** 2026-12-03, from the branch `calummoore/element-inspection-docs-m17-a2js`, pull request #697: the review of Milestone 17 of `plans/element-inspection.md`, which documents Browse, Inspect, and Layers.
- **Location:** `docs/protocol/mokly-viewer-element-selection.md`, section
  "Maps" (lines 164-226), and `docs/protocol/mokly-viewer-layers.md`, section
  "Head" (lines 26-72).
  `docs/protocol/mokly-component-inspector-design.md`, section "Selection",
  gives the loading line at lines 137-149 and the unavailable line at lines
  169-170.
  `docs/protocol/mokly-component-workspace-design.md:127-130` lists the Layers
  head's waiting, empty, loading, and unavailable states.
  `docs/protocol/mokly-shell-canvas-inventory.md` lists the Canvas artboards.
  `docs/protocol/mokly-component-inspector-mockups.md`, section "Artboards",
  has the inspector's artboard table.
  `docs/protocol/mokly-shell-design-inventory.md`, section "Loading State
  Retries", lists states that only a runtime transition reaches.
  `docs/protocol/mokly-design-component-library-canvas.md:32` and lines
  120-124 give the variants and data of `inspector/layers-tree`.
  Lines 123-124 list its states. The rules for links that keep a state are in
  `docs/protocol/mokly-design-links.md:20-25`,
  `docs/protocol/mokly-design-links-navigation.md:88-92`, and
  `docs/protocol/mokly-shell-design-catalogue.md:177-179`.
  In `plans/element-inspection.md`, "Delivery" records Cal's choice of
  2026-12-03 and its load rule. "Browse and Inspect", part "The Layers tree",
  records the mockup calls. The body copies the choice, the rule, and the
  calls that the work needs.
  `docs/protocol/mokly-frame-elements.md:84-88` and line 98 give the event
  rules in "Element Under The Pointer".
  `packages/frame/src/probe/elements.ts:94-101` gives `__eventElement`, and
  `packages/frame/src/probe/runtime.ts:169-170` sends the `click`.
  The mockups are under `examples/basic/specs/design`:
  - `canvas/parts/element_details.tsx:1-26` gives the `loading` and
    `unavailable` states, their lines, and `ElementDetailsNote`.
  - `canvas/parts/inspect.tsx:226-244` puts the note below the Selection head
    and above the hint. `canvas/parts/inspect_selection.tsx:42-69` puts the
    note below a selected instance's head.
  - `canvas/parts/inspect_screen.tsx:159-174` gives the tree's status for each
    state. `canvas/parts/layers.ts:156-157` sets the component-only rows and
    the loading status.
  - `canvas/parts/instances.ts:55-59` and
    `canvas/parts/instance_records.ts:56` give `loadingPage`, the artboard with
    an instance selected while element details load. At
    `canvas/parts/layers.ts:27-32` and lines 45-65, `layerComponent` copies
    `loadingPage` to the row's `loadingTo`. Lines 174-179 use `loadingTo`
    while the tree's status is `loading`.
  - `library/inspector/layers-tree.tsx:138-142` gives the variant
    `design/library/inspector/layers-tree/loading`, "Element details
    loading". `library/inspector/layers-tree.view.tsx:52-56` draws the line
    as a status.
  - `canvas/layers/parts/loading.tsx:13-84` gives `LoadingInspect` at lines
    13-52 and `LoadingSelected` at lines 54-84.
    `canvas/layers/default.tsx:114-131` gives the saved states
    `design/canvas/layers/default/loading` and
    `design/canvas/layers/default/loading-selected`.
- **Reason:** The work waits for Milestone 19 of
  `plans/element-inspection.md`, which completes the rest of option A before
  that plan's branch merges into `main`. On 2026-12-08 Milestone 21 built its
  state in the Layers model, and Milestone 18 built the line below the
  Selection head.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Milestones:** the parts of `plans/element-inspection.md` that this
    item names. Milestone 7 built the element selection in the viewer, and
    Milestone 8 shows it on the canvas and in Inspect. Milestone 17
    documented Browse, Inspect, and Layers. Milestone 18 built Browse and
    Inspect in the shell, with the line below the head of Selection.
    Milestone 19 builds the Layers tree, shows the line in its head, and
    deletes this item. Milestone 20 built the frame's Inspect state.
    Milestone 21 built the Layers model in the viewer. Milestone 26 drew the
    mockups of Cal's answers of 2026-12-04, with the design calls of that
    day, and Milestone 27 stated those answers in the protocol pages.
    Milestone 30 drew the phone artboards of Cal's answer C of 2026-12-04
    to `phone-selection-under-open-sheet.md`.
  - **Element map:** the JSON file `mokly-viewer/elements/{documentKey}.json` of one view, which gives each body element a number and its details.
  - **Runtime check:** the frame's comparison of the map's element count and tag checksum with its own document, before the frame names any element.
  - **Element details:** the tag, `id`, classes, and source of an element, which the viewer reads from the frame's map. Under Cal's answer E of 2026-12-04 to [the item `control-preview-map-has-no-address.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/control-preview-map-has-no-address.md), which Milestone 7 of `plans/element-inspection.md` built, the frame's map is the map of a saved view's document key, or the map at a control preview's path under its render id. The section "Reads" of `docs/protocol/mokly-element-map.md` states that definition.
  - **Layers tree:** the tree at the top of Inspect in the right panel, which lists the component instances, elements, and slots of one frame's page.
  - **Layers head:** the head of the Layers tree. It names the frame, then shows a usage line, such as the count line `12 instances · 5 components`, then a line about element details.
- **Background:**
  - The design gives the viewer's right panel the tabs Browse, Inspect, and
    Changes. In Inspect, the first click on a frame selects the innermost
    component under the pointer. After the frame's runtime check passes, a
    click outside every component selects its element at once. The built
    viewer has the three tabs (`packages/ui/src/panel-tabs/panel-tabs.tsx:17`).
    Milestone 7 built the element selection in the canvas selection, and
    Milestone 8 wired it to the canvas: `canvasClickSelection` in
    `packages/viewer/src/shell/canvas_click_selection.ts` decides what a
    click in Inspect selects.
  - On 2026-12-03 Cal chose that a frame names an element only after a
    runtime check passes. Hover and click carry `element` only while the page
    matches the last passed check. A mount with no passed check reports no
    `element` (`docs/protocol/mokly-frame-elements.md:84-88`).
  - Cal rejected an element number paired with the count and the checksum at
    the event, because each host would then have to compare them
    (`docs/protocol/mokly-frame-elements.md:90-93`).
  - The plan then moved the map read of Inspect. The viewer reads the map and
    runs the check when a frame first shows in Inspect, "so that the first
    click outside every component still selects its element"
    (`plans/element-inspection.md`, design section "Delivery"). Milestone 7
    built this read. It also built the pending state of each frame in the
    viewer, which starts when the frame first shows in Inspect, also while
    its mount loads, and ends when the read and the check settle
    (`packages/viewer/src/shell/frame_element_session.ts`).
  - The read takes time. The viewer sends a GET for the map, checks that it is
    valid, and sends a runtime check to the frame. Before the check passes,
    a click outside every component carries no instance key and no element.
    The frame then sends no event (`docs/protocol/mokly-frame-elements.md:98`,
    `runtime.ts:169-170`, and `__eventElement` at `elements.ts:94-101`). A click
    inside a component carries its instance key, so it selects the component
    without the map.
  - Cal chose option A on 2026-12-04. Component clicks work at once, and
    Inspect shows the pending state in the Layers head and the Selection
    section. The section "Maps" of
    `docs/protocol/mokly-viewer-element-selection.md` states the click result
    at lines 185-188. "Component clicks work at once. A click selects an
    element only after the frame's runtime check passes. Before that, a
    click that would select an element, such as a click outside every
    component, selects nothing, and the selection stays." The orchestrator
    of Milestone 27 made this design call on 2026-12-04. The orchestrator of
    the plan accepted it because the frame names no element before a passed
    check.
  - The section "Head" of `docs/protocol/mokly-viewer-layers.md:48-72` gives
    the pending state. It starts when the frame first shows in Inspect or
    with a later map read, such as a retry after a failed read. It ends when
    the read and any runtime check after it settle, whatever the result.
    When they settle without element details, the line "Element details
    aren’t available for this frame." replaces the loading line. Examples
    include a mount with no element methods, a missing or invalid map, and
    a failed runtime check.
  - On 2026-12-04 the orchestrator of Milestone 26 called for the line to
    show only while the viewer reads the map or runs its checks. The
    orchestrator of the plan accepted this call. Review round 2 of Milestone
    27 stated the end for every outcome, including a failed read with
    status 500. This end replaces "until the check passes" in the original
    option A. While `plans/element-inspection.md` exists, the record of Cal's answer of
    2026-12-04 in its design section "Delivery" still says that the Layers
    head and the Selection section show the line "until the check passes".
    That record is history and stays as it is. The end that the
    pages state, and that the viewer builds, also ends the line at a failed
    read or a failed check. "Maps" links to "Head". The pages state the copy
    `Loading element details…`, and the inspector design's "Selection"
    section shows the same line below its own head in every state of the
    section. Each call below has a decision line on the pages, except the
    link of the row `Action · details`, which
    `docs/protocol/mokly-design-links-navigation.md:88-92` states without
    one.
  - A frame whose usage is pending cannot select a component either. The
    Components section shows "Waiting for the component preview."
    (`WAITING_REASON` in
    `packages/viewer/src/shell/workspace_inspection_runtime.ts:25`). The
    Layers head uses this as its usage line.
  - The orchestrator of Milestone 26 made these design calls on
    2026-12-04. The section "Browse and Inspect", part "The Layers tree",
    records them.
    - The copy reads `Loading element details…`. It follows the product's
      other loading lines, such as `Loading props…`, `Loading usage…`, and
      `Loading preview…`.
    - In the Layers head, it is the second line, below the usage line. It
      takes the place of the unavailable line while usage is ready and the
      element details are pending. It is a polite status, as the waiting
      line is.
    - The Selection section shows the line whenever the Layers head shows
      it. Both lines describe the frame that the tree lists. The note
      stands directly below the head with nothing, an instance, or a frame
      of a variant set selected. With nothing selected, the note stands
      above the hint "Click an element on a frame to inspect it.", which
      stays. It is a plain note, so a screen reader announces the loading
      once. The orchestrator of Milestone 27 asked where to put the line on
      2026-12-04. The options were an instance only, also no selection,
      or both of those and a selected frame. The orchestrator of Milestone
      26 chose the third. One place and one condition serve every state.
      A reader whose click selected nothing sees the reason first in
      Selection. A click outside every component in a selected frame also
      waits for the check.
    - During the wait, the tree lists only component rows below the count
      line. The rows nest as the usage ranges nest. Each row selects its
      component at once. With nothing selected, the rows start closed.
      When the check passes, the element rows join at the default open
      depth and on the selection's path. Rows that the reader opened stay
      open. If the wait ends without element details, the component rows
      stay. Usage records supply those rows. The map supplies the element
      rows, whose numbers can point to the wrong elements until the check
      passes.
    - The default Layers screen has two saved states in both viewports.
      `design/canvas/layers/default/loading` shows Welcome with nothing
      selected just after Inspect opens. Every shown frame loads element
      details, and the Selection line stands directly below its head, above
      the hint. Only a runtime transition reaches this state.
      `design/canvas/layers/default/loading-selected` shows the View details
      Action selected on Mobile · Light during the wait. The Selection
      line stands below the Action's head. Both phone states open the
      Inspect sheet at its compact height. In `loading-selected` at
      390 × 844, the sheet starts at y 335 and the Action with its tags
      ends at y 273. Since Milestone 30 of `plans/element-inspection.md`,
      the sheet pan case of `tests/browser/design_sheet_pan_cases.ts`
      checks that the selection and its tags end 8px or more above the
      sheet. Its table holds `loading-selected` at
      `tests/browser/design_sheet_pan_states.ts:126-129`. The Layers page has
      five screens, the cap of the `mockups` skill: `default`, `element`,
      `slot`, `components`, and `sheet`. The default screen already holds
      the other states of Inspect on Welcome.
    - The row `Action · details` opens `loading-selected` in every pending
      view. This includes the phone's cleared copy of Inspect, which shows
      after the compact frame picker chooses another frame. The instance's
      `loadingPage` names the destination. `layerComponent` copies it to
      `loadingTo`. A row uses that destination while the tree's status is
      `loading`, unless the row is selected or the view gives it its own
      link. This gives the same row the same outcome after a frame pick.
      The link keeps the loading state. The design links permit this only
      for explicitly paired states
      (`docs/protocol/mokly-design-links.md:20-25`). The navigation page
      names the Layers row pair for `design/canvas/layers/default/highlight`
      and the pending pair: "While element details load, as on
      `design/canvas/layers/default/loading`, the Action · details row opens
      `design/canvas/layers/default/loading-selected`, which keeps that
      state." (`docs/protocol/mokly-design-links-navigation.md:88-92`). The
      design catalogue lists "three exceptions", with "the Action · details
      row while element details load"
      (`docs/protocol/mokly-shell-design-catalogue.md:177-179`).
  - The mockups drew the pending state on 2026-12-04, with the library
    variant `design/library/inspector/layers-tree/loading`, "Element details
    loading".
- **Problem:** The frame cannot report a click outside every component while
  the map loads, so a first click there selects nothing. The protocol pages
  state that result and the pending state. The mockups draw the state. The
  Selection section shows the pending state with the note
  `Loading element details…` below its head (the prop `elementDetails` of
  `InspectSelection` in
  `packages/ui/src/inspect-selection/inspect-selection.tsx`, which
  `useElementDetailsLine` of
  `packages/viewer/src/shell/element_details_line.ts` sets from
  `elementDetailsLine` of `packages/viewer/src/shell/frame_element_details.ts`,
  the one rule of the line that the Layers head takes too). The Layers tree,
  whose head shows the same state, does not exist yet.
- **Impact if no action:** A reader clicks a heading on a visible frame, sees nothing happen, and clicks again.
- **Root question:** How does Inspect respond while a frame prepares element selection?
- **Options:**
  - **A.** Component clicks work at once. The Layers head and the Selection section show that element details are loading during the pending state. It needs copy and an artboard. Effort: Medium.
  - **B.** A loading state blocks selection until the check settles. Component selection then waits on each first show, and after each prop edit. Effort: Medium.
  - **C.** The frame keeps an early click and resolves it after the check passes. It needs a queue of clicks in the frame probe, and a late answer can select an element after the reader moved on. Effort: Large.
  - **D.** Drop the promise, and state the result. Until the check passes, a click inside a component selects it, and a click outside every component selects nothing. It needs no new copy, but the reader gets no reason. Effort: Small.
  - **E.** The frame reports a click on an element that it cannot name yet, with a flag. The viewer says why the click selects nothing. It changes the version 6 click event, so it must merge with wire version 6. A later change of the frame messages waits for the next release window (`docs/protocol/mokly-format-versions.md:39-45`). Effort: Medium.
  - **F.** The published page carries the map's count and checksum, so the frame checks itself before its first event. It changes the page format and the probe. Cal did not choose this approach on 2026-12-03. Effort: Large.
- **Shared assumptions:**
  - A frame names an element only after a runtime check passes. Source: Cal's choice of 2026-12-03. It stays.
  - The viewer reads the map and runs the check when a frame first shows in Inspect. Source: the load rule that follows that choice (`plans/element-inspection.md`, design section "Delivery"). It stays, and **Left out** names an earlier read.
- **Left out:**
  - Starting the read earlier, because it only narrows the window.
  - An element number paired with the check values at the event, because it reverses Cal's choice of 2026-12-03.
- **Wider fix:** E. The frame then reports each click that it cannot name, so the viewer can answer every click with a reason. Version 6 is not on `main` yet, so E could still land with it. Cal chose A on 2026-12-04, so the element inspection branch does not build E. That branch, `calummoore/json-data-views-mm0d`, already adds the frame's Inspect state to wire version 6, under Milestone 20 of `plans/element-inspection.md`.
- **Previous examples:** Commit `8e0ca928a` made the frame withhold element numbers until a check passes, and no earlier fix for the lost click exists.
- **Related:**
  - [canvas-tab-links-pair-by-hand.md](./canvas-tab-links-pair-by-hand.md): the same kind of link. The `Action · details` row of the pending state keeps the loading state through a link that the code pairs by hand: `loadingPage` at `examples/basic/specs/design/canvas/parts/instance_records.ts:56`, copied to `loadingTo` at `examples/basic/specs/design/canvas/parts/layers.ts:45-65` and used at lines 174-179. Options D and E of that item would move such links into one record. Neither answer depends on the other.
  - [The item `inspect-protection-during-replacement.md` at commit `5b4b0ed83`](https://github.com/mokly-ai/mokly/blob/5b4b0ed83a84e57bdcaceaec12d5c54e1a8ace89/plans/follow-ups/inspect-protection-during-replacement.md), deleted on 2026-12-08: the same cause. In both items, a frame shows in Inspect before it can select, and each asked what Inspect does meanwhile. Cal chose option B there on 2026-12-04, and the viewer now builds it: in Inspect, a frame's page takes no input until the frame's newest `inspect` call has applied the Inspect state. With option A here, component clicks then start when the Inspect state applies, and element clicks start when the check passes.
  - [frame-tag-checksum-misses-sibling-swaps.md](./frame-tag-checksum-misses-sibling-swaps.md): the same rule. Both items rest on the rule that an event names an element only after a passed check (`__eventElement` at `elements.ts:94-101`). Its option E writes each element's number into the page, so numbers need no check. A first click could then carry its element before the map arrives, and only the element's details would wait. Its other options keep the rule.
  - [`layers-instance-copies-selection.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-instance-copies-selection.md), deleted on 2026-12-08: the same code. That item asked whether a selection in Inspect points at the instance or at one copy, when one instance renders in several places. Cal chose its option D on 2026-12-04, and the canvas selection now keeps the chosen copy of an instance beside its key. A canvas click gives the copy that holds the clicked element, and a row and a click on a frame without element details, and before the runtime check passes, give the first copy. Under options A, D, and E here, a component click before the check passes carries no element, so it selects the first copy, as for a frame without element details. Options C and F here give such a click its element.
  - [`page-change-after-check-stops-element-clicks.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/page-change-after-check-stops-element-clicks.md), deleted on 2026-12-08: the same cause. That item asked what Inspect does after a page script changes a checked page, and its option C was E here. On 2026-12-04 Cal chose A here and B there. Under B, the viewer runs the runtime check again after each `geometry` event of a frame that shows in Inspect, and until a check passes again, the frame is a frame without element details. Neither answer adds the flag of E here.
  - [phone-frame-pick-keeps-old-panel.md](./phone-frame-pick-keeps-old-panel.md): the same code. The pending views of this item include the copy of Inspect with the selection cleared, in `ScreenInspect` at `examples/basic/specs/design/canvas/parts/inspect_screen.tsx:124-157`. That copy keeps the loading status and the `loadingTo` links. Option A of that item rebuilds the copy as one shell mechanism, which must keep both.
  - [`protocol-pages-lag-recorded-calls.md`](https://github.com/mokly-ai/mokly/blob/f44456779a6728269a41c26433df633c8d2a1d86/plans/follow-ups/protocol-pages-lag-recorded-calls.md), which #705 and Firna-AI/skills#117 resolved on 2026-12-04: the same load rule. Its Background applies the load rule of 2026-12-03 to the map of a control render. Cal chose its option B on 2026-12-04: a protocol page states a recorded change of a requirement at once, with a status line that links the milestone that builds it. The pages of this item's pending state follow that rule.
  - [The item `host-hover-names-no-element-outside-inspect.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/host-hover-names-no-element-outside-inspect.md): the same rule. Both items follow from Cal's choice of 2026-12-03 that a frame names an element only after a passed check. This item covers Inspect before the first check, and that item covers a host's hover and click in the other tabs. Cal chose option C there on 2026-12-04: while a host listens to hover or click, the viewer reads the map and runs the check of each frame that shows, in every tab, and not only on an element interaction. Milestone 7 of `plans/element-inspection.md` built C and deleted that item. Neither answer depends on the other.
  - [The item `element-pick-swallows-clicks-after-page-change.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/element-pick-swallows-clicks-after-page-change.md): the same rule. That item asked what a host's element pick does after a page change, when the pick stops a click that names no element. Its option D is E here, a flag for a click that the frame cannot name. On 2026-12-04 Cal chose A here, C there, and B for [`page-change-after-check-stops-element-clicks.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/page-change-after-check-stops-element-clicks.md), so no answer adds the flag. Milestone 7 of `plans/element-inspection.md` built C there and deleted that item.
  - [`text-only-copies-lack-a-target.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/text-only-copies-lack-a-target.md), deleted on 2026-12-08: the same click rule. That item asked how Inspect finds the copy that a click or a hover hits when no numbered element of that copy is under the pointer or inside the copy. The orchestrator of `plans/element-inspection.md` chose its option D on 2026-12-04, and a canvas click now gives the copy that holds the clicked element, else the first copy that lies directly in that element, else the first copy. So a click that carries no element, such as a click before the runtime check passes, gets the first copy (`docs/protocol/mokly-viewer-instance-copies.md`, section "Chosen Copy"). That is the pending component click of A here, so an instance with copies gives that click its first copy. Since a design call of 2026-12-08 in Milestone 8 of `plans/element-inspection.md`, the click rule compares places, and a click that names no copy counts by its key alone, so such a click on another copy of the selected instance keeps the selection, and the section "Chosen Copy" states it. Neither answer depends on the other.
  - [The item `control-preview-map-has-no-address.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/control-preview-map-has-no-address.md): the same loading line. Cal chose E there, with the path of its option A, on 2026-12-04, so each prop edit of a control preview gives a new render with a new map path, and the loading line of A here shows after each edit. Milestone 7 of `plans/element-inspection.md` built E and deleted that item. Neither answer depends on the other.
  - [`second-click-on-instance-text-leaves-it.md` at commit `e5871be8f`](https://github.com/mokly-ai/mokly/blob/e5871be8f82bb978f00fedb31f1a1929975f3a93/plans/follow-ups/second-click-on-instance-text-leaves-it.md), deleted on 2026-12-08: the same rule, the section "Clicks" of `docs/protocol/mokly-viewer-element-selection.md`. A here wrote its bullet on a click outside every component before the runtime check passes. Cal chose A there on 2026-12-04, which changed its first bullet: a click selects the element under the pointer only when the component that decides the click holds that element. Milestone 8 of `plans/element-inspection.md` built A there and deleted that item. Neither answer depends on the other.
  - [phone-selection-under-open-sheet.md](./phone-selection-under-open-sheet.md): the same test. The browser case of `design/canvas/layers/default/loading-selected`, a row of the sheet pan case in `tests/browser/design_sheet_pan_cases.ts` at `tests/browser/design_sheet_pan_states.ts:126-129`, which the Background here cites, keeps that selection and its tags 8px or more above the compact sheet. That row replaced the phone case of `loading-selected` that stood in `tests/browser/design_canvas_cases.ts`. Cal chose C there on 2026-12-04, which requires that for each selection on a phone. Neither answer depends on the other.
  - [`design-catalogue-rule-checks.md` at commit `b28ac2068`](https://github.com/mokly-ai/mokly/blob/b28ac206832343ee7653a95305dadc935c80862b/plans/follow-ups/design-catalogue-rule-checks.md), deleted on 2026-12-07: the same states and checks. The `LOADING_COPIES` table in `tests/helpers/design_layers.ts` checks the marked row of the two loading states of this item. That item cited the table and the same row of `loading-selected` at `tests/browser/design_sheet_pan_states.ts:126-129`. Cal chose its option B on 2026-12-06, and `layersMarkViolations` in `tests/helpers/design_layers_marks.ts` now checks the Layers mark of every Inspect copy that draws the Layers tree and the Selection section: the tree marks exactly one row when Selection shows a selected instance or element, and no row when it shows the hint or a selected frame of a variant set. The check reads the Inspect copies of these pending states too, the cleared copy of `loading-selected` among them. Neither answer depends on the other.
  - [The item `page-change-outside-inspect-skips-check.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/page-change-outside-inspect-skips-check.md): the same section "Maps" and the same loading line. That item asked when the viewer checks a page that changed while no check was due, such as in the Browse tab. It waited for Cal, and Cal chose its option A on 2026-12-05: the viewer also checks a frame when it shows in Inspect again, and before an element pick starts, if a `geometry` event of that frame came after its last check. Milestone 7 of `plans/element-inspection.md` built A and deleted that item. The pending state of A here starts only at the first show in Inspect and at a later read of the map, so such a check shows no loading line.
  - [inspect-body-owns-selection-section.md](./inspect-body-owns-selection-section.md): the same Selection section. Its option D gives the Selection section of every Inspect copy one shared wrapper, which writes the section and its head. The loading note of A here stands directly below that head and above the hint, so the wrapper must keep that order. Neither answer depends on the other.
  - [test-helper-comments-cite-plan-calls.md](./test-helper-comments-cite-plan-calls.md): the same facts. The comments at `tests/helpers/design_layers.ts:134` and `:206` cite the design calls of 2026-12-04 that A here applies, the second one as item 127. That item rewords them as current facts and links the sections "Head", "Frames Without Element Details", and "Open Rows" of `docs/protocol/mokly-viewer-layers.md` and "Selection" of `docs/protocol/mokly-component-inspector-design.md`. Its Background copies what the calls say, so it does not depend on this item. Neither answer depends on the other.
  - [page-changes-escape-element-pick-start.md](./page-changes-escape-element-pick-start.md): the same rule. A frame names an element only after a passed check, there after a page change during the start of a host's element pick.
  - [catalogue-read-waits-for-body-cancel.md](./catalogue-read-waits-for-body-cancel.md): the same pending state, which the section "Head" of `docs/protocol/mokly-viewer-layers.md:55-60` ends when the map read and any check after it settle. In that item a map read that waits for a body cancel keeps `Loading element details…` on screen, the line that A here shows. Neither answer depends on the other.
  - [valid-frame-usage-throws.md](./valid-frame-usage-throws.md): the same code. The element state of a frame session publishes `unavailable` while `validFrameUsage` fails (`packages/viewer/src/shell/frame_element_session.ts:169`), and the Selection line and the Layers head show that state. Since 2026-12-08 the call returns false, not a throw, for malformed usage, and that item makes `frameUsage` give one result shape. Neither answer depends on the other.
  - [workspace-presentation-copies-usage-guard.md](./workspace-presentation-copies-usage-guard.md): the same code. Its option B moves the test at `frame_element_session.ts:169`, which publishes the `unavailable` element state that A here shows, onto the guard of a session's usage, with the same result. Neither answer depends on the other.
  - [link-record-outlives-its-click.md](./link-record-outlives-its-click.md): the same cause. A click outside every component before the runtime check passes sends no event, so its link's navigation can restore an older selection there. Its option C, like E here, changes the version 6 click event. One wire change can serve both. Neither item waits for the other.
  - [element-state-readers-take-checked-map.md](./element-state-readers-take-checked-map.md): the same code and state. Its options B and C return the pending element state for a map of another usage revision, the state whose line this item shows in Selection and the Layers head. Neither item waits for the other.
- **Recommendation:** A, which Cal chose on 2026-12-04. Component clicks need no map and keep working, and the reader sees why an element click waits. D was the fallback that needs no new copy. E best protects the codebase, but it changes the version 6 click event.
- **Action:** fix now, apply A, because Cal chose A on 2026-12-04 and
  approved the pending state with new copy. The orchestrator of Milestone 26
  chose the copy and drew the saved states on 2026-12-04, with the design
  calls of that day. Milestone 27 stated the rules in "Maps" of
  `docs/protocol/mokly-viewer-element-selection.md`, "Head" of
  `docs/protocol/mokly-viewer-layers.md`, and "Selection" of
  `docs/protocol/mokly-component-inspector-design.md`. The status lines of
  those pages link Milestone 19. After the merge of Milestone 26, the last
  content round of Milestone 27 in `plans/element-inspection.md` took the
  mockup copy into those pages on 2026-12-04, and recorded the reason for
  when the line ends in "Head". It listed the saved states in the artboard
  tables. It replaced the rules for the line's start, end, and restart in
  the TODOs of Milestones 18, 19, and 21 with links to "Head". Milestone 18
  built the line in Selection on 2026-12-08. Milestone 21 built the state in the Layers
  model: `layersModel` in `packages/viewer/src/shell/layers_model.ts` gives
  states, not copy. Its `elementDetails` field is `loading` until the map
  read and any check of the frame settle, `unavailable` when the read or the
  check fails or the frame has no element details, and absent when a checked
  map matches the usage. Without that map, the model gives the component rows
  alone.
  Milestone 19 builds the Layers tree, shows the
  line in its head, and deletes this item.
