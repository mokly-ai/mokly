# A Layers row's outline can outlive its row

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from review round 1 of pull request #797, the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`: finding 102, with
  option D of its check.
- **Location:** `packages/ui/src/layers-tree/layers-rows.tsx:27-28` (the
  comment of `onHover`, which promises `undefined` when the row leaves) and
  `:186-187` (the `onPointerEnter` and `onPointerLeave` of each row);
  `packages/viewer/src/shell/workspace_layers.tsx:96-98` (the viewer's
  `onHover`, which maps a row id through the current rows);
  `packages/viewer/src/shell/workspace_selection_view.tsx:99` (the state
  `row`, which keeps the last target until a leave clears it);
  `packages/viewer/src/shell/canvas_hover_reader.ts:93-99` (a held row takes
  the place of the frame's hover); and `packages/ui/README.md:280`.
- **Reason:** The bug needs a resting pointer and a change of the tree at the
  same moment, which normal use seldom meets.

- **Terms:**
  - **Row outline:** the canvas outline of what a press of the Layers row
    under the pointer selects. `rowHoverTarget` of
    `packages/viewer/src/shell/canvas_hover.ts` gives it.
  - **Layers tree:** the tree at the top of Inspect, from `@mokly/ui/layers-tree`,
    which the viewer's `WorkspaceLayers` draws from the Layers model.
- **Background:**
  - The rules: `docs/protocol/mokly-viewer-layers.md`, section "Pointer And
    Keys", says that a row's outline shows what a press of the row selects.
    `docs/protocol/mokly-viewer-selection-presentation.md`, section "Hover
    Outline", says that the hover outline on a frame shows what a click at
    the pointer selects, and that during a host's element pick it follows
    the pick rules. `docs/protocol/mokly-viewer-element-host-features.md`,
    section "Element Pick", says that during a pick, in every tab, the hover
    outline shows the element under the pointer. The status line of each
    page links this item.
  - The package tree reports a hover with `onPointerEnter` and
    `onPointerLeave` on each row. The workspace keeps the last target in its
    state `row` until a leave clears it.
  - A browser fires no `pointerleave` for an element that the page removes,
    so React calls no `onPointerLeave` then.
  - A key can close the parent of the row under a resting pointer. A change of
    the tree's frame can give the row's id another layer, and the first or a
    failed list of a frame's element layers can change a component row's copy
    (`packages/viewer/src/shell/layers_rows.ts:86`). An element row's id is
    `element:N` for the element with session id N (`layers_rows.ts:48-50`),
    so its id keeps its element.
  - A held row takes the place of the frame's hover in every tab, so a stale
    row also hides the canvas's own outline over the frames and a host pick's
    outline.
- **Problem:** The state `row` keeps the old target after its row goes or
  changes. The canvas then outlines a layer that no row under the pointer
  names, until the pointer enters another row and leaves it.
- **Screenshot:** The review asked for a picture of Inspect on the wide
  layout: the pointer rests on a child row while the keyboard focus is on its
  parent, and Left closes the parent, so the pointer rests below the last
  row, with a mark on the outline on the canvas and on the empty place under
  the pointer. Nobody ran the case, and it saved no picture.
- **Impact if no action:** The canvas can outline a layer that the tree no
  longer shows, so the reader can misread what a press selects, and the
  frame's own outline does not show.
- **Root question:** How does the canvas show a row's outline only while that
  row is under the pointer, for what its press selects now, and give the
  frame's own hover back at all other times?
- **Options:**
  - **A.** In `WorkspaceLayers`, report no hover when the hovered id leaves
    the shown rows. Cost: a component row whose copy changes keeps the old
    target. Effort: Small.
  - **B.** In the package tree, report `onHover(undefined)` when the hovered
    row leaves the rows. Every host gets the rule. Cost: the same gap as A.
    Effort: Small.
  - **C.** Keep the hovered row's id in `WorkspaceLayers`, and derive its
    target from the current rows at each render. Cost: the id stays after
    the row goes, so a row that comes back, as when Right opens its parent
    again, outlines its layer while the pointer stands on the canvas.
    Effort: Small.
  - **D.** In the package tree, keep the id of the row under the pointer.
    After each change of `rows`, and when the rows unmount, report it again
    through `onHover`: the id while its row stays, else `undefined`, and then
    forget it. The viewer's callback maps the id through the current rows and
    frame, so a removed row, a component row whose copy changes, and a new
    frame each end or move the outline, in every host, with no viewer change.
    The effect runs on a change of `rows` only, because the viewer's
    callbacks are new at each render. Update the comment of `onHover` and
    `packages/ui/README.md:280`. Add a case to
    `packages/ui/tests/layers-tree-keys.test.tsx`: enter a row, update the
    rows without it, and expect `["hover", undefined]`. Add a case to
    `packages/viewer/tests/workspace_layers_hover.test.tsx`, with the
    `enter`, `leave`, and `outline` helpers of
    `packages/viewer/tests/workspace_layers_fixture.ts`: enter a row, close
    its parent, and expect no outline, then send a frame `hover` and expect the
    frame's own outline. Effort: Small.
  - **E.** D, but find the row at the pointer's last place with
    `elementFromPoint` after each change of `rows`, so a row that moves away
    from a resting pointer gives the outline to the row that comes under it.
    Cost: a layout read at each change of the rows, a stubbed hit test in the
    test, and a gain only until the next pointer move. Effort: Medium.
- **Left out:**
  - A timer that clears the hover, because it ends a correct outline while
    the pointer rests on a row.
  - An end of the hover at each change of the rows, because it ends a
    correct outline after a press on the disclosure of the row under the
    pointer.
  - A rule in `canvas_hover_reader.ts` that lets the newest pointer report
    win, because a late `hover` event of the frame that the pointer left can
    end a live row's outline.
  - One `onPointerLeave` on the tree's section, because the stale outline
    stays while the pointer rests in the tree.
- **Wider fix:** D. It keeps the package's report true for each cause of a
  change of the rows in every host.
- **Previous examples:** The frame's own hover outline has the same class: a
  page that moves under a resting pointer sends no boundary event. The
  orchestrator's call of 2026-12-08 ends that outline at a `geometry` event
  (`packages/viewer/src/shell/canvas_hover_reader.ts:127-128`).
- **Related:**
  - `plans/follow-ups/hover-tag-dims-under-highlight.md`: the same hover
    outline, which `hoverOverlay` draws from the state `row`. Its fix clears
    the hover outline's marks from each scrim, so a stale row outline then
    also keeps a stale cutout. Do this item first, or both together.
  - `plans/follow-ups/hover-reader-repeats-box-core.md`: the same hover
    reader, `canvas_hover_reader.ts`. Neither item waits for the other.
- **Recommendation:** D. It fixes the cause in the package, whose `onHover`
  promises `undefined` when the row leaves.
- **Action:** fix after merge, apply D, because the bug needs a resting
  pointer and a tree change at the same moment, which normal use seldom
  meets.
- **Done when:** a row that goes or changes under a resting pointer ends or
  moves its outline, the frame's own hover and a pick's outline show again,
  tests check both, and this item's part of the status lines of
  `docs/protocol/mokly-viewer-layers.md`,
  `docs/protocol/mokly-viewer-selection-presentation.md`, and
  `docs/protocol/mokly-viewer-element-host-features.md` is gone.
