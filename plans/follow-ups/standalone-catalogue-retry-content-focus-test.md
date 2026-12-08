# No test of the standalone catalogue retry's main focus

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-20, from branch `calummoore/preview-cannot-be-loaded-v2-oe8e`, review finding 15.
- **Location:** `packages/viewer/src/standalone/shell.tsx:109-117` (the `RetryContent` around `ReadyShell`), `packages/viewer/src/shell/views.tsx:142` (where the shell offers its main region to the recovery), `tests/browser/shell_mount_states.spec.ts:23-58` (the catalogue retry test) and `tests/browser/viewer_async.spec.ts:125` (the same check for the embedded viewer).
- **Reason:** The review that found it ran after the two fix rounds of the branch, so the fix rule gives it a follow-up item.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Serve:** `mokly serve`, the development server that serves a catalogue and the viewer, as `npm run dev` does for the example.
  - **Standalone shell:** the viewer that owns the whole page, in `packages/viewer/src/standalone/shell.tsx`. Serve and the static build of `mokly build` use it. The embedded viewer, which a React host mounts, is the other form.
  - **Recovery focus rule:** the rule of the section "Package And Props" of `docs/protocol/mokly-viewer.md`, decided on 2026-11-20. After Try again, focus moves to the status that replaces the button, and then to the content that replaces the status. For the catalogue, the status is `Loading catalogue…` and the content is the main region.
  - **`RetryContent`:** the React context of `packages/viewer/src/shell/retry_focus.ts` that hands a recovery to the content below it. An element of that content, such as the main region at `views.tsx:142`, offers itself with `useRetryContent`, and the first one takes focus.
- **Background:**
  - After Try again on "The catalogue could not be loaded", focus moves to "Loading catalogue…" and then to the main region of the shell, under the recovery focus rule of `docs/protocol/mokly-viewer.md`.
  - The standalone shell, which Serve and the static build use, gets the second step from the `RetryContent` wrapper in `packages/viewer/src/standalone/shell.tsx`.
  - `tests/browser/shell_mount_states.spec.ts:23-58` checks the first step only, at `:51`. `tests/browser/viewer_async.spec.ts` checks the second step for the embedded viewer only.
- **Problem:** A change that deletes the standalone `RetryContent` wrapper passes every test.
- **Impact if no action:** A regression of the standalone catalogue recovery reaches Serve readers unseen.
- **Root question:** Which test proves that the standalone catalogue recovery ends on the main region?
- **Options:**
  - **A.** In `tests/browser/shell_mount_states.spec.ts`, after the heading shows, assert that `#mb-main` is focused. Effort: Small.
- **Left out:** A Node unit test. The viewer's Node tests render static markup and have no DOM focus. Only a browser test can see focus, so fewer than three approaches are real.
- **Wider fix:** None. The regression test is the fix.
- **Previous examples:** The embedded check in `tests/browser/viewer_async.spec.ts`.
- **Related:** `plans/follow-ups/browser-specs-type-viewer-addresses.md`: the same catalogue retry test. Its option E moves the fail-then-hold steps of the test to shared helpers, and A here adds a focus assertion. When both apply, edit the test in one pass.
- **Recommendation:** A. One assertion in the test that already runs the standalone catalogue recovery proves its second step.
- **Action:** fix after merge, apply A, because the review that found it ran after the last fix round of its branch, and no condition of the decision test holds: A adds the regression test of an existing rule.
