# Selection rules skip frames that leave the canvas

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`: a problem outside the
  scope that the check of finding 17 of its second review found.
- **Location:** `docs/protocol/mokly-viewer-selection-presentation.md:84-90`
  (section "Selected Instance") and
  `docs/protocol/mokly-viewer-element-selection.md:139-144` (section
  "Selected Element"), the rules that clear a selection; and the product in
  `packages/viewer/src/shell/canvas_selection.ts:153-154` (in `reconciled`) and
  `packages/viewer/src/shell/canvas_compact.ts:101-109`.
- **Reason:** The gap is older than the branch that found it, and stating the
  rule adds a requirement that the user reviews.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Canvas selection:** the frame, the component instance, or the element
    that the reader selected on the viewer's canvas.
  - **Frames filter:** the section of the right panel that turns the frames
    of each viewport and scheme on and off. The shipped viewer draws it in
    Inspect (`packages/viewer/src/shell/inspect_frames.tsx:113`), and the
    Canvas mockups draw it in Browse.
  - **Frame picker:** the native select named `Frame` on a phone, which shows
    one frame of the entry at a time.
- **Background:**
  - The canvas selection presentation clears a selected instance when its
    frame is replaced, and when the instance leaves its frame's ready usage.
    On a variant set, each of these two clears leaves the instance's frame
    selected (`docs/protocol/mokly-viewer-selection-presentation.md:84-90`).
  - The element selection page clears an element selection when its frame is
    replaced, when its frame's usage stops being ready, when the frame's map
    is not available, and when a runtime check of its frame fails
    (`docs/protocol/mokly-viewer-element-selection.md:139-144`). Under Cal's
    answer E of 2026-12-04 to
    [the item `control-preview-map-has-no-address.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/control-preview-map-has-no-address.md),
    which Milestone 7 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) built, the frame's map
    is the map of a saved view's document key, or the map at a control
    preview's path under its render id. Milestone 25 of
    [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-25-rust-core-answers-of-2026-12-04) adds that definition to the section "Reads"
    of `docs/protocol/mokly-element-map.md`.
  - In the product, the reducer of the canvas selection clears a selection
    whose frame no longer shows
    (`packages/viewer/src/shell/canvas_selection.ts:153-154` (in `reconciled`)). A frame stops
    showing when the Frames filter hides it, or when a phone pick shows
    another frame alone (`pickedAlone`,
    `packages/viewer/src/shell/canvas_compact.ts:101-109`).
  - On a variant set, a phone pick selects the picked frame instead
    (`packages/viewer/src/shell/workspace_picks.ts:48-61`). So a phone pick
    clears only a screen's selection.
- **Problem:** Neither page lists a frame that leaves the canvas among the
  causes that clear a selection, although the product clears it.
- **Impact if no action:** A reader of the protocol pages cannot predict that
  a Frames filter change or a phone pick on a screen drops the selection. A
  mockup or a later change can keep the selection of a hidden frame, as the
  phone mockups of the Layers sheet did until the second review of
  2026-12-03.
- **Root question:** What happens to a selection when its frame leaves the
  canvas?
- **Options:**
  - **A.** State the product's rule on both pages: a selection clears when its
    frame no longer shows, after a Frames filter change or after a phone pick
    of another frame of a screen. It adds a requirement for the current
    behaviour. Effort: Small.
  - **B.** Keep the selection while its frame is hidden, and show it again
    when the frame comes back. It changes the product's selection state, and
    the pill and the panel then need a rule for a hidden selection. Effort:
    Medium.
- **Left out:** Change nothing, because the pages then stay silent on a
  behaviour at the boundary. Only two real approaches exist, because a
  selection either clears or stays.
- **Wider fix:** None, because the `documentation` skill already makes each
  change keep the protocol docs aligned with the behaviour that it builds.
  This gap is older than the change that found it.
- **Previous examples:** The phone mockups of the Layers sheet kept the
  selection of a hidden frame after a pick, until commit `d871af327`, the
  second fix round of the branch, drew a cleared copy.
- **Related:**
  - [phone-frame-pick-keeps-old-panel.md](phone-frame-pick-keeps-old-panel.md)
    draws the cleared panel in the mockups, and its fix follows the rule that
    A states.
  - `variant-set-replacement-keeps-frame-selected.md`: the same lines and the
    same reducer. That item was deleted on 2026-12-04, because the pages now
    state its rule: on a variant set, a replacement or an instance that
    leaves the ready usage clears the instance and keeps its frame selected
    (`docs/protocol/mokly-viewer-selection-presentation.md:84-90`). A here
    adds its rule to the same paragraphs, beside that rule.
  - [The item `control-preview-map-has-no-address.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/control-preview-map-has-no-address.md):
    the same rule text. Cal chose option E there, with the path of its
    option A, on 2026-12-04, so the paragraph that clears an element
    selection names the frame's map. Milestone 7 of
    [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) built E and deleted that item. This item
    adds a rule to that paragraph. Neither answer depends on the other.
  - [`layers-instance-copies-selection.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-instance-copies-selection.md),
    deleted on 2026-12-08: the same reducer. That item asked whether a
    selection in Inspect points at the instance or at one copy, when one
    instance renders in several places. Cal chose its option D on 2026-12-04,
    and the canvas selection now keeps the chosen copy of an instance beside
    its key. The selection of `packages/viewer/src/shell/canvas_selection.ts`
    holds that copy. The clear that A here states also clears that copy.
    Neither answer depends on the other.
- **Recommendation:** A. It states what the product already does, so that the
  pages, the product, and the mockups agree.
- **Action:** ask the user, because A adds a requirement for a behaviour at
  the boundary that no protocol page states.
