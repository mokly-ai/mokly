# Design mockup rules lack whole-catalogue checks

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix in this branch.
- **Added:** 2026-12-04, from the review of pull request #713, branch
  `calummoore/element-inspection-mockups-m26-5o23`: the blocked wider fixes
  of findings 6, 7, and 8 of its second round, which are tests for the
  class.
- **Location:** The direct checks: `tests/helpers/design_layers.ts:83`
  (`selectedLayersRows`), `:180-202` (the `LOADING_COPIES` table), and
  `:212-234` (its loop); `tests/helpers/design_label_places.ts:172` (the
  active highlight) and `:183-184` (no phone sheet in the closed state);
  `tests/browser/design_sheet_pan_cases.ts`, the phone case of the sheet
  pan, with the row of `loading-selected` in
  `tests/browser/design_sheet_pan_states.ts:126-129`; and
  `tests/design_catalogue.test.ts`, which has 296 lines. The inputs of the
  rules, under `examples/basic/specs/design/canvas`:
  `parts/layers.ts:131-132`, where `rowState` marks the selected row;
  `parts/inspect_screen.tsx:197` and `:211`, where one selection feeds the
  tree and the Selection section; `parts/shell.tsx:57-60` and `:171`, the
  `sheet` and `expanded` props of `CanvasShell`; and
  `parts/navigation_states.ts:50-51`, the `close` field of a state's links.
  The sheets: `examples/basic/design-canvas-compact.css:12-20` and `:39-41`.
  The open-sheet tests of the pan: `examples/basic/design-canvas-pan.css:24`
  and `:32`. The scroll rules of the visibility rule below:
  `examples/basic/design-canvas-sections.css:16-18` and
  `examples/basic/design-library/inspector/layers-tree.css:144`.
  The pages that option C asks more than:
  `docs/protocol/mokly-component-inspector-mockups.md`, section "Navigation
  And Metadata", and `docs/protocol/mokly-shell-design-catalogue.md:172-180`.
- **Reason:** Cal chose B on 2026-12-06. Milestone 32 of
  `plans/element-inspection.md` builds it before that plan's branch merges
  into `main`, and deletes this item.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Design catalogue:** the design mockups of the example catalogue under
    `examples/basic/specs/design`. Mokly builds each screen into Canvas
    artboards, one for each saved state, such as
    `design/canvas/layers/default/loading-selected`. Each saved state has
    four documents: desktop and mobile, each light and dark.
  - **Inspect copy:** one drawing of Inspect in a design view, with the
    Layers tree and the Selection section. A screen state can hold more than
    one copy, such as the copy with the selection cleared that a phone shows
    after a frame pick.
  - **Layers mark:** the mark of the selected row in the Layers tree.
  - **Phone sheet:** the bottom sheet that a phone artboard draws over the
    canvas. It opens at its compact height, and its grabber expands it to a
    taller height. Its Close panel control opens the artboard that shows it
    closed. Where no such artboard exists, the control is a picture of
    itself: a control drawn with no link.
  - **Selection marks:** what the canvas draws for a selection: its outline,
    its name tag, its size tag, and the labels of its highlight.
