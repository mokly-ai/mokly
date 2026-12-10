# Narrow desktop dock links open hidden sheets

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-25, from the branch
  `calummoore/storybook-milestone-1a-canvas-mockups-omnr`, review round 2.
  The finding check of finding 8 found it outside the review scope.
- **Location:**
  - `examples/basic/specs/design/canvas/parts/shell.tsx:159` and `:189-208`
    (`CanvasWork`), where only a mobile render draws a sheet, and
    `:210-222`, the dock. Its Catalogue links to
    `design/canvas/stage/catalogue` at `:213`, and its current tab links to
    the state's `panelSheet` at `:215`.
  - `examples/basic/specs/design/canvas/parts/selection.tsx:161-204`
    (`Pill`), the shared pill of `SelectionPill` and `ElementPill`, which
    links to `panelSheet` too, at lines 173 and 200.
  - `examples/basic/design-canvas-compact.css:7-37`, the compact form below
    900 px.
  - Each `panelSheet:` record under `examples/basic/specs/design/canvas`,
    which the search in the Background lists: the links of the dock's
    current tab and of the pill.
  - The `links` entry of `tests/fixtures/design/expectations.json` with the
    `source` `design/canvas/overview` and the name `Catalogue`, which names
    no viewport.
  - `docs/protocol/mokly-design-links.md:43-50`, the link behaviour, and
    `docs/protocol/mokly-design-links-navigation.md:30` and `:37`, the rows
    of the dock and the selection pill.
  - `docs/protocol/mokly-design-links-navigation.md:98-103` and
    `docs/protocol/mokly-shell-canvas-inventory.md:189-190`, `:202-205`, and
    `:219-221`, which name the dock destinations of three Inspect states.
- **Reason:** The links lie in the shared Canvas shell and in sixteen states
  outside the Storybook mockups that the branch draws.

- **Source:** Review.
- **Category:** Mockup.
- **Terms:**
  - **Compact form:** the Canvas layout of every mobile render, and of a
    desktop render below the 900 px breakpoint. The floating panels close,
    an open panel is a bottom sheet, and the dock shows while no sheet is
    open.
  - **Dock:** the floating controls of the compact form: Catalogue, the
    right panel's selected tab, Browse, Inspect, or Changes, and Fit. Cal
    chose on 2026-12-03 that the right panel has these three tabs.
  - **Selection pill:** the pill above the dock that names the selection and
    opens the panel sheet. `SelectionPill` names a selected instance, and
    `ElementPill` names a selected element. Both draw the shared `Pill`.
  - **Picture:** a drawn control without an address. A Canvas mockup draws a
    control as a picture when no artboard shows its outcome.
- **Background:**
  - Each Canvas entry renders a desktop document and a mobile document.
    `docs/protocol/mokly-design-links.md:43-50` says that a design link opens
    a design entry in the same viewport. A depicted control without a
    destination adds no misleading keyboard stop.
  - A Canvas control opens the artboard that shows its outcome, and a
    control without one is a picture, as
    `docs/protocol/mokly-design-links-navigation.md:11-12` says.
  - The navigation table there sends the dock's Catalogue to
    `design/canvas/stage/catalogue`. It sends the dock's current tab and the
    selection pill to the artboard with the panel sheet open, such as
    `design/canvas/inspect/sections` from `design/canvas/inspect/selection`.
  - `CanvasShell` draws a sheet only in a mobile render, as `shell.tsx:159`
    and `:189-208` (`CanvasWork`) show. A desktop render draws both panels
    as floating panels.
  - The Canvas inventory says that a desktop render turns compact below the
    breakpoint, at `docs/protocol/mokly-shell-canvas-inventory.md:152-153`.
    There, `design-canvas-compact.css:7-10` hides each floating panel that is
    not a sheet, and `:26-37` shows the dock while no sheet is open.
  - So a desktop document never shows a sheet. In its compact form it shows
    the stage and the dock alone.
  - The dock's Catalogue links to `design/canvas/stage/catalogue` in every
    Canvas document. The dock's current tab links to the `panelSheet`
    destination of the state. The selection pill links to the same
    destination where the state draws a pill.
  - The search `grep -rn 'panelSheet:' examples/basic/specs/design/canvas`
    found 13 records at commit `e5bcec1f5`. It finds 14 since the merge of
    Milestone 26 on 2026-12-04, which added the record of
    `design/canvas/layers/default/highlight-nested-closed`. One record, the
    `fitted` helper of
    `examples/basic/specs/design/canvas/evidence/parts/navigation.ts`,
    covers nine states. So 22 states give the dock's current tab a
    destination: sixteen link to their own artboard, and six link to
    another artboard.
  - Sixteen states link the dock's current tab to their own artboard:
    - `design/canvas/inspect/unchanged`
    - `design/canvas/components/affected/direct` and
      `design/canvas/components/removed/consumer-changes`
    - the nine evidence states: `design/canvas/evidence/styles` with its
      `unresolved`, `unnamed`, and `excluded` variants,
      `design/canvas/evidence/unchanged` with its `action` variant,
      `design/canvas/evidence/page` with its `inspect` variant, and
      `design/canvas/evidence/ignored`
    - `design/canvas/outcomes/moved/inspect`,
      `design/canvas/outcomes/removed/inspect`,
      `design/canvas/outcomes/removed-variant`, and
      `design/canvas/outcomes/removed-variant/inspect`
  - The mobile render of each of these states opens its sheet, so the dock
    hides there, and the link shows only in a narrow desktop document.
  - Six states link the dock's current tab to another artboard:
    - `design/canvas/flows/tour` opens `design/canvas/flows/tour/mobile`.
    - `design/canvas/inspect/selection` opens
      `design/canvas/inspect/sections`. Its `SelectionPill` opens the same
      artboard.
    - `design/canvas/layers/default/closed` opens
      `design/canvas/layers/default`.
    - `design/canvas/layers/element` opens
      `design/canvas/layers/element/hover`. Its `ElementPill` opens the same
      artboard.
    - `design/canvas/outcomes/added/inspect` opens
      `design/canvas/outcomes/added/inspect-sheet`.
    - `design/canvas/layers/default/highlight-nested-closed` opens
      `design/canvas/layers/default/highlight-nested`. Its `SelectionPill`
      opens the same artboard
      (`examples/basic/specs/design/canvas/layers/parts/navigation.ts:57-64`).
      Milestone 26 added this state on 2026-12-04.
  - The dock's current tab is Browse on `design/canvas/flows/tour` and on
    Profile's `design/canvas/inspect/unchanged`. It is Inspect on the other
    five states that link to another artboard.
  - The viewer draws each desktop document in a 1280 × 800 frame. So the
    compact form of a desktop document shows only when a reader opens the
    document in a window narrower than 900 px.
  - On 2026-11-25, a run of the build of 2026-11-24 in an 800 px window
    confirmed it. On the desktop `design/canvas/inspect/unchanged`, both
    panels were hidden, the dock showed, and its Inspect linked to the same
    document with `aria-current="page"`. The desktop
    `design/canvas/inspect/sections`, `design/canvas/stage/catalogue`, and
    `design/canvas/flows/tour/mobile` hid both panels at that width.
