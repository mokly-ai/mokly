# A phone selection can hide under the sheet

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix in this branch.
- **Added:** 2026-12-04, from the review of pull request #713, branch
  `calummoore/element-inspection-mockups-m26-5o23`: the wider fix D of
  finding 1, with the problem outside the scope that the check of that
  finding found.
- **Location:** `docs/protocol/mokly-shell-device-chrome.md`, the section
  "Compact Layout", which states option C;
  `docs/protocol/mokly-viewer-selection-presentation.md:145-156`, its section
  "Compact Layout", which says that the one frame draws the selection as the
  wide layout does; and `docs/protocol/mokly-viewer-layers.md`, section
  "Pointer And Keys", the page scroll to a Layers selection. In the mockups:
  `examples/basic/design-canvas-compact.css:12-20`, the sheet, `:39-41`, the
  expanded sheet, `:68-81`, the entry bar, and `:91-109`, the compact stage,
  which gives `data-cv-pan` no effect; and, under
  `examples/basic/specs/design/canvas`, `parts/stage.tsx:241`, where the
  stage sets `data-cv-pan`, and the artboards that draw a selection under
  the open sheet: `layers/parts/highlight.tsx:130-169` (`NestedHighlight`),
  with its closed state at `layers/default.tsx:105-113` and its links at
  `layers/parts/navigation.ts:49-64`; `layers/sheet.tsx:25-42`;
  `browse/variant.tsx:20-38`; `stories/parts/artboard.tsx:20-56`; and the
  expanded sheets at `layers/components.tsx:23`, `elements/path.tsx:33`,
  `elements/unavailable.tsx:23`, `components/usage.tsx:68`,
  `inspect/sections.tsx:34`, `elements/hover.tsx:50`, and
  `layers/element.tsx:50`. The shipped sheet:
  `packages/ui/src/floating-panel/floating-panel.css:106-133`, with its
  expanded state in `packages/viewer/src/shell/sheets.tsx:41` and `:52`,
  which a selection in an expanded sheet lowers. The pages
  that list the expanded phone sheets:
  `docs/protocol/mokly-shell-canvas-inventory.md:30-31`, its Phone sheet
  column, and `docs/protocol/mokly-component-design-inventory.md:29`.
