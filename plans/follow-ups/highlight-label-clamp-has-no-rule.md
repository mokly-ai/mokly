# The highlight label clamp has no rule

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix in this branch.
- **Added:** 2026-12-04, from the branch
  `calummoore/element-inspection-mockups-m26-5o23`: item 2 of the second
  round of the docs implementor of Milestone 26 of
  `plans/element-inspection.md`, which the fresh check of the follow-up
  items found.
- **Location:** `packages/viewer/src/shell/workspace_inspection_labels.tsx:79`,
  the clamp of the shell's label overlay;
  `packages/viewer/src/viewer/inspection_label_position.ts:21`, the clamp of
  the viewer's inspection layer, in `inspectionLabelPosition`, which places
  its instance labels and the element labels of `highlightElements` in
  `packages/viewer/src/viewer/inspection_element_highlight.tsx:105-107`; and
  `docs/protocol/mokly-component-workspace-design.md`, the label rule of the
  section "Frames Filter And Highlighting", which states option B.
- **Reason:** The work waits for Milestone 19 of `plans/element-inspection.md`,
  which builds option B before that plan's branch merges into `main`.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Highlight components:** a switch that dims each shown frame and
    outlines and labels the frame's registered components. The shipped
    viewer holds it in Inspect's Frames section
    (`packages/viewer/src/shell/inspect_frames.tsx:90`), and
    `plans/element-inspection.md` moves it to the Browse tab.
  - **Highlight label:** the rounded chip that names a highlighted instance,
    such as `Action · primary`. It is 19px high, and it stands 22px above
    the top of its instance's first box, at the box's left edge.
  - **Label layer:** the overlay that draws the highlight labels. The
    shell's overlay is fixed to the window, so its top edge is the window's
    top. The viewer's inspection layer fills the viewer's root, so its top
    edge is the root's top. The top bar covers both edges.
  - **Clamp:** the `Math.max(0, …)` that keeps a label's top at or below the
    top edge of its label layer.
