# Viewer doc places the frame failure note below the frame

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-27, from the review of branch `calummoore/preview-loading-issue-lcbo` (outside the scope).
- **Location:** `docs/protocol/mokly-viewer.md:94-95` and `packages/ui/src/canvas-frame/canvas-frame.css:295`.
- **Reason:** The protocol and the product differ only in where one failure line stands, and no gate or other work depends on that place.
- **Category:** Docs or spec.

- **Background:** When a preview frame fails to load, the viewer shows a status line with Try again.
- **Problem:** The viewer protocol says the line shows below the frame. The canvas stylesheet centres it inside the frame, over the document.
- **Impact if no action:** A reader of the protocol expects a layout that the product does not have.
- **Root question:** Where does the failure line of a frame stand?
- **Options:**
  - **A.** Change the protocol sentence to say the line stands centred over the frame. Effort: Small.
  - **B.** Move the line below the frame in the stylesheet and the mockups. Effort: Medium.
- **Left out:** None.
- **Wider fix:** None: no check can verify the claims of a protocol doc.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/hidden-labels-copy-clipping-rule.md`: the same
  `packages/ui/src/canvas-frame/canvas-frame.css`. Its option C deletes the
  rule `.mbk-canvas-frame-step-word` at lines 162-169, which moves line 295
  that **Location** cites. Update that pointer after the change. They do not
  conflict.
  - [detail-position-error-not-exported.md](./detail-position-error-not-exported.md): a weak link, the same page at other lines. Option A of that item adds the name `DetailPositionError` to `docs/protocol/mokly-viewer.md`. Each edit here or there can take some of the free lines below the 250-line cap of the page. The branch that lands second checks the cap. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): it records older text problems of this item, in lines that the branch of its **Added** line did not change. Neither item waits for the other.
  - [frame-record-lacks-mount-rejection-code.md](./frame-record-lacks-mount-rejection-code.md): a weak link, the same rule. A here rewrites lines 95-96 of the frame failure rule at `docs/protocol/mokly-viewer.md:94-101`, and option D there states a new rule beside it. The page has 243 of its 250 lines, so both edits use the same few free lines. Neither item waits for the other.
- **Recommendation:** A. The centred line is the shipped design.
- **Action:** decide after merge, because option A changes the requirement "below the frame" of `docs/protocol/mokly-viewer.md:95`, which the user merged, and no user decision for that change is recorded.
