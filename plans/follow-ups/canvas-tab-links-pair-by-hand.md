# Canvas links pair their states by hand

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`: the wider fix of
  findings 2 and 3 of its first review. Its second review added the wider
  fixes of findings 11, 13, and 14. On 2026-12-04 the review of pull request
  #727, branch `calummoore/element-inspection-phone-sheet-mockups-ui49`,
  added the wider fix of its finding 1.
- **Location:** `examples/basic/specs/design/canvas/parts/tab_pairs.ts`, the
  pair record; `examples/basic/specs/design/canvas/parts/navigation_states.ts:69-73`,
  `:83-85`, and `:182-200`, the tab targets of Welcome's states, and
  `:116-118` and `:206-235`, those of Details' states;
  `examples/basic/specs/design/canvas/elements/parts/navigation.ts:12-17`;
  `examples/basic/specs/design/canvas/layers/parts/navigation.ts:8`, and
  `:41`, the dock of `design/canvas/layers/default/closed`; the target of the
  selection pill at `examples/basic/specs/design/canvas/parts/selection.tsx:173`
  and of the dock at `examples/basic/specs/design/canvas/parts/shell.tsx:215`,
  which both read the one `panelSheet` field at
  `examples/basic/specs/design/canvas/parts/navigation_states.ts:53-57`;
  `examples/basic/specs/design/canvas/layers/default.tsx:44`, the expanded
  sheet of `design/canvas/layers/default`;
  `examples/basic/specs/design/canvas/browse/parts/navigation.ts:13-17`; the
  other navigation files under
  `examples/basic/specs/design/canvas/{components,evidence,flows,outcomes,props,search,stories}/parts/navigation.ts`;
  the catalogue rows in `examples/basic/specs/design/canvas/parts/nav_rows.ts`,
  in `CanvasCatalogue` of `canvas/parts/catalogue.tsx`, and in `rowTarget` of
  `canvas/parts/row_targets.ts`; the dock in `canvas/parts/shell.tsx`; the
  Selection head chip in `canvas/parts/inspect_selection.tsx`; the
  highlight's label targets in `canvas/parts/frame_labels.tsx`, its regions
  in `canvas/parts/sketches.tsx`, `canvas/parts/set_sketches.tsx`, and
  `canvas/layers/parts/highlight.tsx`, and its drawing in
  `examples/basic/specs/design/components/parts/highlight.tsx`; the state
  record of Details in `canvas/outcomes/added.tsx:29-49`;
  `docs/protocol/mokly-design-links.md:17-26`;
  `docs/protocol/mokly-design-links-navigation.md:31-33`; and the `links`
  row of Zoom in on `design/canvas/inspect/props` in
  `tests/fixtures/design/expectations.json`.
- **Reason:** The fix rewrites the links of every Canvas folder that open
  another state, and it turns each unpaired state into an explicit choice,
  which is more than the review fixes of the branch needed.

- **Source:** Review.
- **Category:** Mockup.
- **Terms:**
  - **Canvas family:** the design artboards under
    `examples/basic/specs/design/canvas`, published as `design/canvas/**`,
    which draw the Mokly viewer.
  - **Browse and Inspect:** the first two tabs of the viewer's right panel:
    Browse shows the entry, and Inspect shows the Layers tree and the
    selection.
  - **Tab link:** a tab of a static artboard's right panel, drawn as a link to
    the artboard that shows the entry on that tab.
  - **Pair:** two artboards that show one state of an entry, one on Browse
    and one on Inspect, whose tab links open each other.
  - **Highlight components:** a switch in Browse that draws a mask over the
    page and a label over each component, and a label opens the artboard
    that selects its component.
- **Background:**
  - The artboards depict an example catalogue. Welcome and Details are
    screens. The Action is a component with the saved variants Default and
    Disabled, and the Toolbar is a component that holds two Actions. The
    overview, `design/canvas/overview`, is Welcome's main artboard on Browse.
    Overlay is a compare mode of the Changes tab.
  - The artboards are static pages, so each tab of the right panel is a link
    to another artboard. Some depict Serve, the local server, where Props
    edits a saved variant. Others depict a static build, where Props reads
    the saved props.
  - The design links contract says that a destination artboard depicts its
    own canonical state, and that the earlier panel tab, query, sheet, zoom,
    and frame state do not carry over. Only the paired states that the
    navigation links page and the comparison links page define keep their
    subject or their compare mode
    (`docs/protocol/mokly-design-links.md:17-26`). The tab row of the
    navigation links page is `docs/protocol/mokly-design-links-navigation.md:31`.
  - `canvas/parts/tab_pairs.ts` holds the one pair record, `TabPair`: a
    Browse destination and an Inspect destination. `HIGHLIGHT_PAIR` pairs
    `design/canvas/browse/highlight` and
    `design/canvas/layers/default/highlight`, Welcome at 100% with Highlight
    components on and nothing selected. `SET_PAIRS` pairs the Action's set
    and the Toolbar's set with nothing selected, and the Toolbar's set with
    each of its two Actions selected. `CHOSEN_PAIRS` pairs the Action's
    Default and Disabled chosen, in Serve and in a static build. The tab
    links and the Variants links of these states read the record.
  - Every other state names its tab targets by hand: 46 lines in 11
    navigation files set a `browseTab` or an `inspectTab` value. For example,
    Welcome's shared `tabs` object (`navigation_states.ts:69-73`) sends the
    Browse tab of a Welcome state to the overview and its Inspect tab to
    `design/canvas/layers/default`. Only `inspect/selection` and
    `inspect/sections` override it, with `design/canvas/browse/selection`,
    which keeps their selection.
  - Other links open another state too. On a phone, the sheet's close and
    the dock open the artboard with the sheet closed or open. The catalogue
    rows, the Selection head chip, the Changes filter, and the dock's
    Catalogue open another entry. A highlight label opens the artboard that
    selects its component.
  - A catalogue row opens the link that its destination's tab strip draws
    for the current tab. Where the strip has no link for that tab, the row
    opens the destination, or on Inspect the strip's Browse link where one
    exists (`rowTarget` in `canvas/parts/row_targets.ts`). A catalogue view
    can still name a row's target by hand. A highlight label takes its
    target from the instance records of the shown entry, matched in the
    frame's view (`FrameLabels` in `canvas/parts/frame_labels.tsx`). Each
    other link gets its target from its own artboard or helper.
  - The design tests check that every link opens an existing design entry
    (`tests/helpers/design_rules.ts:69-74`). They check the exact target of
    each link that `tests/fixtures/design/expectations.json` lists, 79 of
    them on the tab strip. A few browser cases also follow tab links, such as
    the published journey in `tests/browser/component_controls_cases.ts:195-212`.
- **Problem:**
  - A review of 2026-12-03 found two defects of this class. The branch fixed
    both with the pair record in commit `b86d3471e`. From the published
    Default, the Browse tab and then the Inspect tab led into the editable
    Serve examples. Both Toolbar Action selections shared one Browse
    artboard, whose Inspect tab always opened the primary Action.
  - Other states still fall back on a round trip through Browse. Welcome's
    selections of the Toolbar and of its two Actions, the element selections,
    and the Layers selections open the overview from their Browse tab, and
    the overview's Inspect tab opens Layers with nothing selected. The
    Action's Overlay comparison opens `design/canvas/components/usage/browse`
    from its Browse tab, whose Inspect tab opens
    `design/canvas/components/usage` without Overlay. The Inspect tab of
    `design/canvas/inspect/frames`, where Highlight components is on and the
    Frames filter turns Dark off, opens `design/canvas/layers/default`, where
    the highlight is off and every frame shows (`navigation_states.ts:197-200`
    and `:68-72`). Only `design/canvas/browse/highlight` pairs with an
    Inspect state that keeps the highlight.
  - A second review of 2026-12-03 found three more defects of this class. The
    fix round of the branch fixed the states that it named.
    - Close panel on Welcome's `design/canvas/inspect/props` opened the
      overview, and on Details' `design/canvas/props/read-only/no-props` it
      opened `design/canvas/outcomes/added`. Both show Browse, so closing the
      sheet on a phone changed the mode. The fix added Inspect with nothing
      selected and the phone sheet closed, `design/canvas/layers/default/closed`
      for Welcome and `design/canvas/outcomes/added/inspect` for Details, and
      `design/canvas/outcomes/added/inspect-sheet`, Details' Inspect with the
      sheet open. Close panel opens the closed state, and its dock opens the
      sheet again.
    - From every Inspect artboard, the catalogue rows opened Browse artboards.
      From `design/canvas/layers/default`, the Action and Toolbar rows left
      Inspect, although both sets have Inspect artboards. Seven tables of row
      targets, written by hand, kept the tab on Browse and Changes only. The
      fix replaced the tables with `rowTarget`, which reads the tab strips.
    - No Inspect artboard drew Highlight components on, and the labels of
      `design/canvas/stage/zoomed` had no targets. The fix added
      `design/canvas/layers/default/highlight` and
      `design/canvas/layers/default/highlight-nested`, the pair
      `HIGHLIGHT_PAIR`, and `FrameLabels`. Each highlighted state still names
      its regions and its focus by itself, such as `welcomeNestedHighlight`
      in `canvas/layers/parts/highlight.tsx`.
  - On Inspect, the Selection head chip, the Changes filter, and the phone
    dock's Catalogue still open Browse artboards, as the contract allows.
    The chips of the Action and the Toolbar open
    `design/canvas/stage/component-set` and
    `design/canvas/stage/component-set/toolbar`, although both sets have
    Inspect artboards (`canvas/parts/instance_records.ts:57`, `:69`, `:101`,
    and `:113`, and `canvas/parts/instances.ts:137`).
  - Two zoom links leave their state too, as the navigation controls allow
    (`docs/protocol/mokly-design-links-navigation.md:32-33`). Zoom in on
    `design/canvas/inspect/props` opens `design/canvas/stage/zoomed`, which
    shows Welcome on Browse, because the state takes the zoom targets of
    Welcome's overview (`canvas/parts/navigation_states.ts:193-196`).
    `tests/fixtures/design/expectations.json` pins that link. Fit on
    `design/canvas/browse/highlight` opens `design/canvas/overview`, where
    Highlight components is off (`canvas/browse/parts/navigation.ts:13-17`
    and `:32-35`). Line 33 of the navigation controls calls the overview the
    fitted artboard of the same state.
  - On a phone, the panel sheet holds the right panel, and it opens at its
    compact height (`docs/protocol/mokly-shell-device-chrome.md`, section
    "Compact Layout"). The dock at the bottom of the canvas and the
    selection pill above it open that sheet. The review of pull request #727
    on 2026-12-04 found a defect of this class in these links. Its finding 1:
    the pill and the dock of `design/canvas/inspect/selection` opened
    `design/canvas/inspect/sections`, which drew the sheet expanded over the
    selected View details Action (`navigation_states.ts:184`). Fix round 1 of
    that review redrew `inspect/sections` at the compact height, with its
    phone details open at the Usage section.
  - The check of that finding found one more case. The dock of
    `design/canvas/layers/default/closed` opens `design/canvas/layers/default`,
    which draws the panel sheet expanded (`layers/parts/navigation.ts:41` and
    `layers/default.tsx:44`). Nothing is selected there. No record says at
    which height each opener opens a sheet.
  - The contract's canonical-state rule allows these fallbacks. But no record
    says which states are pairs and which fall back, so each new state
    chooses again. A wrong pair passes the tests unless the fixture or a
    browser case checks its link.
- **Impact if no action:** A new Canvas state can link its tabs to a state
  with another subject or another build, as the two defects did. A reader
  then returns to another state than the one that they left.
- **Root question:** How does every Canvas link that opens another state get
  the artboard that shows it, as a stated pair that keeps the state or as a
  stated fallback?
- **Options:**
  - **A.** Keep the targets by hand, and add a test that the tab link of a
    Browse or Inspect artboard opens an artboard whose tab link returns,
    unless a list names the state as a fallback. It finds a wrong pair but
    does not prevent one. A test for the class needs the user's approval.
    Effort: Medium.
  - **B.** One pairing record for every Browse and Inspect pair of the Canvas
    family, keyed by the state that the pair keeps. Each unpaired state gets
    an explicit default destination, which is its destination today, or its
    tab stays a picture where it is one today. The tab links and the Variants
    links of every folder come from the record. B keeps each current
    destination, so it rewrites the navigation files of every folder but
    changes no link. A later change that turns a fallback into a pair adds a
    promise to the navigation links page, so it is a separate choice.
    Effort: Large.
  - **C.** B, and the sheet joins the record: each Canvas state names its
    entry, its tab, its sheet, and the height at which the sheet opens, once.
    The tab strip, the catalogue rows, the sheet's close, the dock, and the
    selection pill look up the state that shows their outcome. The dock and
    the selection pill look up the state with the compact sheet, because a
    sheet opens at its compact height. Where no state draws the compact
    sheet, the record names the current destination as a stated fallback, as
    B does for an unpaired state. Effort: Large.
  - **D.** C for every link that opens another entry or another state: the
    tab strips, the catalogue rows, the Selection head chip, the Changes
    filter, the dock's Catalogue, and the sheet links. Effort: Large.
  - **E.** D, and the record also holds the highlight state. One authored
    state gives each highlighted artboard its regions and its focus, beside
    the label targets that `FrameLabels` already derives from the instance
    records, so that the mask and its links agree. Effort: Large.
- **Left out:**
  - A Browse artboard for every Inspect state and the reverse, because it
    doubles the family, and the contract allows a canonical fallback.
  - Change nothing, because each new state then chooses its targets again,
    which is the cause of the defects above.
  - A sheet that closes in place through a native toggle, because it changes
    the design links contract and replaces the phone's close links, so it
    needs the user, and C closes the sheet through the record.
  - A second Highlight components switch in Inspect, because the switch
    belongs to Browse.
- **Wider fix:** E. When every link and every highlight reads one record,
  each pair and each fallback is a stated choice, and a new state cannot skip
  the choice.
- **Previous examples:** The two defects of the first review, fixed in
  commit `b86d3471e`. The three defects of the second review, fixed in
  commit `d871af327`: Close panel that left Inspect, catalogue rows that left
  Inspect, and highlighted states without an Inspect state or label targets.
  The comparison links keep the chosen compare mode across tabs through
  destinations that are paired by hand: the Default variant's Inspect tab in
  Overlay opens `components/compare/props`, where Overlay stays chosen
  (`docs/protocol/mokly-design-links-comparisons.md:35-37`). For one entry,
  `ADDED_STATES` in `canvas/outcomes/added.tsx:29-49` already names the
  artboard, the tab, and the sheet of each Details state with nothing
  selected, as C does for every state. Finding 1 of the review of pull
  request #727 on 2026-12-04: the pill and the dock of
  `design/canvas/inspect/selection` opened `design/canvas/inspect/sections`
  with its expanded sheet.
- **Related:**
  - [phone-frame-pick-keeps-old-panel.md](phone-frame-pick-keeps-old-panel.md)
    covers phone artboards that are ends of the recorded pairs, such as
    `props/read-only` and `stage/component-set/disabled-inspect`. Once a
    phone pick shows another variant's panel, the tab of that artboard still
    opens the pair of the selected variant. The two fixes must agree on which
    state a tab keeps.
  - [sketch-links-mode-by-hand.md](sketch-links-mode-by-hand.md) shares
    `SCREEN_TARGETS` in `canvas/parts/nav_rows.ts`, which gives the targets
    of the catalogue rows and of the page sketches' links. D can give the
    sketches their targets too.
  - [canvas-aggregate-row-targets.md](canvas-aggregate-row-targets.md): its
    option C shares a parent destination lookup in `CanvasCatalogue` for
    each branch, entry, filter, and tab. `rowTarget` now gives the tab part
    of that lookup, and D here puts every row target in the record. The two
    fixes must agree on where a row's target comes from.
  - [canvas-narrow-desktop-dock-links.md](canvas-narrow-desktop-dock-links.md):
    the dock links of `canvas/parts/shell.tsx` and of the navigation files,
    which C and D here move into the record.
  - [canvas-phone-sheet-explicit.md](canvas-phone-sheet-explicit.md): its
    option E makes each artboard state its phone sheet, as C here does
    through the record. One record can serve both.
  - [removal-branch-action-row-target.md](removal-branch-action-row-target.md):
    the target of the Action row on the removal branch, which D here moves
    into the record.
  - [design-fit-exceptions-lack-expectations.md](design-fit-exceptions-lack-expectations.md):
    the same links. That item adds the missing `links` rows of the Fit
    exceptions, among them the Fit of `design/canvas/browse/highlight`. When
    a fix here changes a Fit target, its row follows the new target.
  - [the item `phone-selection-under-open-sheet.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/phone-selection-under-open-sheet.md):
    the same links. Milestone 19 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-19-the-layers-tree) built its
    answer in the product on 2026-12-09 and deleted the item. The Close panel, pill, and dock links of
    `design/canvas/layers/default/highlight-nested` and of its closed state
    are written by hand at
    `examples/basic/specs/design/canvas/layers/parts/navigation.ts:49-64`,
    and C here moves them into the record. Cal chose option C there on
    2026-12-04, and those links stay, so neither answer depends on the other.
    Finding 1 of the review of pull request #727 came from the redraw under
    that answer: the pill and the dock of `design/canvas/inspect/selection`
    opened `design/canvas/inspect/sections` with its sheet expanded.
  - [the item `inspect-first-click-before-map.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/inspect-first-click-before-map.md):
    the same kind of link. Milestone 19 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-19-the-layers-tree)
    built its answer in the product on 2026-12-09 and deleted the item. The
    mockups' `Action · details` row keeps the loading state
    through a link that the code pairs by hand: `loadingPage` at
    `examples/basic/specs/design/canvas/parts/instance_records.ts:56`, copied
    to `loadingTo` at `examples/basic/specs/design/canvas/parts/layers.ts:45-65`
    and used at lines 174-179. Options D and E here would move that link into
    the record. Neither answer depends on the other.
  - [`design-catalogue-rule-checks.md` at commit `b28ac2068`](https://github.com/mokly-ai/mokly/blob/b28ac206832343ee7653a95305dadc935c80862b/plans/follow-ups/design-catalogue-rule-checks.md),
    deleted on 2026-12-07: the same links. Its option C was a check of each
    Close panel link of the phone sheets over every artboard, and A here is a
    test for the class over the Canvas links. Cal chose its option B on
    2026-12-06, one check of the Layers mark over every Inspect copy, and did
    not take C. So no check covers the phone sheet rules over every artboard,
    such as the rule that each Close panel link opens a design whose phone
    documents draw no sheet. His approval covers only the Layers mark check,
    so A here still waits for the user's approval of a test for the class.
    Neither answer depends on the other.
  - [design-panels-scroll-only-in-chromium.md](design-panels-scroll-only-in-chromium.md):
    the same state and the same source review. The review of pull request
    #727 found that the pill and the dock of `design/canvas/inspect/selection`
    opened the expanded `inspect/sections`, and its fix redrew that state with
    its phone details at Usage. Those details now reach Usage only through
    `scroll-initial-target`, which Safari and Firefox ignore, and that item
    fixes it after the merge with its option B. Neither answer depends on
    the other.
  - [design-catalogue-test-at-line-cap.md](design-catalogue-test-at-line-cap.md):
    room in the test file of A here. `tests/design_catalogue.test.ts` has 297
    lines, and the file-length gate fails it above 300, so the test of A
    needs room. Under option D of that item, a check over the served example
    adds a row to a table of design checks. Neither answer depends on the
    other.
- **Recommendation:** E. It extends the record that fixed the variant sets to
  every link and to the highlight, and it makes each fallback a visible
  choice.
- **Action:** fix after merge, apply E, because it rewrites the links of
  every Canvas folder and turns each unpaired state into an explicit choice.
  E keeps each current destination, so it changes no requirement and removes
  no link.
