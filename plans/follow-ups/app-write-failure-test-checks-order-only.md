# App write-failure test checks order only

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from branch `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`, the check of review finding 2307.
- **Location:** `packages/app/src/_tests_/fragment.ts` and `packages/app/src/_tests_/write-failure-places.test.ts`.
- **Reason:** The tests are on `origin/main`.

- **Terms:**
  - **Write failure rule:** the rule of `folio-chrome.md` that puts the cause immediately above the control that made the write.
- **Background:** The app's tests say that the cause stands immediately above the control.
- **Problem:** They check only the document order, so a part between the cause and the control passes.
- **Impact if no action:** A refusal that parts its cause from its control, as review finding 2307 found in a drawing, passes in the app.
- **Root question:** How do the app's tests prove that nothing stands between the cause and the control?
- **Options:**
  - **A.** Check that the control is the next sibling of the cause. Effort: Small.
- **Left out:** None.
- **Wider fix:** See `write-failure-cause-next-to-control.md`.
- **Previous examples:** Review finding 2307.
- **Related:**
  - `plans/follow-ups/app-tests-replace-the-request-hook.md`: a weak link, the same test file. Its option C moves `write-failure-places.test.ts` and `write-failure-places.ts` off the server render to a mounted setup, so the branch that lands second carries the next-sibling check of A here over. Neither item waits for the other.
- **Recommendation:** A.
- **Action:** fix after merge, apply A.
