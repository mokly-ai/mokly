# Highlight reason stays generic for an outdated frame

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-27, from the review of branch `calummoore/preview-loading-issue-lcbo` (finding 11).
- **Location:** `packages/viewer/src/shell/frame_mount_hook.ts`, `packages/viewer/src/shell/workspace_inspection_runtime.ts:101` (`inspectionAvailability`), `packages/ui/src/frames-filter/frames-filter.tsx:150`.
- **Category:** UX wording.

- **Background:** When a mount rejects with `version`, the canvas frame shows "This preview was built with an older version of Mokly. Update Mokly in the project, then publish it again." The frame session in the registry records only `error`. The Browse tab reads the session to explain why Highlight components is off. Cal chose on 2026-12-02 and 2026-12-03 that the right panel has the tabs Browse, Inspect, and Changes, and that the Browse tab holds the Highlight components switch and its reason.
- **Problem:** Inspect then says "This preview could not be loaded." for a failure that the canvas names exactly.
- **Impact if no action:** A reader who checks the disabled switch gets a vaguer reason than the canvas gives.
- **Root question:** How can the canvas and Inspect explain one frame failure the same way?
- **Options:**
  - **A.** Keep the failure code on the session and map it to the highlight reason. Effort: Small.
  - **B.** Give the registry session one typed lifecycle state that carries the failure reason, and make the hook and Inspect read it. Effort: Medium.
- **Left out:** Reading the canvas line through the DOM couples Inspect to the canvas layout.
- **Wider fix:** B.
- **Previous examples:** `plans/follow-ups/highlight-reason-after-failed-details.md`.
- **Related:**
  - `plans/follow-ups/frame-record-lacks-mount-rejection-code.md`: a shared fix. Its option D gives the `error` state of the viewer the code of its cause, as a `data-mokly-frame-error` attribute. B here gives the session one typed lifecycle state that carries the failure reason, so one design can serve both.
  - [workspace-presentation-copies-usage-guard.md](./workspace-presentation-copies-usage-guard.md): the same state. Its `presentWorkspaceInspection` test at `workspace_inspection_runtime.ts:162` and its guard `frameUsageState` both read `session.status`, which option B here replaces with a typed lifecycle state. If option A there lands first, B here has one reader fewer to change. That item leaves `inspectionAvailability`, which gives the reasons of this item, as it is.
  - [valid-frame-usage-throws.md](./valid-frame-usage-throws.md): the same code, the guard `frameUsageState` (`packages/viewer/src/shell/frame_instances.ts:177-184`). B here replaces its `session.status` reads. Its `validFrameUsage` call at line 183 stopped throwing for malformed usage on 2026-12-08, and that item makes `frameUsage` give one result shape. Neither answer depends on the other.
- **Recommendation:** B. Both consumers then read one source of the reason.
- **Action:** fix after merge, apply B, because it changes the frame registry and its inspection consumers for a secondary message.
