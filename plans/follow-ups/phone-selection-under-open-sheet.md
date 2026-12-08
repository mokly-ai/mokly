# A phone selection can hide under the sheet

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix in this branch.
- **Added:** 2026-12-04, from the review of pull request #713, branch
  `calummoore/element-inspection-mockups-m26-5o23`: the wider fix D of
  finding 1, with the problem outside the scope that the check of that
  finding found.
- **Location:** `docs/protocol/mokly-shell-device-chrome.md`, the section
  "Compact Layout", which states option C;
  `packages/ui/src/canvas-frame/canvas-frame.css:40-49`, the shipped frame
  label, whose top anchors a selected frame that does not fit, under Cal's
  answer A of 2026-12-05 to `plans/follow-ups/selection-taller-than-sheet-strip.md`;
  `docs/protocol/mokly-viewer-selection-presentation.md:183-194`, its section
  "Compact Layout", which says that the one frame draws the selection as the
  wide layout does; and `docs/protocol/mokly-viewer-layers.md`, section
  "Pointer And Keys", the page scroll to a Layers selection. In the mockups:
  `examples/basic/design-canvas-compact.css:12-20`, the sheet, `:39-41`, the
  expanded sheet, `:68-81`, the entry bar, and `:91-109`, the compact stage,
  which gives `data-cv-pan` no effect; `examples/basic/design-canvas-pan.css`,
  which draws the pan of option C with its fit test, and Cal's answer A to
  `plans/follow-ups/selection-taller-than-sheet-strip.md` for marks that do
  not fit; and, under
  `examples/basic/specs/design/canvas`, `parts/sheet_pan.ts:156-177`
  (`useSheetPan`), which takes the extent of the drawn selection's marks,
  `parts/stage.tsx:253`, where the stage gives that extent to its view, and the
  artboards that drew a selection under the open sheet:
  `layers/parts/highlight.tsx:142-172` (`NestedHighlight`), with its closed
  state at `layers/default.tsx:105-113`, its kept pan at
  `layers/parts/highlight.tsx:167`, and its links at
  `layers/parts/navigation.ts:49-64`; `layers/sheet.tsx:26-43`;
  `browse/variant.tsx:21-39`; `stories/parts/artboard.tsx:20-56`, which draws
  the two failed story states; and the nine states that Milestone 30 redrew
  at the compact height, in `layers/components.tsx`, `elements/path.tsx`,
  `elements/unavailable.tsx`, `components/usage.tsx`, `elements/hover.tsx`,
  `layers/element.tsx`, and `inspect/sections.tsx`, which opens its phone
  details at Usage at line 37. The
  browser case: `tests/browser/design_sheet_pan_cases.ts`, with its table of
  states in `tests/browser/design_sheet_pan_states.ts`. The shipped sheet:
  `packages/ui/src/floating-panel/floating-panel.css:106-133`, with its
  expanded state in `packages/viewer/src/shell/sheets.tsx:41` and `:52`,
  which a selection in an expanded sheet lowers. The other shipped parts
  that Milestones 18 and 19 build on: the entry bar, 52px high, at
  `packages/ui/src/entry-bar/entry-bar.css:18`; the name tag and the size
  tag at `packages/ui/src/canvas-selection/canvas-selection.css:87-116`; and
  the viewer's compact stage in `packages/viewer/src/shell/canvas_stage.tsx`.
  The pages that list the
  phone sheets: `docs/protocol/mokly-shell-canvas-inventory.md:27-31`, its
  Phone sheet column, and the same column of
  `docs/protocol/mokly-component-design-inventory.md`.