- **Background:**
  - The second round of the review of pull request #713 found three rules
    that a saved state broke, or could break, with no failing check. Commit
    `e82e9a1de` added a direct check for each:
    - The two loading states drew the phone's Inspect sheet expanded, and in
      `loading-selected` it covered the selected View details Action. Both
      now open the sheet at its compact height, and a browser case at
      390 × 844 keeps the name tag, the box, and the size tag of
      `design/canvas/layers/default/loading-selected` above the sheet. Since
      Milestone 30 of `plans/element-inspection.md`, that state is a row of
      the sheet pan case, `tests/browser/design_sheet_pan_cases.ts`, which
      keeps its marks 8px or more above the sheet
      (`tests/browser/design_sheet_pan_states.ts:126-129`).
    - The label checks read only
      `design/canvas/layers/default/highlight-nested`. With the highlight
      turned off in the four documents of `highlight-nested-closed`, every
      check still passed. `tests/helpers/design_label_places.ts` now checks
      both nested states, an active highlight, and no phone sheet in the
      closed state.
    - The loading check compared the kind, the depth, and the name of each
      Layers row, not its mark. With the mark removed from the four
      documents of `loading-selected`, every check still passed. The
      `LOADING_COPIES` table of `tests/helpers/design_layers.ts` now names
      the marked row, which `selectedLayersRows` checks.
  - A direct check covers only the saved states that it names. A test for
    the class is one check over every artboard that enforces one rule. Two
    kinds of rules could get one.
  - The Layers mark rule: in every Inspect copy that draws the Layers tree
    and the Selection section, the tree marks exactly one row when the
    section shows a selected instance or element, and none when it shows the
    hint or a selected frame of a variant set, a component's frame for one
    saved variant. In a build of commit `b54994f2a`, 284 copies draw both.
    Of them, 258 draw Layers rows: 182 show the hint or a selected instance
    or element, and 76 show a selected frame. The other 26 draw no rows.
    Every copy follows the rule.
  - The marks come from one `rowState`, and one selection feeds both the
    tree and the section. Still, a change can drop the mark on one path
    only, such as one status of the tree. A lost mark changes no other
    output, so only a check over every copy sees it.
  - The phone sheet rules: a phone artboard that draws a selection opens its
    sheet at the compact height, unless the subject of the state is the
    sheet itself. Each Close panel link opens a design whose phone documents
    draw no sheet. An open sheet over selection marks needs a Close panel
    link.
  - In a build of commit `b54994f2a` at 390 × 844, 14 phone artboards
    besides `highlight-nested` drew selection marks under an open sheet, 10
    of them with the sheet expanded. At commit `e82e9a1de`, nine still drew
    a selection under an expanded sheet:
    - five whose Close panel is a picture: `design/canvas/layers/components`,
      `design/canvas/elements/path`, `design/canvas/elements/path/actions`,
      `design/canvas/elements/unavailable`, and
      `design/canvas/components/usage`;
    - four with a Close panel link: `design/canvas/inspect/sections`,
      `design/canvas/elements/hover`, `design/canvas/elements/hover/nested`,
      and `design/canvas/layers/element/hover`.
  - At that commit, under a compact sheet, `design/canvas/browse/variant`,
    `design/canvas/stories/failed`, and `design/canvas/stories/failed/inspect`
    covered part of a selected frame's size tag, and their Close panel is a
    picture. So the first or the third phone rule failed on 12 artboards.
  - Milestone 30 of `plans/element-inspection.md` redrew these artboards on
    2026-12-04, under Cal's answer C to
    `plans/follow-ups/phone-selection-under-open-sheet.md`. All nine now draw
    the compact sheet. `design/canvas/inspect/sections` did so last, in fix
    round 1 of the review of pull request #727 on 2026-12-04, and its phone
    details open at the Usage section. Where the sheet would cover the marks
    of a selection that fits, the canvas pans them above it, also on
    `browse/variant`. No phone artboard now draws a selection under the
    expanded sheet, so the first phone sheet rule holds on every artboard.
    In a build after that fix round, at 390 × 844, only two phone artboards
    still break a phone sheet rule, and C must exempt or redraw them:
    - The third rule fails on `design/canvas/stories/failed` and
      `design/canvas/stories/failed/inspect`. They draw the compact sheet
      over 4.4px of the selected frame's size tag, with Close panel as a
      picture. Their marks do not fit above the sheet there. Under Cal's
      answer A of 2026-12-05 to
      `plans/follow-ups/selection-taller-than-sheet-strip.md`, the canvas
      pans them until the frame's label meets the bottom of the entry bar,
      and the lower part of the marks stays under the sheet. From a phone of
      about 390 × 879, their marks fit, and the canvas pans them above the
      sheet.
  - These counts hold at 390 × 844. At 390 × 664,
    `design/canvas/browse/variant` also breaks the third rule. Its marks do
    not fit there, so under answer A the canvas pans them 13.0px, until the
    frame's label meets the bottom of the entry bar, and 53.6px of its marks
    stay under the compact sheet. Its Close panel is a picture, because
    `examples/basic/specs/design/canvas/browse/parts/navigation.ts:36` gives
    its state no `close`.
  - To repeat these counts, run `npm run build`, then the strict build
    `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`.
    Then open the mobile documents of the states at 390 × 844, and compare
    the marks of each selection with the top of the open sheet.
  - The browser case `tests/browser/design_sheet_pan_cases.ts`, with its
    table `tests/browser/design_sheet_pan_states.ts:74-168`, checks the
    marks against the open panel sheet for each phone state that Milestone
    30 of `plans/element-inspection.md` changed. It also checks the rest
    place of `loading-selected`, `components/usage`, `layers/element/hover`,
    and `inspect/sections`, a shorter phone, and the two story states: their
    frame's label at the bottom of the entry bar at 390 × 844, and their
    least pan at 390 × 884. It checks the pan of
    `components/usage` at forced work areas of 612.5px and 612.484375px, the
    kept pan of `layers/default/highlight-nested-closed`, and one closed
    state at its rest place, `inspect/selection/secondary`. It is a direct
    check of named states, not a check over every artboard.
  - The pages describe these artboards as they are. The Phone sheet column
    of `docs/protocol/mokly-shell-canvas-inventory.md` says "Inspect,
    expanded" for no state with a selection, so the first phone rule matches
    every row. A control without an artboard of its outcome is a picture of
    itself (`docs/protocol/mokly-component-inspector-mockups.md`, section
    "Navigation And Metadata", and
    `docs/protocol/mokly-shell-design-catalogue.md:172-180`). So the third
    phone rule asks more than these pages.
  - The review of pull request #727 on 2026-12-04 found two more rules that a
    check over every artboard could hold:
    - The pan rule. On a phone, a selection whose marks fit between the
      bottom of the entry bar and 8px above the compact sheet stands 8px or
      more above that sheet. A selection whose marks do not fit has the top
      of its name tag, or of its frame's label, at the bottom of the entry
      bar. A closed state with no kept pan keeps its frame at the rest
      place. A check of commit `fd7af21a5` removed the condition on the open
      sheet from both selectors of the pan's stylesheet, today at
      `examples/basic/design-canvas-pan.css:24` and `:32`. Nine closed
      states then moved at 390 × 844, and no assertion failed. One of them
      is `design/canvas/inspect/selection/secondary`, whose frame moved from
      y 132 to y 71.85.
    - Since then, the browser case checks that state at its rest place
      (`tests/browser/design_sheet_pan_states.ts:146-149`, asserted at
      `tests/browser/design_sheet_pan_cases.ts:257-263`). With the same
      condition removed, that row now fails. The other eight closed states
      stay unchecked: `elements/outside/invoice`, `elements/selected`,
      `inspect/selection/primary`, `inspect/selection/toolbar`,
      `layers/slot`, and `outcomes/added/primary`, `/secondary`, and
      `/toolbar`, under `design/canvas`.
    - The visibility rule of option D of
      `plans/follow-ups/design-panels-scroll-only-in-chromium.md`. Each
      design document shows its initial section and its selected Layers row
      in view also without the CSS property `scroll-initial-target`, which
      Safari and Firefox ignore. The rule covers desktop documents too, and
      29 light documents break it today, 16 phone and 13 desktop documents.
      That item is a fix after the merge, with option B, under which the
      selected Layers rows keep the limit. So a check of it needs an
      exemption list.
  - `tests/design_catalogue.test.ts` has 296 lines, and the gate caps a
    changed TypeScript file at 300 lines, so a new check goes into a helper
    under `tests/helpers/` or into a new file.
  - On 2026-12-06 Cal chose B, the check of the Layers mark rule. He did not
    take C and D, so no check covers the phone sheet rules over every
    artboard.
