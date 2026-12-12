# Busy controls change their width

- **Severity:** Medium. **Effort:** Large. **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Wider fix of review finding 2306.
- **Added:** 2026-12-09, from branch `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`, the check of review finding 2306.
- **Location:** `docs/mockups/src/components/button.tsx` and `packages/app/src/components/action.tsx`.
- **Reason:** Blocked: the fix changes the drawn width of busy controls that `origin/main` ships, so Cal answers.

- **Terms:**
  - **Working word:** the label of a control while its write runs, such as "Saving…", by the Write in progress rule.
- **Background:** Finding 2306 found that "Opening…" is narrower than "Open pull request", so the Agent tab's branch line moved. This branch fixed that place with a row of its own (option D).
- **Problem:** Each control whose working word differs in width from its label changes width while it is busy, so the content around it can move.
- **Impact if no action:** Each new place must hold its layout by itself.
- **Root question:** How does every busy control keep its place in every layout?
- **Options:**
  - **A.** The registered Button and the app's `Action` keep the width of their widest form in every state: the label, the working word and Try again. Effort: Large.
- **Left out:** Working words of the label's width, because fonts differ.
- **Wider fix:** A.
- **Previous examples:** Review finding 2306; `plans/follow-ups/viewer-panels-grow-when-lists-load.md`.
- **Recommendation:** A.
- **Action:** decide after merge: Cal answers, because A changes output on `origin/main`.
