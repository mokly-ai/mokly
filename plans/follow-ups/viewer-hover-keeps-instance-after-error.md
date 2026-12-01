# Host hover stays on after a frame error

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from `calummoore/page-unresponsive-3p0k`, a finding check of review round 2.
- **Location:** `packages/viewer/src/viewer/host_bridge_events.ts:89-97`, `packages/frame/src/probe/runtime.ts:111-118`
- **Reason:** `origin/main` already does this while the pointer stays over the frame, and the fix belongs to the viewer or the probe tick.

- **Terms:**
  - **Host:** the page that embeds the Mokly viewer and passes `onInstanceHover` and `onError` (`packages/viewer/src/host/types.ts:101`).
  - **Probe tick:** the animation-frame callback in `runtime.ts` that sends at most one hover and one `geometry` event per frame.
  - **Owned error:** a frame error of a session that an active pick owns (`ownedPick`) or whose highlight layer owns it (`ownedPresentation`, from `geometry.owns` in `packages/viewer/src/viewer/inspection_geometry_ownership.ts:19`).
- **Background:** The viewer forwards frame hover events to `onInstanceHover` (`host_bridge_events.ts:70`). It drops a frame `error` event that is not owned (`host_bridge_events.ts:93-94`). A measurement fails with `limit` when one instance has more than 64 boxes or one list has more than 8,192 (`packages/frame/src/probe/inspection.ts:30`).
- **Problem:** In a session that uses hover only, each pointer move over a frame whose measurement fails sends an error from `runtime.ts:114-117`, and the viewer drops it. A pointer exit still sends a null hover, but while the pointer stays over the frame the host keeps showing the last instance.
- **Impact if no action:** A host hover label can stay on a component while the pointer moves over a frame that cannot be inspected.
- **Root question:** How does a hover-only host learn that the frame can no longer name the instance under the pointer?
- **Options:**
  - **A.** On an unowned frame error, send `onInstanceHover` a null hover when the last hover named an instance. It adds one piece of state per session in the viewer. Effort: Small.
  - **B.** Report unowned frame errors through `onError`. The probe sends an error on each failing pointer frame, so this can call `onError` up to 60 times per second, and the old hover stays. Effort: Small.
  - **C.** In the probe tick, send a null hover when the hit test fails. The tick sends no other hover in that frame, so the one-hover rule holds. It needs probe bytes, and the probe has 3 free bytes under its cap. Effort: Small.
- **Left out:** None.
- **Wider fix:** C. Every host of the frame adapters gets the null hover, not only the viewer.
- **Previous examples:** The pull request of `calummoore/page-unresponsive-3p0k` made a pointer exit send its null hover even when the kept measurement failed.
- **Related:**
  - `plans/follow-ups/probe-error-withholds-geometry.md`: the same failing tick. C would change the same `catch`.
  - `plans/follow-ups/viewer-label-click-shares-boxes.md`: its fix also edits `host_bridge_events.ts`.
  - `plans/follow-ups/probe-highlight-double-measurement.md`: its option A changes which errors reach `host_bridge_events.ts`.
- **Recommendation:** A. It fixes the host state without probe bytes, where C needs a raised cap and B leaves the hover on.
- **Action:** fix after merge, apply A, because it is outside that branch's diff.