- **Reason:** The work waits for Milestone 30 of `plans/element-inspection.md`,
  which draws option C, and for Milestones 18 and 19, which build it before
  that plan's branch merges into `main`.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Compact layout:** the shell's layout below its 900px breakpoint. It
    shows one frame at a time, and the catalogue and the right panel each
    open as a bottom sheet over the canvas. A dock at the bottom of the
    canvas names the selected tab, and a pill above the dock names the
    selection.
  - **Inspect sheet:** the bottom sheet of the right panel on Inspect. It
    holds the Layers tree at its top and the details of the selection below
    it. It opens at its compact height, and its grabber expands it.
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
    (`packages/viewer/src/shell/workspace_selection_view.tsx:115-120` and
    `:152-156`).
  - On a phone, every frame is active, so a swipe over the shown frame
    scrolls its page. One finger pans the canvas only around the frames
    (`docs/protocol/mokly-shell-device-chrome.md`, section "Compact Layout",
    and `docs/protocol/mokly-shell-canvas-stage.md:126-132`).
  - The mockups draw the sheet over the lower 64% of the work area, below
    the 48px top bar (`examples/basic/design-canvas-compact.css:12-20`), and
    an expanded sheet over the lower 88% (`:39-41`). The entry bar, 52px
    high at the top of the work area, names the entry over the canvas
    (`:68-81`). At 390 × 844, the entry bar ends at y 100, and an expanded
    sheet starts at y 144, so only 44px of canvas show between them. The
    shipped sheet takes the same 64% and 88% of its area
    (`packages/ui/src/floating-panel/floating-panel.css:106-133`). The
    mockups' compact stage centres one frame below the entry bar. It gives
    `.cv-view[data-cv-pan]` the same rules as `.cv-view`, and it resets the
    margin of a pan, so a pan has no effect there
    (`examples/basic/design-canvas-compact.css:91-109`).
  - On `design/canvas/layers/default/highlight-nested`, the Toolbar's first
    Action is selected. A build of commit `933c4715e` at 390 × 844 put the
    sheet's top at y 334.6. The second Action, the selected Action's
    neighbour, spanned y 340 to 359, and its label `Action · secondary` y
    360.9 to 374.5, so the sheet covered both and most of the selection's
    size tag. The selected Action and its name tag stood above the sheet.
  - The label `Action · secondary` stands below the second Action under the
    label places of 2026-12-04: a label moves 3px below its instance when
    its place above would overlap a box of another highlighted instance in
    the same frame. Before them, that label stood above the second Action at
    y 324.2 to 337.8, and most of it showed above the sheet.
  - These y values are screen pixels of the mockups, where a label scales
    with the frame: at the phone's 72% zoom, a label is 13.6px high. The
    product keeps the labels and the tags at their size at every zoom
    (`docs/protocol/mokly-viewer-selection-presentation.md:116-118`).
  - A design call of 2026-12-04 in `plans/element-inspection.md` answers
    this artboard with a second saved state:
    `design/canvas/layers/default/highlight-nested-closed` draws the same
    selection with the phone's Inspect sheet closed. Close panel of the open
    sheet opens it, and its pill and its dock open the sheet again.
  - A build of commit `b54994f2a` at 390 × 844 showed 14 phone artboards
    besides `highlight-nested` that drew selection marks under an open
    sheet, 10 of them with the sheet expanded:
    - Five older artboards draw a selection under the expanded sheet, with
      Close panel as a picture of itself, a control drawn with no link:
      `design/canvas/layers/components`, `design/canvas/elements/path`, its
      saved state `design/canvas/elements/path/actions`,
      `design/canvas/elements/unavailable`, and
      `design/canvas/components/usage`.
    - Four more draw a selection under the expanded sheet, with a Close
      panel link: `design/canvas/inspect/sections`,
      `design/canvas/elements/hover`, `design/canvas/elements/hover/nested`,
      and `design/canvas/layers/element/hover`. The tenth was
      `loading-selected`, which the next bullet covers.
    - Four draw the sheet at its compact height. In
      `design/canvas/layers/sheet`, the sheet covers the selected second
      Action. In `design/canvas/stories/failed`, its saved state
      `design/canvas/stories/failed/inspect`, and
      `design/canvas/browse/variant`, a frame is selected, and the sheet
      covers part of its size tag.
  - The two loading states, `design/canvas/layers/default/loading` and
    `design/canvas/layers/default/loading-selected`, drew the sheet expanded
    at that commit, and it covered the selection of `loading-selected`. Since
    commit `e82e9a1de`, both open the sheet at its compact height. Its top
    then stands at y 335, and the selected View details Action with its
    tags, from y 198 to 273, stands above it.
  - Milestone 30 of `plans/element-inspection.md` redraws the phone
    artboards above under option C, and it updates this item for them.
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
  `docs/protocol/mokly-shell-device-chrome.md` now states option C. The
  mockups do not draw it yet, and the shell does not build it yet.
- **Screenshot:** The marked picture of the phone's
  `design/canvas/layers/default/highlight-nested` showed a box around the
  area below the second Action, which the open sheet covers.
- **Impact if no action:** A phone reader who selects a row can lose part or
  all of the selection marks under the sheet, until the reader closes the
  sheet or pans. The mockups show the covered marks of `highlight-nested`
  only in a second state, with the sheet closed.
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
- **Previous examples:** `design/canvas/layers/sheet` has drawn a selection
  under the open sheet since commit `ac2f8717c` of 2026-12-03. The nine
  artboards above draw a selection under the expanded sheet.
  `loading-selected` did so until commit `e82e9a1de`, which opened the sheet
  of both loading states at its compact height. Commit `b175f56a7` gave
  Details the same kind of answer as the closed state: an Inspect sheet that
  closes and opens again.