- **Problem:** In a desktop document narrower than 900 px, the dock's
  Catalogue, the dock's current tab, and the selection pill open desktop
  documents that hide the sheet that the control promises. A link to the
  shown artboard reopens it with its panel hidden.
- **Screenshot:** In an 800 px window, the desktop
  `design/canvas/inspect/unchanged` shows Profile's frame and the dock, with
  no panel. The dock's current tab, Browse, reopens the same view. No
  picture was saved.
- **Impact if no action:** A reader of a narrow desktop document follows
  Catalogue, Browse, Inspect, or Changes and gets a stage with no catalogue
  and no panel. A link to the shown artboard gives the same stage again. Each
  control is a keyboard stop that promises an outcome that no desktop
  document shows.
- **Root question:** How does a narrow desktop document offer the dock's
  controls and the selection pill only where an artboard shows their
  outcome?
- **Options:** The letters follow the options of the review finding and of
  its finding check on the source branch. For the three story Inspect
  states, the branch applied A on 2026-11-25.
  - **A.** Remove the sixteen links to the shown artboard, as the branch did
    for the three story Inspect states. The dock's tab is then a picture in
    those states. The dock's Catalogue, the six other tab links, and their
    pill links stay wrong. Effort: Small.
  - **B.** Let the shared shell open, in a narrow desktop document, the sheet
    that the state names. Each dock link then opens a desktop artboard that
    shows its sheet at that width.
    [canvas-phone-sheet-explicit.md](canvas-phone-sheet-explicit.md) holds
    this work as its option F. B adds a requirement for what a desktop render
    shows below the breakpoint, so it needs the user's decision. Effort:
    Medium.
  - **C.** Give the compact form a native disclosure that opens the panel in
    the same document. It keeps the closed start and adds a new presentation
    for the dock. It replaces the dock rows of the navigation table, so it
    needs the user's decision. Effort: Medium.
  - **D.** Draw the dock's Catalogue, its current tab, and the selection pill
    as pictures in a desktop render, because no desktop document shows a
    sheet. Effort: Small.
    - In `CanvasWork` of `CanvasShell`, pass the destinations of Catalogue
      and of the tab to the dock only in a mobile render. Give the shared
      `Pill` of `SelectionPill` and `ElementPill` the viewport, and let it
      link only in a mobile render.
    - The mobile renders keep every link. The dock's Fit keeps its link,
      because its own artboard shows the fitted stage.
    - The sixteen links to the shown artboard then have no effect. Remove
      them, as in A.
    - Limit the `links` entry of the Catalogue of `design/canvas/overview` to
      the mobile viewport. Add a desktop entry with the target `null`, so
      that the check stays as strict.
    - Say in the two dock rows of
      `docs/protocol/mokly-design-links-navigation.md` that a desktop render
      draws these controls as pictures. Say it also in the statements that
      name a dock destination:
      `docs/protocol/mokly-design-links-navigation.md:98-103` and
      `docs/protocol/mokly-shell-canvas-inventory.md:189-190`, `:202-205`,
      and `:219-221`. The link rules of `docs/protocol/mokly-design-links.md`
      already require it, so no requirement changes.
  - **E.** Let a desktop document keep the wide layout at every width, so
    that only a mobile render draws the compact form. The panels then cover
    most of a narrow stage. E changes the family rule at
    `docs/protocol/mokly-shell-canvas-inventory.md:152-153`, so it needs the
    user's decision. Effort: Medium.
  - **F.** Add a design catalogue check. In a desktop view, a dock control or
    a selection pill has no address, or it opens an artboard whose desktop
    view shows the sheet. It is a new check, so the user must approve it. It
    fixes nothing alone. Effort: Small.
