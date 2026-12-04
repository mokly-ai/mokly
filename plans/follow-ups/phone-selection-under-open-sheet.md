# A phone selection can hide under the sheet

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from the review of pull request #713, branch
  `calummoore/element-inspection-mockups-m26-5o23`: the wider fix D of
  finding 1, with the problem outside the scope that the check of that
  finding found.
- **Location:** `docs/protocol/mokly-shell-device-chrome.md:113`, the section
  "Compact Layout"; `docs/protocol/mokly-viewer-selection-canvas.md:209-220`,
  its section "Compact Layout", which says that the one frame draws the
  selection as the wide layout does; and
  `docs/protocol/mokly-viewer-layers.md:153-156`, the page scroll to a Layers
  selection, which ignores the sheet. In the mockups:
  `examples/basic/design-canvas-compact.css:12-20`, the sheet, and `:91-109`,
  the compact stage, which gives `data-cv-pan` no effect; and, under
  `examples/basic/specs/design/canvas`, `parts/stage.tsx:241`, where the
  stage sets `data-cv-pan`, and the artboards that draw a selection under
  the open sheet: `layers/parts/highlight.tsx:130-169` (`NestedHighlight`),
  with its closed state at `layers/default.tsx:105-113` and its links at
  `layers/parts/navigation.ts:49-64`; `layers/sheet.tsx:25-42`;
  `browse/variant.tsx:20-38`; and `stories/parts/artboard.tsx:20-56`.
- **Reason:** The fix of option B adds product behaviour at the compact
  layout that no requirement covers, so the user decides.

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
    it.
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
    (`docs/protocol/mokly-shell-device-chrome.md`, section "Compact Layout",
    from line 113). Neither that section nor the section "Compact Layout" of
    `docs/protocol/mokly-viewer-selection-canvas.md` moves the canvas for a
    selection under a sheet.
  - A press on a Layers row selects on the tree's frame. The frame becomes
    the active frame, its page scrolls to the selection, and the details
    show it (`docs/protocol/mokly-viewer-layers.md:153-156`). The built
    viewer has no Layers tree yet, and Milestone 19 of
    `plans/element-inspection.md` builds it. The built viewer already
    scrolls a frame's page to an instance that the reader selects in
    Inspect's instance list
    (`packages/viewer/src/shell/workspace_selection_view.tsx:115-120` and
    `:152-156`).
  - On a phone, every frame is active, so a swipe over the shown frame
    scrolls its page. One finger pans the canvas only around the frames
    (`docs/protocol/mokly-shell-device-chrome.md:145-147` and
    `docs/protocol/mokly-shell-canvas-stage.md:126-132`).
  - The mockups draw the sheet over the lower 64% of the work area, below
    the 48px top bar (`examples/basic/design-canvas-compact.css:12-20`).
    Their compact stage centres one frame below the entry bar, which names
    the entry over the top of the canvas. It gives `.cv-view[data-cv-pan]`
    the same rules as `.cv-view`, and it resets the margin of a pan, so a
    pan has no effect there (`examples/basic/design-canvas-compact.css:91-109`).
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
    (`docs/protocol/mokly-viewer-selection-canvas.md:180-185`).
  - A design call of 2026-12-04 in `plans/element-inspection.md` answers
    this artboard with a second saved state:
    `design/canvas/layers/default/highlight-nested-closed` draws the same
    selection with the phone's Inspect sheet closed. Close panel of the open
    sheet opens it, and its pill and its dock open the sheet again.
  - Three other phone artboards draw a selection with the sheet open. In
    `design/canvas/layers/sheet`, the sheet covers the selected second
    Action. In `design/canvas/stories/failed` and
    `design/canvas/browse/variant`, a frame is selected, and the sheet
    covers part of its size tag. These places follow from the CSS and the
    sizes of the sketches, and nobody measured them.
- **Problem:** No rule says what a phone shows when a selection lies under
  the open Inspect sheet. A phone reader who selects from the Layers tree in
  the open sheet can see nothing of the selection on the canvas.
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
    `design/canvas/layers/sheet`, `design/canvas/browse/variant`, and
    `design/canvas/stories/failed`, whose sheets cover selection marks too.
    Effort: Large.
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
- **Wider fix:** B, because one rule then keeps every selection above the
  open sheet, in the product and in each phone artboard.
- **Previous examples:** `design/canvas/layers/sheet` has drawn a selection
  under the open sheet since commit `ac2f8717c` of 2026-12-03. Commit
  `b175f56a7` gave Details the same kind of answer as the closed state: an
  Inspect sheet that closes and opens again.
- **Related:**
  - [nested-highlight-tags-overlap.md](nested-highlight-tags-overlap.md): the
    same artboard. Its option C puts the label `Action · secondary` below
    the second Action, where the open sheet covers it on a phone, and its
    saved state with the sheet closed shows the label.
  - [phone-frame-pick-keeps-old-panel.md](phone-frame-pick-keeps-old-panel.md):
    the same artboards. It lists `design/canvas/browse/variant` and
    `design/canvas/stories/failed` among the phone artboards with a frame
    selected under the open sheet. Its option A makes the selected frame
    follow the frame picker, so the stage hook of B here must place the
    selection of each picked frame.
  - [layers-instance-copies-selection.md](layers-instance-copies-selection.md):
    the same rule. B here adds its rule beside the page scroll of the
    section "Pointer And Keys" of `docs/protocol/mokly-viewer-layers.md`.
    Cal's option D there, of 2026-12-04, sets which copy of an instance
    that scroll targets.
- **Recommendation:** B, because the Layers page already scrolls a frame's
  page to a Layers selection, and the built viewer scrolls it to a
  selection from Inspect's instance list. The open sheet hides such a
  selection on a phone.
- **Action:** ask the user, because the fix of option B adds product
  behaviour at the compact layout that no requirement covers.
