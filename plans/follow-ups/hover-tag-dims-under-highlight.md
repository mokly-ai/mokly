# The hover tag dims under a highlight

- **Severity:** Low. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-09, from the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`, Milestone 19 of the
  element inspection plan: the fix round of its highlight session, which left
  the hover outline out of the rule that keeps the selection's marks clear.
- **Location:** `packages/viewer/src/shell/use_label_measures.ts:88`
  (`useDrawnSelection`, which reads only the canvas selection's marks),
  `packages/viewer/src/shell/selection_overlay.tsx:40-55` (`hoverOverlay`,
  which draws `CanvasHoverOutline` over the frame),
  `packages/ui/src/canvas-selection/canvas-hover-outline.tsx`,
  `packages/ui/src/canvas-selection/selection-readers.ts:40-64`
  (`canvasSelectionMarkAreas`), and `packages/viewer/src/shell/root_context.tsx`
  (the shell's refs, which hold no ref of the hover outline).
- **Reason:** The fix round could not reach the hover outline: a reader of
  its drawn tag needs a ref in `root_context.tsx`, which was outside the
  files that the round could change, and the hover state of the tag predates
  the milestone.

- **Terms:**
  - **Highlight components:** the switch in the Browse tab's Frames filter
    that dims each frame with a scrim and cuts out its registered component
    instances. A host's instance or element highlight draws the same mask.
  - **Hover outline:** in Inspect, the 1px outline with a soft name tag that
    shows what a click at the pointer would select.
  - **Selection's marks:** the outline ring, the handles, the name tag, the
    size tag, and the padding value of the canvas selection.
- **Background:** Since Milestone 19 of the element inspection plan, every
  highlight mask leaves the selection's marks clear of its scrim. The mask
  function `frameHighlightMask` in
  `packages/viewer/src/shell/frame_inspection_mask.ts` takes the clear areas,
  and `HighlightMask` of `@mokly/ui/highlight-mask` cuts them out with its
  `clear` prop. The orchestrator's design call of 2026-12-09 says that the
  selection's marks read crisp over a highlight's scrim, as the mockup
  `design/canvas/layers/default/highlight-nested` draws them. The section
  "Highlight Masks And Bounds" of
  `docs/protocol/mokly-component-inspection-boundary.md` states it. That call
  names the selection's marks only. While Highlight components is on in
  Inspect, the hover outline shows the highlighted component under the
  pointer, and its outline and tag lie in the frame's marks, under the
  scrim.
- **Problem:** Where the hover outline's name tag stands outside the cutout of
  its component, as above the component's top-left corner, the scrim dims
  the tag. The selection's name tag in the same place reads crisp, so the two
  tags read with different contrast over the same scrim.
- **Impact if no action:** With Highlight components on, the name of what the
  next click selects reads faint, while the selection's name reads clearly.
- **Root question:** Does a highlight's scrim dim the hover outline's tag?
- **Options:**
  - **A.** Read the hover outline's tag and ring as the selection's marks are
    read: give `CanvasHoverOutline`, which takes no ref today
    (`canvas-hover-outline.tsx:20-31`), a ref that `hoverOverlay` passes; put
    that ref in `ShellElements` beside the selection's ref
    (`root_context.tsx:53`); add a reader of the outline's drawn areas to
    `@mokly/ui/canvas-selection`; and add those areas to the clear areas that
    `useDrawnSelection` gives. When `useDrawnSelection` reads the ref through
    `useShellRoot()`, its three callers,
    `packages/viewer/src/shell/workspace_highlight_overlay.tsx`,
    `packages/viewer/src/viewer/inspection_layer.tsx`, and
    `packages/viewer/src/viewer/inspection_element_highlight.tsx`, need no
    change. Extend the section "Highlight Masks And Bounds" to the hover
    outline. Effort: Small.
  - **B.** Keep the hover tag under the scrim, and state on that page that
    only the selection's marks stay clear. Effort: Small.
- **Left out:** A hover outline drawn above the mask, which moves the outline
  out of its frame and loses the frame's pan and zoom, the reason why the
  selection's marks stay in the frame.
- **Wider fix:** A. With it, every mask leaves clear each mark that the
  canvas draws over a frame: the selection's marks through
  `canvasSelectionMarkAreas`, and the hover outline through its new reader.
- **Previous examples:** The selection's marks, which commit `3ec8e868f` of
  2026-12-09 cleared with `canvasSelectionMarkAreas`.
- **Related:**
  - `plans/follow-ups/element-highlight-labels-take-the-pointer.md`: the same
    highlight layers over the frame, a different property of their labels.
- **Recommendation:** A. The hover tag names what the next click selects, so
  it needs the same contrast as the selection's tag.
- **Action:** decide after merge, because both options change the stated
  rule of the section "Highlight Masks And Bounds" of
  `docs/protocol/mokly-component-inspection-boundary.md`, a requirement at the
  boundary that only an answer of the user changes.
