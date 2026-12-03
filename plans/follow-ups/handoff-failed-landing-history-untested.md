# Handoff tests miss the failed-landing history case

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from review finding 6 of the branch `calummoore/adding-new-workspace-not-possible-8n58`.
- **Location:** `packages/desktop/src/handoff.ts:35-46` (the `load` helper of `createHandoff`) and `:60-63` (its `.catch`), `packages/desktop/src/_tests_/handoff.test.ts:223-240` (the test "a handoff clears the window history only after its landing loads") and `:74-97` (the test "a failed handoff warns without logging its one-use credential").
- **Reason:** That branch had used both review fix rounds when the review found this, so the fix waits for its own branch.
- **Category:** Test.

- **Terms:**
  - **Sign-in handoff:** how the desktop shell handles a `mokly://auth/desktop/callback#grant=…` address. It loads `about:blank`, then the bundled callback landing.
- **Background:** After the landing loads, the handoff calls `window.clearHistory()`, so the menu's Back cannot reach the blank reset page or the signed-out pages (`docs/protocol/cloud/desktop-bundle.md`). One test checks the order after a successful load. The other window doubles pass `clearHistory: () => {}`, which accepts any call.
- **Problem:** No test checks that a failed reset or a failed landing keeps the history. In a mutation run of `npm run test:logic --workspace @mokly-cloud/desktop`, two changes passed every handoff and lifecycle test: moving the call into a `finally`, and adding a second call in the `.catch`.
- **Screenshot:** None, because the problem is a test gap.
- **Impact if no action:** A change could clear the history after a failed landing, and the window, which has no browser controls, would lose its way back.
- **Root question:** How do the handoff tests prove that the clear runs only after a landing that loads, and never after a failed reset or a failed landing?
- **Options:**
  - **A.** Pass `clearHistory: assert.fail` in the test at `:74-97`. Cost: it fails only through a changed warning code and an unhandled rejection, not through a direct diff. Effort: Small.
  - **B.** One shared window double whose `clearHistory` fails by default. Cost: its throw lands in the handoff's `.catch`, so the tests that only count warnings swallow it, and five of six doubles must override the default. Effort: Small.
  - **C.** Turn the test at `:223-240` into a loop over three literal cases, named in each title: the landing loads (`about:blank`, landing, clear), the landing fails (`about:blank`, landing), and the reset fails (`about:blank`). Record `warn`. Cost: about 15 lines. Effort: Small.
- **Left out:** A real Electron test of a failing landing, because the unit test is the lowest level that fails. A type that needs a resolved load to clear, because the error path still needs a test.
- **Wider fix:** None, because B, the fix for the class, cannot fail through the handoff's own `.catch`, which swallows its throw.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/prettier-does-not-wrap-prose.md`: its option B would also rewrap `packages/desktop/README.md:83`, the 98-character sentence about this clear that the same branch wrote.
- **Recommendation:** C. It adds the cases to the existing test of the rule and fails with a direct diff of the recorded calls.
- **Action:** fix after merge, apply C, because the review found it after both fix rounds of that branch.