- **Problem:** The mockups' rules on Layers marks and phone sheets hold only
  where a direct check names a saved state. A new or changed artboard can
  break them while every check passes, as three saved states did in the
  second review round.
- **Impact if no action:** A later mockup can lose its Layers mark, or hide
  its selection under a phone sheet, and no check fails.
- **Root question:** Which rules of the design mockups get one check over
  every artboard?
- **Options:**
  - **A.** No check for the whole class: each saved state keeps its direct
    checks, as today. It adds no test, and a new artboard can break a rule
    unseen. Effort: Small.
  - **B.** The Layers mark rule: in every Inspect copy that draws the Layers
    tree and the Selection section, the tree marks exactly one row when the
    section shows a selected instance or element, and none when it shows the
    hint or a selected frame of a variant set. Every copy of the build
    follows it today. A lost mark changes no other output, so only such a
    check sees it. Effort: Medium.
  - **C.** The phone sheet rules: a phone artboard that draws a selection
    opens its sheet at the compact height unless the state is about the
    sheet, each Close panel link opens a design whose phone documents draw
    no sheet, and an open sheet over selection marks needs a Close panel
    destination. It needs an exemption list for the older artboards. Its
    rules follow Cal's answer C of 2026-12-04 to
    `plans/follow-ups/phone-selection-under-open-sheet.md`, and his answer A
    of 2026-12-05 to `plans/follow-ups/selection-taller-than-sheet-strip.md`,
    under which the two failed story states keep part of their marks under
    the sheet. It also asks
    more than the design pages, which then change too. Effort: Medium.
  - **D.** B and C. Effort: Large.
- **Left out:** A selection state in the shared row comparison of the Layers
  tree, at `tests/design_catalogue.test.ts:159-169` in the test that starts at
  line 142, because it still needs a row list for each state, and it grows
  `tests/design_catalogue.test.ts` past its 300-line cap.
- **Wider fix:** D, because it checks both kinds of rules over every
  artboard. B can land first. Milestone 30 of `plans/element-inspection.md`
  drew the two failed story states under Cal's answer A to
  `plans/follow-ups/selection-taller-than-sheet-strip.md`, so C waits for no
  redraw, but it must exempt them from the third rule.
- **Previous examples:** The first review round of the same pull request
  weighed two tests for the class too: a served-catalogue check of the label
  rules on every frame that draws labels, and one rule check for every
  design view and each Inspect copy. It took neither, because one shared
  part already draws each of those rules.
  `plans/follow-ups/design-view-headings-untested.md` records another gap in
  the checks of rendered mockups: no design case checks the view headings
  of the Changes mockups.