- **Related:**
  - [nested-highlight-tags-overlap.md](nested-highlight-tags-overlap.md): the
    same artboard. Its option C puts the label `Action · secondary` below
    the second Action, where the open sheet covers it on a phone, and its
    saved state with the sheet closed shows the label. Under C here, which
    Cal chose on 2026-12-04, the canvas pans the selection, with that label,
    above the open sheet.
  - [phone-frame-pick-keeps-old-panel.md](phone-frame-pick-keeps-old-panel.md):
    the same artboards. It lists `design/canvas/browse/variant` and
    `design/canvas/stories/failed` among the phone artboards with a frame
    selected under the open sheet. Its option A makes the selected frame
    follow the frame picker, so the stage hook that Milestone 30 of
    `plans/element-inspection.md` draws for C here must place the selection
    of each picked frame.
  - [layers-instance-copies-selection.md](layers-instance-copies-selection.md):
    the same rule. Under C here, which Cal chose on 2026-12-04, a row press
    in the open sheet also pans the canvas, as the section "Compact Layout"
    of `docs/protocol/mokly-shell-device-chrome.md` says. Cal's option D
    there, of 2026-12-04, sets which copy of an instance the page scroll of
    the section "Pointer And Keys" of `docs/protocol/mokly-viewer-layers.md`
    targets.
  - [design-catalogue-rule-checks.md](design-catalogue-rule-checks.md): work
    that waits for this item. Its option C checks the phone sheet rules of
    the mockups over every artboard. Those rules follow C here, which Cal
    chose on 2026-12-04, and the artboards that Milestone 30 of
    `plans/element-inspection.md` redraws. That item stays open.
  - [canvas-narrow-desktop-dock-links.md](canvas-narrow-desktop-dock-links.md):
    the same links. The saved state
    `design/canvas/layers/default/highlight-nested-closed` of this item
    sends its pill and its dock to
    `design/canvas/layers/default/highlight-nested`. That item asks what
    the dock and the pill of a desktop render open below the shell's
    breakpoint, and its option D draws them as pictures. Under C here,
    which Cal chose on 2026-12-04, the closed state stays, so neither answer
    depends on the other.
  - [canvas-phone-sheet-explicit.md](canvas-phone-sheet-explicit.md): the
    same props. That item changes the `sheet` prop that this item's
    artboards set, such as at `stories/parts/artboard.tsx:51` and
    `browse/variant.tsx:32` under `examples/basic/specs/design/canvas`. Its
    option E checks each value against the Phone sheet column of the Canvas
    inventory, which the redraw of C here can change. Neither answer depends
    on the other.
  - [inspect-first-click-before-map.md](inspect-first-click-before-map.md):
    the same test. Its Background cites the browser case of
    `design/canvas/layers/default/loading-selected` at
    `tests/browser/design_canvas_cases.ts:128-147`, which keeps that
    selection and its tags above the compact sheet, as C here requires for
    each selection on a phone. Neither answer depends on the other.
  - [selection-taller-than-sheet-strip.md](selection-taller-than-sheet-strip.md):
    a gap of C here, which waits for Cal. C asks for every mark of the
    selection above the sheet, and no rule says which part of a selection
    taller than the strip above the compact sheet stays in view, such as the
    selected frame of `design/canvas/stories/failed`. Milestone 30 of
    `plans/element-inspection.md` draws that artboard under its answer.
- **Recommendation:** C, which Cal chose on 2026-12-04, because only C
  answers a row press in an expanded sheet, where 44px of canvas cannot hold
  the 75px of an Action's marks. The first recommendation was B, before C
  existed.
- **Action:** fix now, apply C, because Cal chose C on 2026-12-04, and so
  approved the pan and the lowered sheet on a phone. Milestone 27 of
  `plans/element-inspection.md` stated it in the section "Compact Layout" of
  `docs/protocol/mokly-shell-device-chrome.md`, with a status line that
  links the milestones that build it. Milestone 30 redraws the phone
  artboards that draw a selection under an open sheet. Milestone 18 builds
  the pan and the lowered sheet, and Milestone 19 adds the rows of the
  Layers tree and deletes this item.