- **Background:**
  - The shell's overlay takes the top of the instance's first box in window
    coordinates, less 22px, and clamps it:
    `top: Math.max(0, top - 22)` (`workspace_inspection_labels.tsx:79` under
    `packages/viewer/src/shell`). It also clamps the left edge with
    `left: Math.max(0, left)` at line 74, and it draws no label for a box
    outside the frame's visible part, at lines 60-66.
  - The viewer's inspection layer takes the same top from the layer's own
    top-left corner, and clamps it:
    `top: Math.max(0, top - origin.top - 22)`
    (`inspection_label_position.ts:21` under `packages/viewer/src/viewer`).
    It has no left clamp and no visibility test. The function
    `inspectionLabelPosition` holds the clamp. The layer places its instance
    labels and the element labels of `highlightElements` with that function,
    at `inspection_layer.tsx:242` and `inspection_element_highlight.tsx:107`
    under the same directory.
  - The labels of `highlightElements` use the same placement function as
    the instance labels, `inspectionLabelPosition` in
    `packages/viewer/src/viewer/inspection_label_position.ts`. A design call
    of 2026-12-05 of the orchestrator of Milestone 7 of
    `plans/element-inspection.md` therefore makes the rule of this item
    cover element labels too. So under B, which Cal chose, the element
    labels lose the clamp with the instance labels. Reason: element labels
    look like instance labels and share one function, so one rule keeps
    them the same. Element labels outside the scope of this item were
    rejected.
  - `origin/main` ships both clamp lines.
  - A clamped label stands at y 0 to 19 of its layer. It covers the top of
    its own box when the box's top edge lies less than 19px below the
    layer's top edge, or above it, up to the label's full 19px height.
    Between 19px and 22px, the label only loses part of its 3px gap.
  - The top bar covers the edge where the clamp acts. In the standalone
    shell, the 48px top bar comes first in a page that does not scroll, and
    it draws over the label layers (`packages/ui/src/top-bar/top-bar.css:12-19`
    with `z-index: 11`, against `z-index: 5` for the window layer in
    `packages/ui/src/highlight-label/highlight-label.tsx:23-32`). In the
    embedded layout, the 48px top host comes first, and the label layers lie
    under the top bar (`packages/ui/src/embedded-layout/embedded-layout.css:27-35`
    and `:89-100`). So the reader sees a clamped label only in one case: the
    shell's window layer inside an embedded viewer whose host page scrolls
    the top bar out of the window.
  - The workspace design says: "Highlight labels are separate rounded chips
    with a small gap above an intact rounded outline." It also says: "The
    chip must not overlap the outline's corner or obscure the component"
    (`docs/protocol/mokly-component-workspace-design.md`, section "Frames
    Filter And Highlighting"). In that one case, the clamp breaks this rule.
  - A design call of 2026-12-04 in `plans/element-inspection.md` settles
    option C of `plans/follow-ups/nested-highlight-tags-overlap.md`. It moves
    a label 3px below the smallest rectangle that holds the boxes of its
    instance, when the label's place above would overlap a box of another
    highlighted instance in the same frame. For an instance with copies,
    the pages use the boxes of the copy that the label marks, the copy
    whose box places it. It says that the dimmed page, the frame's edges,
    and the selection's tags never move a label. It does not name the top
    edge of a label layer. The section "Frames Filter And Highlighting" of
    `docs/protocol/mokly-component-workspace-design.md` states it.
  - Under a design call of 2026-12-02 in the same plan, a highlight label in
    the Browse tab is a control: it selects its component and selects
    Inspect.
  - Milestone 19 of `plans/element-inspection.md`, which builds the Layers
    tree and the nested depth of the highlight, rewrites the label code at
    both lines for option C of the item on nested tags. Milestone 27 of the
    same plan, its documentation milestone, rewrote the label rule of the
    workspace design for that option on 2026-12-04, so option A here also
    changes that rule.
- **Problem:** Before Cal's answer of 2026-12-04, no rule stated where a
  label stands when its place lies above the top edge of its label layer.
  The shipped clamp then holds the label over the top of its own box. The
  top bar hides this in the standalone shell and in the embedded layout, but
  in an embedded viewer whose host page scrolls the top bar away, the label
  obscures its component. The label rule now states option B, and the viewer
  still ships the clamp.
- **Impact if no action:** If Milestone 19 keeps the clamp, the viewer breaks
  the label rule: in an embedded viewer whose host page scrolls the top bar
  away, a clamped label obscures its component.
- **Root question:** Where does a highlight label stand when its place above
  its box lies beyond the top edge of its label layer?
- **Options:**
  - **A.** Keep the clamp, and state it as the edge case of the label rule: a
    label whose place lies above the top edge of its label layer stays at
    that edge, over its box, while the reader pans. It keeps the shipped
    behaviour. Where the top bar covers that edge, the reader sees no
    change. In an embedded viewer whose host page scrolls the top bar away,
    the label stays in view as a control, for example a label that selects
    its component in Browse. It adds an exception to the workspace design's
    label rule. Effort: Small.
  - **B.** Remove the clamp. The label leaves the view with its box's top
    edge until the reader pans. A tall component whose top is above the view
    then shows no label, as it already shows none where the top bar covers
    the clamped label. It changes shipped behaviour only where the top bar
    does not cover the edge. Effort: Small.
  - **C.** Move such a label below its instance by the move rule. Labels then
    move while the reader pans, and below can be out of view too. It changes
    shipped behaviour, and each label layer needs the edge of the view in
    its move test. Effort: Medium.
- **Left out:**
  - A label that stops at the top edge of its frame instead, because the
    design call on the move says that the frame's edges never move a label.
  - A label that hides while its place lies beyond the edge, because the
    reader then sees the same as under B.
- **Wider fix:** None among the options, because none of them shares the
  placement code of the two label layers. The layers already differ at
  other edges: only the shell's overlay clamps the left edge and skips a box
  outside the frame's visible part. One placement function for both label
  layers would stop that drift, but each option of this item sets only where
  a label stands at the top edge, so none of them offers it.
- **Previous examples:** None found.
- **Related:**
  - [nested-highlight-tags-overlap.md](nested-highlight-tags-overlap.md): the
    same lines. Milestone 19 rewrites `workspace_inspection_labels.tsx:79`
    and `inspection_label_position.ts:21` for that item's option C, and under B
    here, which Cal chose on 2026-12-04, the rewrite drops the clamp.
  - [viewer-label-click-shares-boxes.md](viewer-label-click-shares-boxes.md):
    the same code, `inspectionLabels` in
    `packages/viewer/src/viewer/inspection_layer.tsx`. That item copies the
    boxes that a label click passes, at line 236. This item sets the clamp in
    `inspectionLabelPosition`, which `inspectionLabels` calls at line 242.
    The two changes touch other lines.
  - [highlight-label-drops-off-stage-copy.md](highlight-label-drops-off-stage-copy.md):
    the same lines. Both items cite `workspace_inspection_labels.tsx:62-68`,
    where the shell's overlay draws no label when the first box of a key
    lies outside the shown part of the frame. Its option A makes both label
    builders take the first box of the key that lies in that part. So the
    box that places a label can change, and with it the label's place,
    which no clamp holds under B here, which Cal chose on 2026-12-04. The
    viewer's inspection layer then skips such a box too. Neither answer
    depends on the other.
- **Recommendation:** B, which Cal chose on 2026-12-04, because it keeps one
  label rule with no exception. The top bar already covers a clamped label
  in the standalone shell and in the embedded layout, so the reader sees no
  change there. In the one case where the clamp shows, an embedded viewer
  whose host page scrolls the top bar away, the clamped label covers its own
  component, which the workspace design forbids. The orchestrator of
  Milestone 26, the mockup milestone of `plans/element-inspection.md`, first
  recommended A, because A keeps a shipped control in view. The fresh check
  of this item then found that the top bar covers the clamped label in both
  layouts, so A keeps the control in view only in that one case.
- **Action:** fix now, apply B, because Cal chose B on 2026-12-04, and so
  approved the change of shipped behaviour where the top bar does not cover
  the edge. Milestone 27 of `plans/element-inspection.md` stated it in the
  label rule of the section "Frames Filter And Highlighting" of
  `docs/protocol/mokly-component-workspace-design.md`, with a status line
  that links the milestone that builds it. Milestone 19 removes the clamp of
  both label layers and deletes this item.