- **Related:**
  - [design-panels-scroll-only-in-chromium.md](design-panels-scroll-only-in-chromium.md):
    the same kind of fix. Its option D is a check over every design document
    with `scroll-initial-target` turned off. A check of that visibility rule
    here needs an exemption list, because 29 documents break the rule today,
    and the selected Layers rows keep the limit under option B there, which
    is a fix after the merge.
  - [phone-selection-under-open-sheet.md](phone-selection-under-open-sheet.md):
    work that waits for that item. C here checks the phone sheet rules, and
    those rules depend on the answer there. Cal chose option C there on
    2026-12-04: on a phone, a selection in an expanded sheet lowers the sheet
    to its compact height, and the canvas pans the selection above the
    sheet. Milestone 30 of `plans/element-inspection.md` redrew the phone
    artboards under that answer on 2026-12-04, and the two failed story
    states under Cal's answer A of 2026-12-05 to
    `plans/follow-ups/selection-taller-than-sheet-strip.md`.
  - [inspect-first-click-before-map.md](inspect-first-click-before-map.md):
    the same states and checks. It covers the two loading states that the
    `LOADING_COPIES` table checks, and it cites the same row of
    `loading-selected` at `tests/browser/design_sheet_pan_states.ts:126-129`
    and the same parts, `canvas/parts/layers.ts` and
    `canvas/parts/inspect_screen.tsx`. A check over every Inspect copy here
    also covers its pending states. Neither answer depends on the other.
  - [nested-highlight-tags-overlap.md](nested-highlight-tags-overlap.md): the
    same checks. The label check of `tests/helpers/design_label_places.ts`
    checks the two nested states of that item,
    `design/canvas/layers/default/highlight-nested` and its closed state.
    Neither answer depends on the other.
  - [phone-frame-pick-keeps-old-panel.md](phone-frame-pick-keeps-old-panel.md):
    the same Inspect copies. Option B here checks every Inspect copy, which
    includes the cleared copy that a phone shows after a frame pick. Option
    A there rebuilds that copy, which `ScreenInspect` draws at
    `examples/basic/specs/design/canvas/parts/inspect_screen.tsx:124-157`.
    Neither answer depends on the other.
  - [canvas-tab-links-pair-by-hand.md](canvas-tab-links-pair-by-hand.md):
    the same links. It records Close panel links that opened the wrong state
    as defects of its class, and its option A is a test for the class over
    Canvas links. C here checks each Close panel link.
  - [canvas-covered-link-sweep.md](canvas-covered-link-sweep.md): the same
    kind of fix. Its option B sweeps the Browse artboards for page links
    that take their clicks, and it also waits for the user's approval of a
    test for the class.
  - [design-views-draw-unregistered-links.md](design-views-draw-unregistered-links.md):
    the same kind of fix. It asks how the design checks make sure that each
    shared component that a design view draws is a registered use, with one
    check over every design view.
  - [canvas-phone-sheet-explicit.md](canvas-phone-sheet-explicit.md): the
    same props. Both items cite the sheet props of `CanvasShell` in
    `examples/basic/specs/design/canvas/parts/shell.tsx`. Its option E makes
    each artboard state its phone sheet, and C here checks the phone sheet
    rules over every artboard, so C can read that explicit sheet. Neither
    answer depends on the other.
  - [canvas-narrow-desktop-dock-links.md](canvas-narrow-desktop-dock-links.md):
    the same kind of fix. Its option F adds a design catalogue check over
    every desktop view for the dock controls and the selection pill, and it
    also waits for the user's approval of a new check.
  - [ui-state-mockup-coverage.md](ui-state-mockup-coverage.md): the same
    test file. Its option B adds a check over the whole catalogue in
    `tests/design_catalogue.test.ts`, which has 296 lines of its 300-line
    cap, so a new check of either item goes into a helper or a new file.
  - [selection-taller-than-sheet-strip.md](selection-taller-than-sheet-strip.md):
    the same artboards. That item sets which part of a selection taller than
    the strip above the compact sheet the pan shows: Cal chose A there on
    2026-12-05. Milestone 30 of `plans/element-inspection.md` drew
    `design/canvas/stories/failed` under it, and C here checks every phone
    artboard, the redrawn ones among them.
- **Recommendation:** B, because it is cheap, it needs no exemption, since a
  selected frame already marks no row under the rule, and it catches a
  regression that no other output shows. C needs an exemption for the two
  failed story states, which keep part of their marks under the sheet under
  Cal's answer A to `plans/follow-ups/selection-taller-than-sheet-strip.md`.
- **Action:** fix now, apply B.
