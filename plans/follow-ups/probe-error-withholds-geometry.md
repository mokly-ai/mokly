# A failed probe tick withholds the geometry event

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from `calummoore/page-unresponsive-3p0k`, a finding check of review round 2.
- **Location:** `packages/frame/src/probe/runtime.ts:111-118`
- **Reason:** The `catch` that holds back `geometry` predates #634, and changing it changes when the host lists again.

- **Terms:**
  - **Probe tick:** the animation-frame callback in `runtime.ts`. It reads the pointer hit, or measures when a pick or highlight is active, then sends `geometry` when the page changed, then sends the hover.
  - **Geometry event:** a change that the probe watches, such as a scroll, a resize, or a document mutation. It sets `dirty`, and the tick sends `geometry`.
  - **Box model readout:** the viewer's display of one instance's margins and padding, which moves on `geometry` (`packages/viewer/src/shell/instance_box_model.ts:126`).
- **Background:** A measurement fails with `limit` when one instance has more than 64 boxes or one list has more than 8,192 (`packages/frame/src/probe/inspection.ts:30`). The kept failed result stays until the next geometry event, `list`, or `highlight`. A pointer exit reads no measurement, so it cannot fail.
- **Problem:** When the hit test or the active measurement at `runtime.ts:112-113` throws, the `catch` sends the error and returns before `geometry`. `dirty` stays set, but no new tick runs until another event schedules one, so after a scroll over a failing page the host can miss `geometry`.
- **Impact if no action:** The box model readout and other host overlays that follow `geometry` can stay in their old place after a scroll over a failing page.
- **Root question:** How does a failed measurement leave the other events of its frame intact?
- **Options:**
  - **A.** In the `catch`, send the error and go on, so `geometry` still goes out. The viewer may then list once more per change on a failing page, and that list fails the same way. Removing the early `return` changes the probe size by only a few bytes. Check that the result fits the 13,312-byte cap with `packages/frame/tests/probe_budget.test.ts`. Effort: Small.
  - **B.** Send `geometry` before the hit test. The order of `geometry` and hover in one frame stays as the wire protocol says, but `geometry` then goes out before the error of the same frame. Effort: Small.
- **Left out:** Only two approaches are real, because `geometry` must go out either before or after the failing call.
- **Wider fix:** A. No failure of one event can drop another.
- **Previous examples:** The pull request of `calummoore/page-unresponsive-3p0k` stopped a kept error from dropping the null hover of a pointer exit.
- **Related:**
  - `plans/follow-ups/viewer-hover-keeps-instance-after-error.md`: the same failing tick.
  - `plans/follow-ups/probe-highlight-double-measurement.md`: it changes the same `try` block.
  - [probe-clip-reads-every-ancestor.md](./probe-clip-reads-every-ancestor.md): it also needs probe bytes under the same cap.
  - [probe-nested-range-candidate-search.md](./probe-nested-range-candidate-search.md): it also needs probe bytes under the same cap.
  - [frame-probe-trusts-any-framing-origin.md](./frame-probe-trusts-any-framing-origin.md): a weak link. Its option C also needs probe bytes under the same cap.
- **Recommendation:** A. It keeps the error before `geometry`, as hosts see it today, and still sends `geometry`, where B reorders the events.
- **Action:** fix after merge, apply A, because #634, the change that found it, did not change the `catch`.
