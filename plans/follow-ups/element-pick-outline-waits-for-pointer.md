# Element pick outline waits for the pointer

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 2:
  the new problem of the check of finding 206.
- **Location:**
  - `packages/viewer/src/shell/frame_element_controller.ts:128-148`:
    `picksElements` at lines 146-148, and `watchPick` at lines 151-165, which
    sets the pick and calls no listener. The controller's `publish` is at
    lines 243-245.
  - `packages/viewer/src/viewer/host_bridge_element_pick.ts:66-153`,
    `ViewerElementPick.activate`: the claim at line 80, the release at lines
    93-98, and the returned function at lines 153-163 that calls
    `watchPick`.
  - `packages/viewer/src/viewer/picking.ts:61-66`, in `Picking.start`, which
    calls that function at line 64, just before `onPickStart` at line 65.
  - `packages/viewer/src/shell/canvas_hover_targets.ts:102`, where the hover
    reads `picksElements`, and `packages/viewer/src/shell/canvas_hover.ts:82-87`,
    the hover rule under the claim `pick`.
  - `packages/viewer/src/shell/canvas_hover_reader.ts:69-87`, `connect`,
    which names the listeners of the hover reader.
  - `docs/protocol/mokly-viewer-element-host-features.md`, section "Element
    Pick", lines 65-70: the pick draws the outline of the element under the
    pointer in every tab.
- **Reason:** A product bug of severity Low and likelihood Rare waits for
  after the merge, and the branch that found it had no review round left for
  a source change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Element pick:** a pick of one element that a host starts with
    `startPick("element")`, which ends at the first accepted click on an
    element.
  - **Claim:** the one inspection that holds the canvas's frames: `workspace`
    for Highlight components, `highlight` for a host's highlight, or `pick`
    for a host pick.
  - **Hover outline:** the outline that the canvas draws over the target
    under the pointer.
- **Background:**
  - The section "Element Pick" of
    `docs/protocol/mokly-viewer-element-host-features.md` says that the pick
    draws the outline of the element under the pointer in every tab.
  - Under the claim `pick`, `canvasHoverTarget` gives an element target only
    while `elementPick` is true, and `elementPick` is the value of
    `registry.elements.picksElements(session)`.
  - The hover reader finds its target again at each `hover` event. It also
    finds it again at each change that `registry`, `registry.elements`, or
    `registry.inspection` tells its listeners.
  - `ViewerElementPick.activate` takes the claim `pick` first. The claim
    tells the inspection listeners. The hover reader then finds no target,
    because `picksElements` is still false.
  - `activate` then prepares the frames and turns on their pick, which takes
    some time. After that, `Picking.start` calls the returned function, which
    calls `watchPick`, and then calls `onPickStart`.
  - `watchPick` sets the pick, so `picksElements` becomes true for the frames
    of the pick. It calls no listener.
  - A frame sends a `hover` event only when the pointer moves over it.
- **Problem:** `watchPick` changes the `picksElements` input of the hover and
  tells no listener. So an element pick that a host starts while the pointer
  rests on a frame shows its outline only after the next pointer move. The
  check of review round 2 of the branch above found this by reading the code,
  and nobody ran it.
- **Impact if no action:** After a pick starts under a resting pointer, the
  reader sees no outline until the pointer moves, against the rule of the
  section "Element Pick". The harm is small, because the first move shows it.
- **Root question:** How does the outline of an element pick find its target
  when the pick starts while the pointer rests on a frame?
- **Options:**
  - **A.** Let `watchPick` call `this.publish()` after it sets the pick. The
    listeners of `registry.elements`, the hover reader among them, then hear
    the start. The stop function of `watchPick` stays as it is: it runs in
    the release of the pick, just before `inspection.release(claim)` tells
    the hover reader. How and when a pick ends do not change. Add a viewer
    case: an element pick that starts under a resting hover shows the element
    outline with no new `hover` event. Cost: each listener of
    `registry.elements` runs once more at each pick start. Effort: Small.
  - **B.** Hold the frames of an element pick in the claim of
    `ShellInspectionController` (`frame_inspection_controller.ts`), and let
    `picksElements` read the claim. The pick sets its frames on the claim
    when it starts, and the inspection tells its listeners. Cost: the claim
    type, the readers of `picksElements`, and the start of the pick change.
    The end of a pick stays as it is. Effort: Medium.
- **Left out:**
  - A `hover` event that the frame sends when its pick starts: A is better
    on every point. It changes the frame messages of
    `docs/protocol/mokly-frame-elements.md` for a defect of the viewer.
  - A hover reader that listens to `onPickStart`: A is better on every
    point. The host events live in `packages/viewer/src/viewer`, and the
    shell's reader then depends on the host bridge.
  - A change of how or when a pick ends: it fails the goal, which is only the
    start of the outline.
- **Wider fix:** None. Each other input of the hover rule already tells the
  hover reader when it changes, so A ends the only case, and its test guards
  it.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/page-changes-escape-element-pick-start.md`: the same
    code. Its option D calls `watchPick` when the activation begins, before
    the frames pick. With A, the outline would then show before the frames
    pick. So the second fix to land must keep `picksElements` false, or not
    publish, until `onPickStart`. Neither item waits for the other.
  - `packages/viewer/src/viewer/host_bridge_element_restart.ts`: the same
    pick. Cal, the maintainer who answers the decisions of
    [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md), chose option B of item 185 on 2026-12-08,
    and Milestone 33 of that plan built it on the same day. `restartFramePick`
    starts a frame's element pick again after a ready usage update, and the
    watch that `watchPick` set keeps that frame. A fix here must keep the
    outline right after that restart too.
  - `plans/follow-ups/hover-reader-repeats-box-core.md`: the same reader. Its
    options C and D move the listeners of the hover reader
    (`canvas_hover_reader.ts:69-87`) into `FrameBoxReader`, so the start
    trigger of A moves with them. Neither item waits for the other.
  - `plans/follow-ups/escape-under-host-highlight-untested.md`: the same
    code. Both items name the pick branch of `canvas_hover.ts:82-87`. Its
    option B moves that branch onto a typed record of each claim kind, and B
    here moves the pick's frames into the claim. Neither item waits for the
    other.
  - `plans/follow-ups/decisions-with-several-rejected-alternatives.md`: a weak
    link. Its option A rewrites the decision at
    `docs/protocol/mokly-viewer-element-host-features.md:68-73`, which this
    item cites as the rule. Neither item waits for the other.
  - `plans/follow-ups/hover-target-cache-lists-its-inputs.md`: the same code.
    The pick is one value of the hover's target cache, and a memo of the
    rule's argument adds no trigger, so it does not fix this item. Neither
    item waits for the other.
- **Recommendation:** A. One call tells each listener at the start of the
  pick, and the end of the pick does not change.
- **Action:** fix after merge, apply A, because the bug is Low and Rare, and
  the branch that found it had no review round left for a source change.
- **Done when:** An element pick that starts while the pointer rests on a frame draws its hover outline at once, and the status line of `docs/protocol/mokly-viewer-element-host-features.md` no longer names the outline that waits for a pointer move.
