# The app writes query history itself

- **Severity:** Low (estimate). **Effort:** Medium (estimate). **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from Milestone 13G of the deleted `plans/mokly-cloud-follow-ups.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `packages/app/src/navigation/address.ts` (the module comment, `observeHistory` and `writeAddress`), `packages/app/src/_tests_/settings/gestures.spec.ts`, `packages/app/src/_tests_/settings-mobile.spec.ts` and the address rules in `docs/protocol/cloud/web-product-shell.md`.
- **Reason:** No branch has run the router evaluation yet, and no user-visible defect is known.
- **Checked:** 2026-10-31, at commit `f568853e`. The choice is still open. The app still writes query-only changes with `pushState` and `replaceState`, and `address.ts` documents why. No user-visible defect is known.
- **Category:** Code structure.

- **Terms:**
  - **Depth contract:** The rule that the history stack holds one entry per overlay that the reader opened, undone rather than written over.
- **Background:** The app wraps `history.pushState` and `replaceState` and writes query-only changes itself. So the history stack is exactly as deep as the reader's own steps, and the address is a value that a component holds. `gestures.spec.ts` and `settings-mobile.spec.ts` assert that depth. The history table of `docs/protocol/cloud/web-product-shell.md:68-84` gives the depth contract. It does not say which code writes the entries. An earlier milestone, 13D, deleted the reserved-key withholding. `web-app.md` had said that all three of its mechanisms would go with it, but these two stayed, because neither is about the reserved word. Expo Router offers `router.back()` and `router.setParams()`. The router cannot match an entry that the app wrote, so `packages/app/src/navigation/traversal.ts` keeps a query-only Back or Forward from the router, and the route stays mounted. `packages/app/src/_tests_/viewer/panel-close.spec.ts` checks that the route stays mounted. A move of the writes to the router must keep that check passing.
- **Problem:** Nobody has evaluated whether the router can carry the depth contract. The module comment at `packages/app/src/navigation/address.ts:5-24` gives the reason for the app's own writes. No current user-visible defect is known.
- **Impact if no action:** Two writers of the address stay, and a later router upgrade can break the depth contract without warning.
- **Root question:** Who writes query-only address changes: the router or the app?
- **Options:**
  - **A.** Evaluate, then keep the two writes. Add the outcome to the module comment of `address.ts`, which already holds the reason. A protocol doc states the observable history rules, not the writer. Effort: Small.
  - **B.** Evaluate, then move the writes to `router.back()` and `router.setParams()`, with the depth assertions unchanged. Effort: Medium.
- **Left out:** Move the writes without the evaluation. The depth tests then decide by failure.
- **Wider fix:** B, if the router can carry the contract. One writer removes the class.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/agent-start-moves-a-reader-who-left.md`, same code: its guard of a late agent start tells that the reader left by the viewer screen's mount, which relies on the query-only writes and their Back staying outside the router. B here moves them into the router, so the branch that applies B checks that guard again.
  - `plans/follow-ups/phone-drafts-lost-in-settings.md`, weak link: on a wide screen, the drafts that a notice exit keeps stay only while the viewer stays mounted under the `settings` write. B here moves that write into the router, so the branch that applies B checks the kept drafts again.
  - `plans/follow-ups/same-page-writes-rebuild-the-whole-query.md`, a shared design. Plan the two together. That item changes what a same-page write takes, a query edit in place of a whole address, and this item decides who performs the write. A query edit suits both writers. With B, the router decodes and serializes the whole query, so the exact-address step of `replaceAddress` must keep the pairs that a write does not own.
  - `plans/follow-ups/overlay-push-count-survives-route-change.md`, the same code: the `pushed` count, `writeAddress` and `undoAddress`. B would move those writes to the router, so it would replace that count.
  - `plans/follow-ups/settings-project-key-read-from-router.md`, the same cause. The app writes the query itself, so the router's params can keep a `settingsProject` that the address no longer has. That item leaves out the move of the writes to the router, because this item holds it.
  - `plans/follow-ups/widened-billing-wait-leaves-the-page.md`, the same `undoAddress` and `pushed` count. Its options A and B make the wait of the wide Billing route undo the entry that **Open billing** pushed while the count says that this document pushed it. B here would replace the count, so that undo must then come from the router's history.
- **Recommendation:** B, if the evaluation shows that the depth assertions pass unchanged, because one writer then removes the class. Otherwise A, because the module comment then records why the app keeps its own writes.
- **Action:** decide after merge, because the recommendation picks between options that an earlier branch left to the user, so the user makes that choice.

The same milestone asked to settle why `screen` is a key the app drops. `docs/protocol/cloud/viewer-address-state.md` now states it: React Navigation reserves `screen`. That part is done.

Source: [Milestone 13G](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/mokly-cloud-follow-ups.md?plain=1#L461-L496) of the deleted plan.
