# Probe clipping reads every ancestor rectangle

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from `calummoore/page-unresponsive-3p0k`, a finding check of review round 1.
- **Location:** `packages/frame/src/probe/clipping.ts:60`, `packages/frame/src/probe/clipping.ts:76`, `packages/frame/src/probe/geometry.ts:57`, `packages/viewer/src/shell/component_geometry.ts:13`
- **Reason:** Each option needs probe bytes, and only a count at the time of the fix shows whether B fits under the cap.

- **Terms:**
  - **Frame probe:** the script in each published page, built from `packages/frame/src/probe/index.ts`.
  - **List:** one `list` request, which measures the boxes of every component instance in a page.
  - **`clipNode`:** the function in `packages/frame/src/probe/clipping.ts` that clips one node's box to the overflow and `contain` of its ancestors. The probe and `visibleFrameBox` in `packages/viewer/src/shell/component_geometry.ts` use it.
- **Background:**
  - The probe calls `clipNode` once per node per list, and only for a node with a rectangle in the viewport (`geometry.ts:51-63`).
  - `clipNode` walks every ancestor up to the root and reads its computed style (`clipping.ts:69`). A hidden or zero-opacity ancestor empties the clip and ends the walk (`clipping.ts:70-73`).
  - For each other ancestor that a fixed-position descendant does not escape, it calls `getBoundingClientRect()` (`clipping.ts:76`) before it checks the overflow (`clipping.ts:77-86`).
  - `docs/protocol/mokly-frame-probe.md:94` caps the frame probe at 13,312 bytes. A higher cap changes that protocol rule, so it needs the user. On 2026-12-01, #633 cut the probe from 12,285 to 12,251 bytes. That left 37 bytes under the 12,288-byte cap at the time. The contract fixture `crates/mkc-mokly-contract/fixtures/inventory.json` at `b267fde0e` records that size. The active frame change in #642 built a 12,580-byte probe on 2026-12-01. That left 732 bytes under the 13,312-byte cap.
- **Problem:** `clipping.ts:76` reads the rectangle of an ancestor also when that ancestor clips on neither axis. A node at depth 30 costs up to 30 rectangle reads, and the walk repeats for each sibling node.
- **Impact if no action:** Each list repeats layout reads in proportion to the depth of the measured nodes.
- **Root question:** How can one list read each ancestor's layout only when the clip needs it?
- **Options:**
  - **A.** Read an ancestor's rectangle only when it clips on an axis. The output does not change. Style reads stay, so this removes at most about half of the reads. It needs a few probe bytes. Nobody has counted its bytes. Effort: Small.
  - **B.** Keep a per-list memo of each ancestor's clip, keyed by the element and whether a fixed-position descendant escapes it. `clipNode` then needs a new optional parameter or a probe-only wrapper, because the viewer also calls it. It needs more probe bytes than A. Nobody has counted its bytes. Effort: Medium.
- **Left out:** A cache that lives across lists needs its own invalidation. Only two approaches are real, because the reads happen in one function and either it skips them or it remembers them.
- **Wider fix:** B. Every ancestor read of one list goes through one memo.
- **Previous examples:** #634, from `calummoore/page-unresponsive-3p0k`, already made the probe clip each node once per list and skip nodes outside the viewport.
- **Related:**
  - `plans/follow-ups/probe-nested-range-candidate-search.md`: the same cost of one list, and the same `geometry` closure that would hold B's memo.
  - `plans/follow-ups/canvas-touch-pinch-over-frames.md`: also needs probe bytes.
  - `plans/follow-ups/probe-error-withholds-geometry.md`: its option A also changes the probe size under the same cap.
  - `plans/follow-ups/viewer-hover-keeps-instance-after-error.md`: its option C needs probe bytes under the same cap.
  - `plans/follow-ups/static-stage-frame-deployment-mix.md`: its option B needs probe bytes under the same cap to send the `documentKey` of a page.
  - `plans/follow-ups/frame-probe-trusts-any-framing-origin.md`: a weak link. Its option C also needs probe bytes under the same cap.
  - [decision-test-waits-before-measuring.md](./decision-test-waits-before-measuring.md): an example. That item names this item in its **Background** as a question to the user before a byte count. Its option B puts the count first, as the **Recommendation** here does.
- **Recommendation:** B. It removes both kinds of repeated read, where A keeps every style read. Do the work in this order:
  1. At the time of the fix, draft A and B. The items under **Related** can change the probe size before then.
  2. Build each draft with `npm run build`. Then count the probe bytes with `wc -c packages/frame/dist/browser/frame-probe.js`. `packages/frame/tests/probe_budget.test.ts` prints the size only when the test fails. Keep `npm test -- packages/frame/tests/probe_budget.test.ts` as the check that the result fits.
  3. Apply B when the probe with B stays within the 13,312-byte cap.
  4. Otherwise, apply A when the probe with A stays within the cap. Then record B in a new follow-up item with the kind Needs decision, because B needs a higher cap.
  5. Otherwise, ask the user about the cap.
  6. After you apply A or B, run `npm run test:browser -- tests/browser/frame_clipping.spec.ts tests/browser/highlight_mask.spec.ts`. No viewer unit test covers `component_geometry.ts`. `highlight_mask.spec.ts` checks the visible-frame clipping of the host mask, which calls `visibleFrameBox`.
- **Action:** fix after merge, apply B, because a byte count at the time of the fix decides whether B fits under the probe cap.
