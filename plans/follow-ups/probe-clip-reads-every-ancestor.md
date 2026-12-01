# Probe clipping reads every ancestor rectangle

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from `calummoore/page-unresponsive-3p0k`, a finding check of review round 1.
- **Location:** `packages/frame/src/probe/clipping.ts:60`, `packages/frame/src/probe/clipping.ts:76`, `packages/frame/src/probe/geometry.ts:57`, `packages/viewer/src/shell/component_geometry.ts:13`
- **Reason:** Every option needs probe bytes, the probe has 3 free bytes under its cap, and the cap is a protocol rule.

- **Terms:**
  - **Frame probe:** the script in each published page, built from `packages/frame/src/probe/index.ts`. `docs/protocol/mokly-frame-probe.md:93` caps it at 12,288 bytes, and it was 12,285 bytes on 2026-12-01.
  - **List:** one `list` request, which measures the boxes of every component instance in a page.
  - **`clipNode`:** the function in `packages/frame/src/probe/clipping.ts` that clips one node's box to the overflow and `contain` of its ancestors. The probe and `visibleFrameBox` in `packages/viewer/src/shell/component_geometry.ts` use it.
- **Background:**
  - The probe calls `clipNode` once per node per list, and only for a node with a rectangle in the viewport (`geometry.ts:51-63`).
  - `clipNode` walks every ancestor up to the root and reads its computed style (`clipping.ts:69`). A hidden or zero-opacity ancestor empties the clip and ends the walk (`clipping.ts:70-73`).
  - For each other ancestor that a fixed-position descendant does not escape, it calls `getBoundingClientRect()` (`clipping.ts:76`) before it checks the overflow (`clipping.ts:77-86`).
- **Problem:** `clipping.ts:76` reads the rectangle of an ancestor also when that ancestor clips on neither axis. A node at depth 30 costs up to 30 rectangle reads, and the walk repeats for each sibling node.
- **Impact if no action:** Each list repeats layout reads in proportion to the depth of the measured nodes.
- **Root question:** How can one list read each ancestor's layout only when the clip needs it?
- **Options:**
  - **A.** Read an ancestor's rectangle only when it clips on an axis. The output does not change. Style reads stay, so this removes at most about half of the reads. It needs a few probe bytes. Effort: Small.
  - **B.** Keep a per-list memo of each ancestor's clip, keyed by the element and whether a fixed-position descendant escapes it. `clipNode` then needs a new optional parameter or a probe-only wrapper, because the viewer also calls it. It needs more probe bytes than A. Effort: Medium.
- **Left out:** A cache that lives across lists needs its own invalidation. Only two approaches are real, because the reads happen in one function and either it skips them or it remembers them.
- **Wider fix:** B. Every ancestor read of one list goes through one memo.
- **Previous examples:** The pull request of `calummoore/page-unresponsive-3p0k` already made the probe clip each node once per list and skip nodes outside the viewport.
- **Related:**
  - `plans/follow-ups/probe-nested-range-candidate-search.md`: the same cost of one list, and the same `geometry` closure that would hold B's memo.
  - `plans/follow-ups/canvas-touch-pinch-over-frames.md`: also needs probe bytes.
- **Recommendation:** B. It removes both kinds of repeated read, where A keeps every style read. Run `npm run test:browser -- tests/browser/frame_clipping.spec.ts` and the viewer tests of `component_geometry.ts`, and check the size with `packages/frame/tests/probe_budget.test.ts`.
- **Action:** ask the user, because both options need more than the 3 free probe bytes, and raising the probe cap changes a protocol rule.
