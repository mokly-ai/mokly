# No sweep proves that Canvas page links take their clicks

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`, review round 2, finding 18. This item is the blocked wider fix of that finding.
- **Location:** `tests/browser/component_design_cases.ts:60-75`, the Canvas
  sweep that opens every Canvas artboard by folder, and
  `tests/browser/design_portable_cases.ts:55`, the portable link journey.
- **Reason:** The wider fix adds a test for a whole class of defect, and the
  user approves each such test.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Canvas artboard:** a static drawing of one state of the Mokly viewer,
    under `design/canvas/` in the example catalogue.
  - **Live page link:** a link inside a frame of a Browse artboard that opens
    another artboard, as the page's own link does in the product.
  - **Overlay:** a part that the artboard draws over a frame, such as the
    pointer, the highlight mask, or the layer of highlight labels.
- **Background:**
  - On Browse, a click on the page follows the page's links. The highlight
    and the pointer only draw over the frame. Their stylesheets set
    `pointer-events: none`, in `examples/basic/design-preview.css:67` and
    `examples/basic/design-library/canvas/pointer.css:8`.
  - A highlight label takes the clicks over its own area, also where it
    covers a page link (design call of 2026-12-03 in the section "Highlight
    components" of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md)).
  - The fix of finding 18 added one click through the highlight and the
    pointer: View details on `design/canvas/browse/highlight`, in the
    portable link journey.
- **Problem:** Only that one link proves that a click reaches a page link
  through the overlays. A new overlay on another Browse artboard can take the
  clicks of its links, and every test still passes, because each link case
  checks the link's address, not the element under the click.
- **Impact if no action:** A reader of the design catalogue can find a link
  that does nothing, until someone clicks it by hand.
- **Root question:** How do the tests prove that every live page link of a
  Browse artboard takes the click at its own place?
- **Options:**
  - **A.** Change nothing more. The click of finding 18 guards the overlays
    of `browse/highlight`, and the overlays share their stylesheets. Effort:
    Small.
  - **B.** In the Canvas sweep, for each visible live page link that no
    highlight label covers, check that `document.elementFromPoint` at the
    link's centre returns the link or a node inside it. It is a test for the
    class, so it needs the user. Effort: Medium.
- **Left out:** A check of the overlay stylesheets' text: it checks one rule,
  not the click, so an overlay with a new class passes it. Fewer than three
  approaches are real, because the choice is between the one direct click
  and a sweep of every link.
- **Wider fix:** B. It covers every live page link of every Browse artboard
  in the sweep that already opens each artboard.
- **Previous examples:** None found.
- **Related:**
  - [row-link-press-sweep.md](row-link-press-sweep.md): the same kind of
    sweep, with `document.elementFromPoint`, for the row links of the cloud
    drawings. One answer can settle both.
  - [`design-catalogue-rule-checks.md` at commit `b28ac2068`](https://github.com/mokly-ai/mokly/blob/b28ac206832343ee7653a95305dadc935c80862b/plans/follow-ups/design-catalogue-rule-checks.md),
    deleted on 2026-12-07: the same kind of fix. That item asked which rules
    of the design mockups get one check over every artboard, and B here is
    such a check for the live page links of Browse. Cal chose its option B on
    2026-12-06, one check of the Layers mark over every Inspect copy, and his
    approval covers only that check. So B here still waits for the user's
    approval of a test for the class. Neither answer depends on the other.
  - [the item `nested-highlight-tags-overlap.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/nested-highlight-tags-overlap.md):
    the same label places. Milestone 19 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-19-the-layers-tree)
    built Cal's answer C of 2026-12-04 to that item on 2026-12-09 and deleted
    the item. B here checks each visible page link that no highlight label
    covers, and the label places of that answer now decide which links stay
    uncovered. Both items rest on
    the design call of 2026-12-03 that a highlight label takes the clicks
    over its own area.
- **Recommendation:** B. A sweep in the existing loop checks each link at its
  own place, so a new overlay cannot take a link's clicks without notice.
- **Action:** ask the user, because B adds a test for a whole class of
  defect, and the user approves each such test.