- **Left out:** A link to the mobile document: it switches the viewport, and
  a design link opens its target in the same viewport.
- **Wider fix:** D, a default of the shared shell that every Canvas artboard
  uses. B also prevents the class, because each link then shows its outcome,
  but it needs the user's decision. F only detects the class.
- **Previous examples:**
  - Commit `6d4f4f6cf`, the Canvas redesign of 2026-11-24, added the dock and
    the sixteen links to the shown artboard.
  - Commit `54e0a948e` linked the dock's Inspect of the three story Inspect
    states to their own artboards. The branch removed those links on
    2026-11-25.
- **Related:**
  - [canvas-phone-sheet-explicit.md](canvas-phone-sheet-explicit.md) holds B
    as its option F, in the same shell code. B and D conflict. D draws the
    dock's links of a desktop render as pictures, and B makes them open
    documents that show the sheet. If B lands first, its branch also closes
    this item. If D lands first, the branch of B restores the desktop links
    that D removes.
  - [design-stop-check-skips-focusable-anchors.md](design-stop-check-skips-focusable-anchors.md):
    the same rule of `docs/protocol/mokly-design-links.md`. That item makes
    the keyboard-stop check find an anchor without `href` that a `tabindex`
    makes focusable. It then checks the pictures that D draws. They do not
    conflict.
  - [removal-branch-action-row-target.md](./removal-branch-action-row-target.md)
    and [canvas-aggregate-row-targets.md](./canvas-aggregate-row-targets.md):
    the same artboards. Each links this item for the dock links of Farewell's
    Changes artboard, `design/canvas/components/removed/consumer-changes`,
    and of the two removed-variant artboards. Those links are among the
    sixteen here. A and D remove them. The two items change the catalogue
    row links of the same branches, not the dock. No item waits for another.
  - [canvas-tab-links-pair-by-hand.md](canvas-tab-links-pair-by-hand.md):
    its options C and D move the dock links of
    `examples/basic/specs/design/canvas/parts/shell.tsx` and of the
    navigation files into one record. D here then becomes a default of that
    record.
  - [the item `phone-selection-under-open-sheet.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/phone-selection-under-open-sheet.md):
    the same links. Milestone 19 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-19-the-layers-tree) built Cal's
    answer C to that item on 2026-12-09 and deleted the item. A design call
    of that item added
    `design/canvas/layers/default/highlight-nested-closed`, whose pill and
    dock open `design/canvas/layers/default/highlight-nested`
    (`examples/basic/specs/design/canvas/layers/parts/navigation.ts:57-64`).
    Under D here, the desktop render of that state draws its pill and its
    dock as pictures. Cal chose option C there on 2026-12-04, and under C
    the closed state stays as the destination of Close panel, so neither
    answer depends on the other.
  - [`design-catalogue-rule-checks.md` at commit `b28ac2068`](https://github.com/mokly-ai/mokly/blob/b28ac206832343ee7653a95305dadc935c80862b/plans/follow-ups/design-catalogue-rule-checks.md),
    deleted on 2026-12-07: the same kind of fix. Its options B to D were
    checks of the rules of the mockups over every artboard, as F here checks
    the dock controls and the selection pill. Cal chose its option B on
    2026-12-06, one check of the Layers mark over every Inspect copy, and his
    approval covers only that check. So F here still waits for the user's approval of
    a new check.
  - `plans/follow-ups/design-catalogue-test-at-line-cap.md`: room in the
    test file of F here. `tests/design_catalogue.test.ts` has 297 lines,
    and the file-length gate fails it above 300, so the test of F needs
    room. Under option D of that item, F adds a row to a table of design
    checks and no line to the test file. Neither answer depends on the
    other.
- **Recommendation:** D. One default of the shell removes every misleading
  dock link, and it changes no requirement. B best serves a reader of a
  narrow desktop document, but it needs the user's decision.
- **Action:** fix after merge, apply D, because the links lie in the shared
  shell and in sixteen states outside the Storybook mockups of the branch.
