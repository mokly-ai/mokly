# The hover tag dims under a highlight

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`, Milestone 19 of the
  element inspection plan: the fix round of its highlight session, which left
  the hover outline out of the rule that keeps the selection's marks clear.
- **Location:** `packages/viewer/src/shell/use_label_measures.ts:99`
  (`useDrawnSelection`, which reads only the canvas selection's marks),
  `packages/viewer/src/shell/selection_overlay.tsx:40-55` (`hoverOverlay`,
  which draws `CanvasHoverOutline` over the frame),
  `packages/ui/src/canvas-selection/canvas-hover-outline.tsx`,
  `packages/ui/src/canvas-selection/selection-readers.ts:40-64`
  (`canvasSelectionMarkAreas`), and `packages/viewer/src/shell/root_context.tsx`
  (the shell's refs, which hold no ref of the hover outline).
- **Reason:** The fix changes `root_context.tsx`, `selection_overlay.tsx`,
  and `canvas-hover-outline.tsx`, which the branch that found it does not
  change, and the dimmed hover tag predates that branch.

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
  - On 2026-12-09 the orchestrator of the element inspection plan decided
    that a highlight's scrim also leaves the hover outline's marks clear,
    because the hover's name tag names what the next click selects, the same
    reason as for the selection's marks. The plan's process of 2026-12-05
    gives such an edge case inside a recorded decision to the orchestrator,
    so it is not a question for the user. Rejected: a dimmed hover tag. The
    section "Highlight Masks And Bounds" of
    `docs/protocol/mokly-component-inspection-boundary.md` states the rule,
    and its status line links this item.
  - The orchestrator's decision of 2026-12-08 in the section "Hover Outline"
    of `docs/protocol/mokly-viewer-selection-presentation.md` also keeps the
    hover's name tag on top of the selection's, because it names what the
    next click selects.
- **Problem:** Where the hover outline's name tag stands outside the cutout of
  its component, as above the component's top-left corner, the scrim dims
  the tag. The selection's name tag in the same place reads crisp, so the two
  tags read with different contrast over the same scrim. Under the scrim
  `rgba(244, 246, 244, 0.72)` of `packages/ui/src/theme/theme.css:119`, the
  hover tag's text reads at 1.47:1 in the Light scheme and 1.57:1 in the
  Dark scheme. Without the scrim it reads at 4.81:1 and 9.45:1. The section
  "Palette And Ownership" of `docs/protocol/mokly-viewer-appearance.md` asks
  4.5:1 for normal text.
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
    `useShellRoot()`, its callers need no change: `useLabelMeasures` is its
    one caller, and `packages/viewer/src/shell/workspace_highlight_overlay.tsx`,
    `packages/viewer/src/viewer/inspection_layer.tsx`, and
    `packages/viewer/src/viewer/inspection_element_highlight.tsx` reach it
    through `useLabelMeasures`. Remove the status line of
    `docs/protocol/mokly-component-inspection-boundary.md`, whose section
    "Highlight Masks And Bounds" already states the rule. Effort: Small.
  - **B.** Keep the hover tag under the scrim, and state on that page that
    only the selection's marks stay clear. It reverses the orchestrator's
    call of 2026-12-09 and leaves the tag's text at about 1.5:1. Effort:
    Small.
- **Left out:** A hover outline drawn above the mask, which moves the outline
  out of its frame and loses the frame's pan and zoom, the reason why the
  selection's marks stay in the frame.
- **Wider fix:** A. With it, every mask leaves clear each mark that the
  canvas draws over a frame: the selection's marks through
  `canvasSelectionMarkAreas`, and the hover outline through its new reader.
- **Previous examples:** The selection's marks, which commit `3ec8e868f` of
  2026-12-09 cleared with `canvasSelectionMarkAreas`.
- **Related:**
  - `plans/follow-ups/layers-row-outline-outlives-row.md`: the same hover
    outline, drawn from a Layers row. A stale row outline there keeps a
    stale cutout here after A. Do that item first, or both together.
  - `plans/follow-ups/element-highlight-labels-take-the-pointer.md`: the same
    highlight layers over the frame, a different property of their labels.
- **Recommendation:** A. The hover tag names what the next click selects, so
  it needs the same contrast as the selection's tag. Severity is Medium,
  because the tag's text reads at about 1.5:1, a visible defect under a
  stated contrast rule.
- **Action:** fix after merge, apply A, because the orchestrator's call of
  2026-12-09 settles the question, and the page already states the rule.
- **Done when:** the hover outline's ring and name tag stand clear of every
  highlight's scrim, a test checks it, and the status line of
  `docs/protocol/mokly-component-inspection-boundary.md` is gone.