- **Reason:** The work waits for Milestones 18 and 19 of
  `plans/element-inspection.md`, which build option C before that plan's
  branch merges into `main`, after Milestone 30 drew it in the mockups.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Compact layout:** the shell's layout below its 900px breakpoint. It
    shows one frame at a time, and the catalogue and the right panel each
    open as a bottom sheet over the canvas. A dock at the bottom of the
    canvas names the selected tab, and a pill above the dock names the
    selection.
  - **Panel sheet and Inspect sheet:** the bottom sheet of the right panel,
    with its tabs Browse, Inspect, and Changes. On Inspect, it is the
    Inspect sheet, which holds the Layers tree at its top and the details of
    the selection below it. It opens at its compact height, and its grabber
    expands it.
  - **Layers tree:** the tree at the top of Inspect that lists one frame's
    component instances, elements, and slots. A press on a row selects its
    component or element.
  - **Selection marks:** what the canvas draws for a selection: its outline,
    its name tag above the top-left corner, its size tag below the middle,
    and the labels of its highlight depth.
  - **Highlight depth:** the components that Highlight components outlines
    and labels. Highlight components is a switch that dims each frame and
    marks its registered components. Its depth is the outermost components,
    or, after a reader selects a nested component, that component and its
    siblings.
- **Background:**
  - In the compact layout, a sheet spans the shell's width and opens at its
    compact height. Its grabber expands it, and a strip of the canvas stays
    visible above the expanded sheet
    (`docs/protocol/mokly-shell-device-chrome.md`, section "Compact Layout").
    Before Cal's answer of 2026-12-04, neither that section nor the section
    "Compact Layout" of `docs/protocol/mokly-viewer-selection-presentation.md`
    moved the canvas for a selection under a sheet.
  - A press on a Layers row selects on the tree's frame. The frame becomes
    the active frame, its page scrolls to the selection, and the details
    show it (`docs/protocol/mokly-viewer-layers.md`, section "Pointer And
    Keys"). The built viewer has no Layers tree yet, and Milestone 19 of
    `plans/element-inspection.md` builds it. The built viewer already
    scrolls a frame's page to an instance that the reader selects in
    Inspect's instance list
    (`reveal` at `packages/viewer/src/shell/workspace_selection_view.tsx:144-153`,
    and the `select` callback of `useWorkspaceSelection` at `:202-210`).
  - On a phone, every frame is active, so a swipe over the shown frame
    scrolls its page. One finger pans the canvas only around the frames
    (`docs/protocol/mokly-shell-device-chrome.md`, section "Compact Layout",
    and `docs/protocol/mokly-shell-canvas-stage.md:126-135`).
  - The mockups draw the sheet over the lower 64% of the work area, and an
    expanded sheet over the lower 88%
    (`examples/basic/design-canvas-compact.css:12-20` and `:39-41`). The
    work area starts below the top bar, which is 48px high
    (`packages/ui/src/top-bar/top-bar.css:19`). The entry bar, 52px high at
    the top of the work area, names the entry over the canvas
    (`examples/basic/design-canvas-compact.css:68-81`). At 390 × 844, the entry bar ends at y 100, and an expanded
    sheet starts at y 144, so only 44px of canvas show between them. The
    shipped sheet takes the same 64% and 88% of its area
    (`packages/ui/src/floating-panel/floating-panel.css:106-133`). The
    mockups' compact stage centres one frame below the entry bar. It gives
    `.cv-view[data-cv-pan]`, the stage's pan onto a frame, the same rules as
    `.cv-view`, and it resets the margin of that pan, so that pan has no
    effect there (`examples/basic/design-canvas-compact.css:91-109`). The
    pan of option C has its own stylesheet, as the bullets on Milestone 30
    below say.
  - On `design/canvas/layers/default/highlight-nested`, the Toolbar's first
    Action is selected. A build of commit `933c4715e` at 390 × 844 put the
    sheet's top at y 334.6. The second Action, the selected Action's
    neighbour, spanned y 340 to 359, and its label `Action · secondary` y
    360.9 to 374.5, so the sheet covered both and most of the selection's
    size tag. The selected Action and its name tag stood above the sheet.
  - The label `Action · secondary` stands below the second Action under the
    label places of 2026-12-04: a label moves 3px below its instance when
    its place above would overlap a box of another highlighted instance in
    the same frame. The section "Frames Filter And Highlighting" of
    `docs/protocol/mokly-component-workspace-design.md` states the rule.
    Before them, that label stood above the second Action at y 324.2 to
    337.8, and most of it showed above the sheet.
  - These y values are screen pixels of the mockups, where a label scales
    with the frame: at the phone's 72% zoom, a label is 13.6px high. The
    product keeps the labels and the tags at their size at every zoom
    (`docs/protocol/mokly-viewer-selection-presentation.md:154-156`).
  - A design call of 2026-12-04 in `plans/element-inspection.md`, in its
    design section "Browse and Inspect", part "Highlight components",
    answers this artboard with a second saved state:
    `design/canvas/layers/default/highlight-nested-closed` draws the same
    selection with the phone's Inspect sheet closed. Close panel of the open
    sheet opens it, and its pill and its dock open the sheet again.
  - A build of commit `b54994f2a` at 390 × 844 showed 14 phone artboards
    besides `highlight-nested` that drew selection marks under an open
    sheet, 10 of them with the sheet expanded:
    - Five older artboards drew a selection under the expanded sheet, with
      Close panel as a picture of itself, a control drawn with no link:
      `design/canvas/layers/components`, `design/canvas/elements/path`, its
      saved state `design/canvas/elements/path/actions`,
      `design/canvas/elements/unavailable`, and
      `design/canvas/components/usage`.
    - Four more drew a selection under the expanded sheet, with a Close
      panel link: `design/canvas/inspect/sections`,
      `design/canvas/elements/hover`, `design/canvas/elements/hover/nested`,
      and `design/canvas/layers/element/hover`. The tenth was
      `loading-selected`, which the next bullet covers.
    - Four drew the sheet at its compact height. In
      `design/canvas/layers/sheet`, the sheet covered the selected second
      Action. In `design/canvas/stories/failed`, its saved state
      `design/canvas/stories/failed/inspect`, and
      `design/canvas/browse/variant`, a frame was selected, and the sheet
      covered part of its size tag.
  - The two loading states, `design/canvas/layers/default/loading` and
    `design/canvas/layers/default/loading-selected`, drew the sheet expanded
    at that commit, and it covered the selection of `loading-selected`. Since
    commit `e82e9a1de`, both open the sheet at its compact height. Its top
    then stands at y 335, and the selected View details Action with its
    tags, from y 198 to 273, stands above it.
  - Milestone 30 of `plans/element-inspection.md` drew option C on
    2026-12-04, in commit `bd1864499`. The shared stage of the mockups,
    `examples/basic/specs/design/canvas/parts/stage.tsx`, takes one drawn
    selection: an instance, an element, or a frame. The hook `useSheetPan` of
    `examples/basic/specs/design/canvas/parts/sheet_pan.ts` gives the extent
    of its marks to the stage's view. `examples/basic/design-canvas-pan.css`
    then moves the selection's frame up the least distance that puts the
    lowest mark 8px above the panel sheet at its compact height. The stage
    pans by default in a mobile render while the panel sheet of the Browse
    tab or Inspect is open, at every phone height. `highlight-nested-closed`
    keeps the pan with the sheet closed. Since fix round 1 of the review of
    pull request #727, on 2026-12-04, the pan has a fit test: it moves the
    frame the least distance while the marks fit between the bottom of the
    entry bar and 8px above the compact sheet. Until 2026-12-05, marks that
    did not fit kept the canvas at rest. Since Cal's answer A of that day to
    `plans/follow-ups/selection-taller-than-sheet-strip.md`, they move until
    the top of the selection's own name tag, or of a selected frame's label,
    meets the bottom of the entry bar.
  - At 390 × 844, twelve states under `design/canvas` pan:
    `layers/default/highlight-nested` and `highlight-nested-closed` by
    48.0px, `layers/sheet` by 60.1px, `browse/variant` by 9.8px,
    `layers/components` and `elements/hover` by 37.1px, `elements/path`,
    `elements/unavailable`, and `elements/hover/nested` by 69.0px,
    `elements/path/actions` by 60.1px, and, since 2026-12-05,
    `stories/failed` and `stories/failed/inspect` by 13.0px.
  - Nine states that drew the expanded sheet now draw the compact sheet:
    `layers/components`, `elements/path`, `elements/path/actions`,
    `elements/unavailable`, `components/usage`, `elements/hover`,
    `elements/hover/nested`, `layers/element/hover`, and `inspect/sections`.
    On a phone, `inspect/sections` opens its details at the Usage section.
    Of them, `components/usage`, `layers/element/hover`, and
    `inspect/sections` need no pan at 390 × 844.
  - In a build of commit `f44456779` at 390 × 844, the selected frame of
    `design/canvas/stories/failed` and `design/canvas/stories/failed/inspect`
    needs 239.0px with its label and its size tag, and the strip between the
    entry bar and the compact sheet holds 234.6px, as
    `plans/follow-ups/selection-taller-than-sheet-strip.md` says. Under Cal's
    answer A of 2026-12-05 to that item, the canvas of both states pans
    13.0px at 390 × 844, until the frame's label meets the bottom of the
    entry bar. Their marks then span y 100.0 to 339.0, and the compact sheet
    covers 4.4px of the size tag. Their marks fit from a phone of about
    390 × 879, and at 390 × 884 the least pan moves them 11.0px. The estimate
    of about 246px in option B below came from a computation, not from a
    build.
  - The pan is the stage's default, so it also pans on a shorter phone. At
    390 × 664, the compact sheet starts at y 269.8, and the strip holds
    169.8px. The states under `design/canvas` then fall into these cases:
    - In 29 states with the compact sheet open, the marks fit, and the
      canvas pans the lowest mark to 8px above the sheet. Among them are
      `components/usage`, `layers/element/hover`,
      `layers/default/loading-selected`, `inspect/sections`, and 14 of the
      `props/*` states.
    - In 7 states with the compact sheet open, the marks already stand 8px
      or more above the sheet, and the canvas stays at rest. Among them are
      `props/editing/unset`, `props/read-only/disabled`, and
      `props/read-only/disabled-browse`, whose marks end at y 246.0.
    - `layers/default/highlight-nested-closed` has no sheet, and it keeps
      the pan of `highlight-nested`.
    - In `browse/variant`, the marks take 223.4px, so they do not fit. Under
      answer A, the canvas pans them 13.0px, until the frame's label meets
      the bottom of the entry bar. The marks span y 100.0 to 323.4, and the
      compact sheet covers 53.6px of them.
    - In `stories/failed` and `stories/failed/inspect`, the marks do not
      fit, the canvas pans them 13.0px in the same way, and the compact
      sheet covers 69.2px of the marks.
  - The browser case `tests/browser/design_sheet_pan_cases.ts`, with its
    table of states in `tests/browser/design_sheet_pan_states.ts`, checks
    the least pan, the rest place, the closed state, a shorter phone, and the
    two story states: their frame's label at the bottom of the entry bar at
    390 × 844, where their marks do not fit, and the least pan at 390 × 884,
    where they fit. It replaced the phone case of
    `loading-selected` that stood in `tests/browser/design_canvas_cases.ts`,
    and `loading-selected` is a row of its table.
  - The orchestrator of Milestone 30 made design calls on 2026-12-04, which
    `plans/element-inspection.md` records in "Phone and compact layout". A
    selection fits when its marks fit between the bottom of the entry bar
    and 8px above the top of the panel sheet at its compact height. For a
    selection that fits, the pan moves the canvas the least distance that
    puts the marks there. When the entry bar covers any of them, the canvas
    moves down until their top meets the bar's bottom. For a selection whose
    marks take more room, Cal chose option A of
    `plans/follow-ups/selection-taller-than-sheet-strip.md` on 2026-12-05.
    A design call of the orchestrator of Milestone 30 of that day sets its
    anchor: the top of the selection's own name tag, or of a selected
    frame's label, meets the bottom of the entry bar. The canvas keeps
    its pan when the sheet expands or closes. A tap on the canvas above the
    open panel sheet does not pan. A closed state that also stands for a tap
    on the canvas, such as `design/canvas/inspect/selection`, keeps the
    stage's rest position. The section "Compact Layout" of
    `docs/protocol/mokly-shell-device-chrome.md` states the product rules
    among these calls.
  - On 2026-12-04 the orchestrator of Milestone 27 of
    `plans/element-inspection.md` made a call, which the plan records in its
    section "Design calls of Milestone 27": the pan of C covers the open
    panel sheet in the Browse tab and in Inspect, not the Inspect sheet only.
    Reason: Cal's answer was relayed as "the open sheet", and C also changes
    `design/canvas/browse/variant` of the Browse tab. The section "Compact
    Layout" of `docs/protocol/mokly-shell-device-chrome.md` states it.
- **Problem:** Before Cal's answer, no rule said what a phone shows when a
  selection lies under the open Inspect sheet, and a phone reader who
  selects from the Layers tree in the open sheet could see nothing of the
  selection on the canvas. The section "Compact Layout" of
  `docs/protocol/mokly-shell-device-chrome.md` now states option C. Since
  Milestone 30, the mockups draw it for each selection whose marks fit.
  Since 2026-12-05 they draw Cal's answer A to
  `plans/follow-ups/selection-taller-than-sheet-strip.md` for a selection
  that does not fit: the two failed story states at 390 × 844, and
  `design/canvas/browse/variant` at 390 × 664. Since 2026-12-08 the shell
  builds the pan and the lowered sheet for a selection that the sheet's own
  controls make: the Variants of the Browse tab and Inspect's instance list.
  It pans also whenever the panel sheet opens over a drawn selection, from
  the pill or the dock (`packages/viewer/src/shell/use_sheet_pan.ts`, with
  the distance of `sheetPanDistance` in
  `packages/viewer/src/shell/canvas_sheet_pan.ts`). The rows of the Layers
  tree do not exist yet.
- **Screenshot:** The marked picture of the phone's
  `design/canvas/layers/default/highlight-nested` showed a box around the
  area below the second Action, which the open sheet covered before
  Milestone 30.
- **Impact if no action:** A phone reader who selects a row can lose part or
  all of the selection marks under the sheet, until the reader closes the
  sheet or pans. The shell then differs from the mockups, which draw the pan.
- **Root question:** What does a phone show when the reader's selection lies
  under the open Inspect sheet?
- **Options:**
  - **A.** Keep today's behaviour. The reader closes the sheet, or pans the
    canvas with one finger around the frame, because a swipe over the frame
    scrolls its page. The mockups draw the closed state. It adds no rule,
    and a selection under the sheet stays hidden until the reader acts.
    Effort: Small.
  - **B.** A product rule: on a phone, when the reader selects in the open
    Inspect sheet, or opens the sheet over a selection, the canvas pans so
    that the selection's box, its tags, and the labels of its highlight
    depth stand above the sheet. State it in the compact layout and next to
    the page scroll of the Layers page. Build it in Milestone 18 of
    `plans/element-inspection.md`, which builds Browse and Inspect in the
    shell, or in Milestone 19, which builds the Layers tree. Draw it with a
    shared stage hook that takes the area from the drawn selection. The
    closed state stays as the destination of Close panel. It also changes
    the other phone artboards whose open sheet covers selection marks. B
    cannot clear an expanded sheet: at 390 × 844 only 44px of canvas show
    above it, and the marks of the selected View details Action need 75px,
    from y 198 to 273. Nor can it clear a selection taller than the strip
    above the compact sheet, about 235px at 390 × 844. By computation from
    the CSS and the frame's size, the selected frame of
    `design/canvas/stories/failed` needs about 246px with its tags. Effort:
    Large.
  - **C.** B, and on a phone, a selection made in an expanded Inspect sheet
    lowers the sheet to its compact height. B's pan then clears what the
    compact sheet still covers. It adds product behaviour that needs Cal's
    decision, and a row press then hides the lower rows that the reader
    expanded. A sheet that the reader expands again covers the selection
    again. The product then reaches the nine artboards with a selection
    under an expanded sheet only after the reader expands the sheet again,
    so each is redrawn at the compact height or kept as that later state.
    The Phone sheet columns of `docs/protocol/mokly-shell-canvas-inventory.md`
    and `docs/protocol/mokly-component-design-inventory.md` follow. Effort:
    Large.
- **Left out:**
  - A zoom that fits the selection above the sheet, about 58% for the
    product's 19px label, because the labels hide below 60% zoom.
  - A lower sheet height, because it fails on shorter phones and takes room
    from every sheet.
  - A pan in the mockups only, with no product rule, because it draws a
    canvas position that no rule defines, and its fixed offset fails on
    shorter phones.
  - A page scroll that places the selection in the part of the frame above
    the sheet, with no canvas pan, because a page cannot scroll a selection
    near its end that far, and a short page does not scroll at all.
- **Wider fix:** C, because it answers a selection made at either height of
  the sheet: it lowers an expanded sheet, then pans above the compact one.
- **Previous examples:** `design/canvas/layers/sheet` drew a selection under
  the open sheet from commit `ac2f8717c` of 2026-12-03 until commit
  `bd1864499`. The nine artboards above drew a selection under the expanded
  sheet: eight until that commit, and `design/canvas/inspect/sections` until
  fix round 1 of the review of pull request #727 on 2026-12-04.
  `loading-selected` did so until commit `e82e9a1de`,
  which opened the sheet of both loading states at its compact height.
  Commit `b175f56a7` gave Details the same kind of answer as the closed
  state: an Inspect sheet that closes and opens again.
- **Related:**
  - [sheet-pan-for-caused-selections.md](./sheet-pan-for-caused-selections.md): the controls that request the pan here. Its option C replaces them with one rule for every press in the open sheet, which also pans a selection that the press causes. Neither answer depends on the other.
  - [nested-highlight-tags-overlap.md](nested-highlight-tags-overlap.md): the
    same artboard. Its option C puts the label `Action · secondary` below
    the second Action, where the open sheet covered it on a phone before
    Milestone 30, and its saved state with the sheet closed shows the label.
    Under C here, which Cal chose on 2026-12-04, the canvas pans the
    selection, with that label, above the open sheet.
  - [phone-frame-pick-keeps-old-panel.md](phone-frame-pick-keeps-old-panel.md):
    the same artboards. It lists `design/canvas/browse/variant` and
    `design/canvas/stories/failed` among the phone artboards with a frame
    selected under the open sheet. Its option A makes the selected frame
    follow the frame picker, so the stage hook `useSheetPan`, which Milestone
    30 of `plans/element-inspection.md` drew for C here, must place the
    selection of each picked frame.
  - [`layers-instance-copies-selection.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-instance-copies-selection.md),
    deleted on 2026-12-08: the same rule. Under C here, which Cal chose on
    2026-12-04, a row press in the open sheet also pans the canvas, as the
    section "Compact Layout" of `docs/protocol/mokly-shell-device-chrome.md`
    says. That item asked whether a selection in Inspect points at the
    instance or at one copy, when one instance renders in several places. Cal
    chose its option D on 2026-12-04, and the canvas selection now keeps the
    chosen copy of an instance beside its key. The page scroll of the section
    "Pointer And Keys" of `docs/protocol/mokly-viewer-layers.md` targets that
    copy.
  - [`design-catalogue-rule-checks.md` at commit `b28ac2068`](https://github.com/mokly-ai/mokly/blob/b28ac206832343ee7653a95305dadc935c80862b/plans/follow-ups/design-catalogue-rule-checks.md),
    deleted on 2026-12-07: the same rules. Its option C was a check of the
    phone sheet rules of the mockups over every artboard, and those rules
    follow C here, which Cal chose on 2026-12-04. Cal chose its option B on
    2026-12-06, one check of the Layers mark over every Inspect copy, and did
    not take C. So no check covers the phone sheet rules over every artboard.
    The phone artboards were redrawn under C here on 2026-12-04, in commit
    `bd1864499`, and the two failed story states on 2026-12-05, in commit
    `cc947dc3c`, under Cal's answer A to
    `plans/follow-ups/selection-taller-than-sheet-strip.md`. The browser case
    `tests/browser/design_sheet_pan_cases.ts` checks only the states that its
    table names, so a new phone artboard can draw a selection under the sheet
    while every check passes.
  - [canvas-narrow-desktop-dock-links.md](canvas-narrow-desktop-dock-links.md):
    the same links. The saved state
    `design/canvas/layers/default/highlight-nested-closed` of this item
    sends its pill and its dock to
    `design/canvas/layers/default/highlight-nested`. That item asks what
    the dock and the pill of a desktop render open below the shell's
    breakpoint, and its option D draws them as pictures. Under C here,
    which Cal chose on 2026-12-04, the closed state stays, so neither answer
    depends on the other.
  - [canvas-tab-links-pair-by-hand.md](canvas-tab-links-pair-by-hand.md):
    the same links. Its option C puts the sheet and the sheet's close of
    each Canvas state into one record. The Close panel, pill, and dock
    links of `design/canvas/layers/default/highlight-nested` and of its
    closed state are written by hand at
    `examples/basic/specs/design/canvas/layers/parts/navigation.ts:49-64`.
    Under C here, which Cal chose on 2026-12-04, those links stay, so
    neither answer depends on the other. Both items also share finding 1 of
    the review of pull request #727: the pill and the dock of
    `design/canvas/inspect/selection` opened `design/canvas/inspect/sections`
    with its sheet expanded. That item records its wider fix, a record of the
    height at which each sheet opens.
  - [canvas-phone-sheet-explicit.md](canvas-phone-sheet-explicit.md): the
    same props. That item makes the `sheet` prop of each artboard explicit,
    and its option E checks each value against the Phone sheet column of
    its entry. The redraw of C here removed the `expanded` prop of nine
    states and kept their `sheet` prop at `"panel"`, so no value that E
    checks changed. Their Phone sheet changed only from "Inspect, expanded"
    to "Inspect". Under `examples/basic/specs/design/canvas`, the panned
    artboard of `browse/variant.tsx:33` sets its `sheet`. The failed story
    states set theirs at `stories/parts/artboard.tsx:51`, and they pan under
    Cal's answer A to `selection-taller-than-sheet-strip.md`. Neither answer
    depends on the other.
  - [inspect-first-click-before-map.md](inspect-first-click-before-map.md):
    the same test. Its Background cites the browser case of
    `design/canvas/layers/default/loading-selected`, a row of the sheet pan
    case of `tests/browser/design_sheet_pan_cases.ts`, which keeps that
    selection and its tags 8px or more above the compact sheet, as C here
    requires for each selection on a phone. Neither answer depends on the
    other.
  - [selection-taller-than-sheet-strip.md](selection-taller-than-sheet-strip.md):
    a gap of C here. C asks for every mark of the selection above the sheet,
    and a selection taller than the strip above the compact sheet, such as
    the selected frame of `design/canvas/stories/failed`, cannot show them
    all. Cal chose A there on 2026-12-05: the pan puts the name tag, or a
    selected frame's label, at the top of the strip. Milestone 30 of
    `plans/element-inspection.md` draws it, and Milestones 18 and 19 build
    it with C here.
  - [design-panels-scroll-only-in-chromium.md](design-panels-scroll-only-in-chromium.md):
    the same state. The redraw under C here made the phone
    `design/canvas/inspect/sections` compact, with its details open at
    Usage through `scroll-initial-target`, which only Chromium supports.
    That item fixes after the merge how such a panel opens in Safari and
    Firefox. Neither answer depends on the other.
- **Recommendation:** C, which Cal chose on 2026-12-04, because only C
  answers a row press in an expanded sheet, where 44px of canvas cannot hold
  the 75px of an Action's marks. The first recommendation was B, before C
  existed.
- **Action:** fix now, apply C, because Cal chose C on 2026-12-04, and so
  approved the pan and the lowered sheet on a phone. Milestone 27 of
  `plans/element-inspection.md` stated it in the section "Compact Layout" of
  `docs/protocol/mokly-shell-device-chrome.md`, with a status line that
  links the milestones that build it. Milestone 30 redrew the phone
  artboards that drew a selection under an open sheet, the two failed story
  states under Cal's answer A of 2026-12-05 to
  `plans/follow-ups/selection-taller-than-sheet-strip.md`. Milestone 18
  built the pan and the lowered sheet on 2026-12-08, and Milestone 19 adds
  the rows of the Layers tree and deletes this item.
