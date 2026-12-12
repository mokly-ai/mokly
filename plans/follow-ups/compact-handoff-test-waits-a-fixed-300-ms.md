# Compact handoff test waits a fixed 300 ms

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-11, from the branch `calummoore/agents-panel-m22-first-pull-request-into-m898`, a problem outside the scope that the app review of round 1 listed.
- **Location:** `packages/app/src/_tests_/viewer-mobile.spec.ts:58-62`, the fixed wait in the test "the compact bar keeps every action in More and a panel is a sheet"; the focus restore `useOverlayFocus` in `packages/app/src/viewer/focus.ts:51` and `:78-135`; the handoff helpers in `packages/app/src/_tests_/viewer/compact-handoff.ts`.
- **Reason:** The test is the same on `origin/main`, the branch that found it does not change it, and the test has not failed.

- **Terms:**
  - **Catalogue handoff:** the step in which the viewer replaces the app's fallback chrome with the ready shell of the `@mokly/viewer` package once the catalogue read answers. A package load can remove every slot for a moment while it does so.
  - **Focus restore:** `useOverlayFocus`, which returns the focus to the control that opened an overlay, here More, after the overlay closes. It retries on each animation frame for up to 5 seconds (`restoreWindowMs` at `focus.ts:51`), so that the focus also reaches a control that the handoff draws again.
- **Background:**
  - The test opens a published project at a compact width, holds the catalogue read with `holdCatalogueHandoff`, opens Share from More, releases the access answer, and closes Share.
  - It then waits a fixed 300 ms with `page.waitForTimeout(300)` at line 61, so that the focus restore returns the focus to More of the fallback chrome first. Only then does it release the catalogue read, and it checks at the end that More of the package shell has the focus.
  - The fallback chrome and the package shell both draw More with the test ID `viewer-more` (`packages/app/src/screens/viewer/more-menu.tsx:138`).
  - The `testing` skill forbids a sleep in a test: a test waits for an event or a state, not for a time. Its flaky-test rule adds no retry, sleep or longer time limit.
- **Problem:** The order that the test depends on, the focus on the fallback More before the handoff, comes from a fixed 300 ms wait, not from a check of that state. The review read this in the code and did not run the test.
- **Impact if no action:** On a slow runner the restore can land after 300 ms, so the test checks another order than the one it describes, or it fails now and then. On a fast runner the test waits 300 ms for nothing.
- **Root question:** How does the test release the catalogue read only after the focus is on More of the fallback chrome?
- **Options:**
  - **A.** Replace the wait with `await expect(page.getByTestId("viewer-more")).toBeFocused()`, and check that `[data-mokly-shell]` has a count of 0 at that point, so the focus is shown on the fallback More before the release. Keep every other assertion. The spec runs only in the `mobile` project of `packages/app/playwright.config.ts`, after `npm run build:web --workspace @mokly-cloud/app`. Run it 10 times before and after the change, for example with `npm run test:browser --workspace @mokly-cloud/app -- --project mobile -g "the compact bar keeps every action" --repeat-each 10`. Cost: none beyond the edit; if the restore never lands on the fallback More, the test now fails at that step, which shows a real defect. Effort: Small.
  - **B.** Expose a test hook from `useOverlayFocus` that reports when a restore has landed, and wait for it. Cost: it adds a test seam to product code for one test. Effort: Small.
- **Left out:** A longer wait, because it only moves the race and the `testing` skill forbids it. Only two approaches are real, because the test either waits for the visible focus or for a signal of the restore.
- **Wider fix:** None, because the `testing` skill rule against sleeps in tests is already in force.
- **Previous examples:** `plans/follow-ups/catalogue-backpressure-test-fixed-wait.md`, a fixed 20 ms wait in a Rust test of the catalogue server.
- **Related:**
  - `plans/follow-ups/viewer-bar-resize-drops-held-focus.md`: a weak link. It changes the focus restore in `packages/app/src/viewer/focus.ts`, where option B here adds its hook. Neither item waits for the other.
- **Recommendation:** A. It waits for the state that the comment names, with the assertion style of the rest of the test.
- **Action:** fix after merge, apply A, because the test is on `origin/main` and the branch that found it does not change it.
