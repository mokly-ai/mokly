# A label click shares the viewer's stored boxes

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from `calummoore/page-unresponsive-3p0k`, a finding check of review round 1.
- **Location:** `packages/viewer/src/viewer/inspection_layer.tsx:162`, `packages/viewer/src/viewer/inspection_layer.tsx:216`, `packages/viewer/src/viewer/host_bridge_events.ts:70`
- **Reason:** `origin/main` already does this, and that branch fixed only the frame adapter output.

- **Terms:**
  - **Host:** the page that embeds the Mokly viewer and passes callbacks such as `onInstanceClick` and `onInstanceHover` (`packages/viewer/src/host/types.ts`).
  - **Boundary list:** the boxes of each component instance in one frame, which the viewer gets from the frame adapter and stores to draw masks and labels.
  - **Highlight label:** the name tag that the viewer draws above a highlighted instance. A click on it selects the instance.
  - **`Box`:** the type `{ x, y, width, height }` in `packages/frame/src/frame_adapter.ts:5-10`. Its fields are not read-only.
- **Background:** `inspection_layer.tsx:216` takes the label boxes from the stored boundary list. A label click calls `onSelect` at line 162. `packages/viewer/src/viewer/host_bridge.tsx` lines 264 to 266 pass it to `receiveInstance` in `host_bridge_events.ts`, which calls `onInstanceClick` at line 72. Hover boxes reach `onInstanceHover` at line 70.
- **Problem:** The label click passes the box objects of the stored list (`inspection_layer.tsx:216` to `:162`). A host that edits them moves the viewer's masks and labels until the next refresh.
- **Impact if no action:** A host that adjusts boxes for its own overlay can misplace the viewer's highlight.
- **Root question:** How does the viewer give hosts boxes that they own?
- **Options:**
  - **A.** Copy the boxes in the label click path before `onSelect`. It covers only label clicks. Effort: Small.
  - **B.** Copy the boxes in `receiveInstance` before `onInstanceClick` and `onInstanceHover` (`host_bridge_events.ts:70` and `:72`). It copies hover boxes up to 60 times per second, which costs little for at most 64 boxes. Effort: Small.
  - **C.** Copy them in `hostEvents` (`packages/viewer/src/shell/catalogue_boundary.tsx` lines 120 to 146), which wraps every host callback. It must know which callbacks carry boxes. Effort: Small.
  - **D.** Make `Box` read-only in the public types and freeze the boxes. This is a breaking type change and a stricter check, so it needs the user. Effort: Medium.
- **Left out:** None.
- **Wider fix:** B. Every box that reaches a host through instance events passes one copy.
- **Previous examples:** `packages/frame/src/adapters/same_origin_mount.ts` lines 67 to 70, and its `run` at line 149, copy every event and result with `structuredClone`, so a host cannot edit the probe's kept measurement.
- **Related:**
  - `plans/follow-ups/viewer-hover-keeps-instance-after-error.md`: its fix also edits `host_bridge_events.ts`.
  - `plans/follow-ups/wheel-pan-keeps-stale-hover.md`: its option A also edits `host_bridge_events.ts`, where the viewer passes each hover to `onInstanceHover`.
- **Recommendation:** B. One place covers both instance callbacks, where A misses hover and C must know each callback's shape.
- **Action:** fix after merge, apply B, because it is outside that branch's diff.
