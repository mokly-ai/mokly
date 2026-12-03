# Frame event subscribers read layout per event

- **Severity:** Low. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from `calummoore/external-link-interaction-6rxr`, the wider fix of review finding 10 and one problem outside the scope.
- **Location:** `packages/viewer/src/shell/frame_registry.tsx:83`, `packages/viewer/src/viewer/host_bridge_events.ts:90`, `packages/viewer/src/shell/frame_inspection_controller.ts:72`, `packages/viewer/src/shell/frame_event_router.tsx:26`, `packages/viewer/src/shell/use_canvas_selection.ts:151`, `packages/viewer/src/shell/workspace_inspection.tsx:183`, `packages/viewer/src/shell/instance_box_model.ts:124`, `packages/viewer/src/viewer/host_bridge_lifecycle.ts:53`
- **Reason:** The host bridge code is already on `main`, and the wider fix changes the shared subscription API that several frame features use.

- **Terms:**
  - **Frame event:** a report from a mockup frame to the viewer, such as `hover`, `geometry`, `canvas-scroll`, `navigation`, or `external-link`. The `FrameEvent` type in `packages/frame/src/frame_adapter.ts` lists them.
  - **Visible sessions:** `visibleSessions()` of `ShellInspectionController` in `frame_inspection_controller.ts`. It keeps each registered frame that is connected and whose `getClientRects()` returns at least one rectangle, so it reads the layout of every mounted frame.
- **Background:** Viewer features subscribe to every frame event through `registry.subscribeEvents` in `frame_registry.tsx`. The subscribers are in `frame_event_router.tsx`, `use_canvas_selection.ts`, `workspace_inspection.tsx`, `instance_box_model.ts`, and `host_bridge_lifecycle.ts`, which registers the host bridge's `receive`. Pointer and canvas input send `hover` and `canvas-scroll` events at the frame rate. A layout read can force the browser to compute layout when styles changed.
- **Problem:** The embedded viewer's host bridge in `packages/viewer/src/viewer/host_bridge_events.ts` calls `inspection.visibleSessions()` before it checks the event type, so it reads the layout of every frame for each `hover` and canvas event. The host bridge acts on `hover`, so a type check alone still reads every frame for each hover. The branch fixed the same order in `frame_event_router.tsx`, which now checks the event type first. Nothing stops a later subscriber from making the same mistake.
- **Impact if no action:** Pointer and canvas input in the embedded viewer read layout in proportion to the number of mounted frames, which can slow panning over many frames.
- **Root question:** How does a frame event subscriber pay for a visibility check only on the events that it acts on?
- **Options:**
  - **A.** Move the event-type check before `visibleSessions()` in `host_bridge_events.ts`. Effort: Small.
  - **B.** Add a visibility check for one session to `ShellInspectionController`, and use it in the host bridge and the router, so that a subscriber reads only the sender's layout. Effort: Small.
  - **C.** Let a subscriber name the event types that it handles in `subscribeEvents`, so that the registry skips the other events. Move every subscriber to it. Effort: Medium.
  - **D.** Keep a visibility flag for each session, set by a `ResizeObserver` or `IntersectionObserver`, so that no subscriber reads layout per event. The flag must match the current rule, a connected frame with `getClientRects().length > 0`, and it updates asynchronously. Every other caller of `visibleSessions()` would also read it, such as `inspection_layer.tsx`, `host_bridge_evidence.ts`, `host_bridge_pick.ts`, and `frame_marker_layer.tsx`. Effort: Medium.
- **Left out:** Debouncing a subscriber keeps the scans and delays link actions.
- **Wider fix:** C. The registry then skips events that a subscriber does not handle. It does not help a subscriber that handles frequent events, such as the host bridge for `hover`.
- **Previous examples:** `frame_event_router.tsx` read layout for every event on this branch until the type check moved first. `plans/follow-ups/probe-clip-reads-every-ancestor.md` records similar repeated layout reads in the probe.
- **Related:** `plans/follow-ups/viewer-hover-keeps-instance-after-error.md`, `plans/follow-ups/probe-highlight-double-measurement.md`, and `plans/follow-ups/viewer-label-click-shares-boxes.md` change the same block of `host_bridge_events.ts`. `plans/follow-ups/desktop-forged-frame-navigation-opens-browser.md` changes `frame_event_router.tsx`. `plans/follow-ups/probe-clip-reads-every-ancestor.md` records the same class of repeated layout reads in the probe.
- **Recommendation:** B. Only a check of the sender's own layout stops the per-hover scan in the host bridge, and it is small.
- **Action:** fix after merge, apply B, because the host bridge code is on `main` and this branch only moved the router's type check first.
