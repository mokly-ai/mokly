# An active pick or highlight measures twice

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from `calummoore/page-unresponsive-3p0k`, a finding check of review round 2.
- **Location:** `packages/frame/src/probe/runtime.ts:113`, `packages/frame/src/probe/runtime.ts:247`, `packages/viewer/src/viewer/host_bridge_events.ts:93-97`
- **Reason:** One option breaks the rule that a frame error ends an active pick, and the other changes the wire protocol rule that a `list` measures again.

- **Terms:**
  - **Probe tick:** the animation-frame callback in `runtime.ts` that runs after a geometry event or a pointer move.
  - **Geometry event:** a change that the probe watches, such as a scroll, a resize, a document mutation, or a font load.
  - **List:** one `list` request, which measures the boxes of every component instance in a page.
  - **Pick:** the mode where a click selects an instance. The Browse "Highlight components" switch (`docs/protocol/mokly-component-explorer.md:155`) puts the probe in pick mode (`packages/viewer/src/shell/workspace_inspection_runtime.ts:143`).
- **Background:**
  - While a pick or a highlight is active, the tick measures the page after each geometry event to find errors (`runtime.ts:113`). A failed measurement sends a frame `error`, and the viewer ends the pick with the reason "error" (`host_bridge_events.ts:93-97`) and turns the switch off.
  - The viewer then sends `list` for each frame that a layer needs (`packages/viewer/src/shell/frame_geometry.ts:109-121`), and `list` measures again (`runtime.ts:247`).
- **Problem:** Each geometry change runs two full measurements. On 2026-12-01, one desktop list of the published Conductive marketing page, with 895 instances, took 171 to 227 ms in headless Chrome.
- **Impact if no action:** Scrolling with Highlight components on costs twice the measurement time on large pages.
- **Root question:** How does an active pick find measurement errors without measuring twice for each change?
- **Options:**
  - **A.** Drop the tick measurement. A failed viewer `list` reaches only `onError` (`packages/viewer/src/viewer/inspection_layer.tsx:104-127`), so the viewer would also need to end the pick on a failed list, or the pick stays open after the probe has turned it off. `docs/protocol/mokly-viewer-selection.md:124-126` says errors end an active pick. Effort: Medium.
  - **B.** Keep the tick measurement, and let the next `list` return the kept result when no geometry event came between them. This changes the rule in `docs/protocol/mokly-frame-probe-wire.md:113-118` that a `list` ends the reuse, so a `list` after a style change that sends no geometry event returns old boxes. Effort: Medium.
- **Left out:** Measuring only on pointer events misses errors while the pointer is still.
- **Wider fix:** None, because this is one duplicate.
- **Previous examples:** The pull request of `calummoore/page-unresponsive-3p0k` stopped hover from measuring the page on every animation frame.
- **Related:**
  - `plans/follow-ups/probe-error-withholds-geometry.md`: line 113 is in the `try` block whose `catch` that item changes.
  - `plans/follow-ups/viewer-hover-keeps-instance-after-error.md`: both change how frame errors reach the host.
- **Recommendation:** A. It keeps the wire rule and moves error handling to the one list that the viewer already makes, if the viewer ends the pick on a failed list.
- **Action:** ask the user, because A changes how a requirement on ending picks is met and B changes a wire protocol rule.
