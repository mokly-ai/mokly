# Logical links ignore page cancellation

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-04, from the review of `calummoore/external-link-interaction-6rxr`, outside the scope.
- **Location:** `packages/frame/src/probe/runtime.ts:181`, `docs/protocol/mokly-navigation.md`
- **Reason:** The behaviour is already on `main`, so the branch that found it does not change it.

- **Terms:**
  - **Frame probe:** the Mokly script that runs inside each published page and reports link clicks to the viewer.
  - **Logical link:** a link that the author marks with `data-mokly-link` for Mokly navigation, for example through `MockLink`.
- **Background:** In Mokly Cloud, publication scripts run in the preview frame. The probe's click listener in `packages/frame/src/probe/runtime.ts` runs in the capture phase. For a logical link it cancels the native navigation and asks the viewer to navigate, before the page's own handlers run.
- **Problem:** When a page's own handler cancels the click of a logical link, the viewer still navigates. `activate` classifies the link in the capture phase, at `runtime.ts:181`, and emits the `navigation` event with no `defaultPrevented` check.
- **Impact if no action:** A mockup cannot cancel a marked catalogue link from its own handler. Authors rarely do this, because they mark the link for Mokly navigation on purpose.
- **Root question:** Should a page's own cancellation stop Mokly navigation for a link that the author marked for Mokly?
- **Options:**
  - **A.** Change nothing, and record in the frame link rules of `docs/protocol/mokly-frame-link-navigation.md` that Mokly owns a marked link's activation. Effort: Small.
  - **B.** Move logical-link handling to a late listener on the frame window and skip a canceled click. This changes behaviour on `main`. Effort: Small.
- **Left out:** An opt-out marker adds a second way to mark the same intent. Only two real choices exist: Mokly owns the activation or the page does.
- **Wider fix:** B. It is the same fix as option C of `plans/follow-ups/canceled-external-link-clicks-open-tabs.md`: one late rule for every link action that the probe takes over.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/canceled-external-link-clicks-open-tabs.md`, the same cause for external links. `plans/follow-ups/scripted-frames-open-tabs-unchecked.md` changes the same `activate` function in its option D.
- **Recommendation:** A. The marker states that the author wants Mokly navigation.
- **Action:** ask the user, because option B changes behaviour on `main` and option A adds a protocol rule.
