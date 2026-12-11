# Canceled external link clicks still open tabs

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from `calummoore/external-link-interaction-6rxr`, review finding 3.
- **Location:** `packages/frame/src/probe/runtime.ts:171`, `packages/frame/src/probe/runtime.ts:226`, `packages/frame/src/adapters/same_origin_navigation.ts:71`, `docs/protocol/mokly-frame-link-navigation.md`
- **Reason:** On 2026-12-10 the user chose to defer this item until after the merge of `calummoore/external-link-interaction-6rxr`, and chose no option yet. Each fix adds a cancellation rule to the external link requirements, and the user reviews each new requirement.

- **Terms:**
  - **Frame probe:** the Mokly script that runs inside each published page and reports link clicks to the viewer.
  - **`external-link` event:** the frame event that reports an activated link to another web origin, so that the viewer opens it in a new tab.
- **Background:** In Mokly Cloud, publication scripts run in the preview frame. The probe's click listener in `packages/frame/src/probe/runtime.ts` runs in the capture phase on the document. It reports an external link and cancels the native navigation before the page's own handlers run. Same-origin frames of Serve and the static build run no page scripts, so the problem cannot happen there.
- **Problem:** A mockup link whose own click handler calls `preventDefault()`, for example to show its own dialog, still opens a tab. The probe reports the link before that handler runs. No test dispatches a canceled click.
- **Impact if no action:** A reader leaves the viewer for an outside site even when the mockup handles the click itself.
- **Root question:** When does the probe take the default action of a link activation away from the page that owns the link?
- **Options:**
  - **A.** Report external links from a late listener on the frame window, after the page's handlers, and skip a click that the page canceled. Keep logical links and pick clicks in the capture listener. Add a cancellation rule and a decision to `docs/protocol/mokly-frame-link-navigation.md` and a test with a canceling link. A page that stops propagation without canceling then keeps the earlier in-frame navigation. Effort: Small.
  - **B.** Use one late listener for both the probe and the same-origin handoff listener, `listenForFrameActivations` in `packages/frame/src/adapters/same_origin_navigation.ts`, which already listens in the bubble phase. The same-origin path cannot meet a page handler, so this adds no behaviour. Effort: Small.
  - **D.** Keep the capture listener, record whether the page later cancels the click by wrapping `preventDefault` on that event, and report from the late listener or a zero-delay task. This also covers stopped propagation, but it changes an event object in a realm that the page shares. Effort: Medium.
- **Left out:** A cancellation check in the capture phase alone misses the link's own handler. An opt-out marker makes existing mockups change their markup. Option C, one late rule for marked catalogue links too, breaks the user decision of 2026-12-07 in the Marked Link Activation section of `docs/protocol/mokly-frame-link-navigation.md`: Mokly owns a marked link's activation, and a page's cancel does not stop it.
- **Wider fix:** B. One late listener decides when Mokly takes over an external link in both adapters. Marked catalogue links stay in the capture listener by the decision of 2026-12-07.
- **Previous examples:** The probe already lets the page's own key handlers cancel a key before it forwards the key, in `packages/frame/src/probe/runtime.ts` and `docs/protocol/mokly-frame-canvas-input.md`. The shell's own link handler skips a default-prevented activation, as `tests/client_browse.test.ts` checks.
- **Related:** `plans/follow-ups/frame-links-in-shadow-roots-missed.md` shares code with this item: it changes `externalLinkActivation` in `packages/frame/src/navigation/external.ts` to walk the event path, so build that walk into whichever listener the chosen option uses.
- **Recommendation:** A. An author marks a logical link for Mokly navigation on purpose, so the capture rule fits it, but an external link belongs to the page.
- **Action:** ask the user, because the fix adds a cancellation rule that the external link section of `docs/protocol/mokly-frame-link-navigation.md` does not hold.
