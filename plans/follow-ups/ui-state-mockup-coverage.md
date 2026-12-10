# Check that each shipped state has a mockup

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-17, from branch `calummoore/preview-cannot-be-loaded-fov6`, the blocked wider fix of review finding 2.
- **Location:** `packages/ui/src/preview-state/preview-state.tsx` and `docs/design/specs`.
- **Reason:** The remaining option changes how the mockups of shipped states are built.

- **Source:** Review.
- **Category:** Mockup.
- **Terms:**
  - **Stage failure:** the shipped state "This screen could not be shown", drawn by `StageFailure` in `packages/ui/src/preview-state/preview-state.tsx` when an entry's details fail to load.
  - **Design catalogue:** the mockups of Mokly's own screens under `docs/design/specs`.
- **Background:**
  - When the review found this problem, `design/browse/appearance/status/error` was the only mockup that showed the stage failure.
  - A branch replaced that screen with another failure state by mistake. The review found it, and the branch restored the screen.
- **Problem:** No check notices when a change removes the only mockup of a shipped state.
- **Impact if no action:** A later change can delete the depiction of a shipped state, and only a review can catch it.
- **Root question:** How does the repository notice that a shipped state lost its only mockup?
- **Options:**
  - **A.** Change nothing. Rely on review. Effort: Small.
  - **C.** Build each design screen of a shipped state from the shipped component, not from copied text, so that a removal shows in the component's consumers. Effort: Medium.
- **Left out:** Option B proposed a design catalogue test for each state component. The design test suite was removed.
- **Wider fix:** C makes the mockups visible as component consumers.
- **Previous examples:** None found.
- **Related:**
  - [`design-catalogue-rule-checks.md` at commit `b28ac2068`](https://github.com/mokly-ai/mokly/blob/b28ac206832343ee7653a95305dadc935c80862b/plans/follow-ups/design-catalogue-rule-checks.md), deleted on 2026-12-07, proposed checks over the whole catalogue. Cal chose one Layers mark check on 2026-12-06.
  - `design-catalogue-test-at-line-cap.md` tracked room for checks such as B. It closed when the design tests were removed.
- **Recommendation:** C. It also stops copy drift, and it needs no new gate.
- **Action:** ask the user, because C changes how every state mockup is built.
