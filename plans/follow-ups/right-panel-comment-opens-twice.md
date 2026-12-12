# The right panel's file comment opens twice

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-11, from branch `calummoore/agents-panel-m13-agents-panel-aae3`, a problem outside the scope that the checks of review findings 2980 and 2988 of round 7 found.
- **Location:** `packages/viewer/src/shell/right_panel.tsx:1-4`: lines 1 to 3 repeat the start of the file's doc comment, and line 4 opens the comment again.
- **Reason:** The conflict resolution of merge `a3653c09e` of 2026-12-09 on the agents panel branch left the copy, not the diff of part 5, so the review of part 5 left these lines outside its scope; `origin/main` does not have them.

- **Background:** Each source file of the viewer starts with a doc comment that says what the file holds. `right_panel.tsx` draws the right panel of the routed entry, and part 5 of the agents panel work changed it for the host tabs. Its comment came twice out of a merge that joined two versions of the file.
- **Problem:** The comment of `right_panel.tsx` starts with a cut copy of its first three lines: line 1 opens a comment, lines 2 and 3 repeat the first sentence, and line 4 opens the comment again.
- **Impact if no action:** A reader of the file meets a broken first comment.
- **Root question:** How does the file keep one doc comment?
- **Options:**
  - **A.** Remove the cut copy, lines 1 to 3. Effort: Small.
- **Left out:** A lint for doubled comments, because one case does not need a gate. Fewer than three approaches are real, because the copy either goes or stays.
- **Wider fix:** None. The merge audit of the `git-merge` skill already asks for a review of each resolved path.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/panel-tab-changes-request-shows-browse.md`, same file: its fix changes `shownPanelTab` in `right_panel.tsx`, so it can take A.
  - `plans/follow-ups/viewer-slot-refs-outlive-tabs.md`, same file: its D edits line 175, so it can take A.
  - `plans/follow-ups/right-panel-tabs-share-one-scroller.md`, `plans/follow-ups/flaky-right-panel-tab-memory.md` and `plans/follow-ups/late-comparison-intent-overrides-reader-tab.md`, weak links: they also name this file.
- **Recommendation:** A. The copy holds no fact that the real comment lacks.
- **Action:** fix after merge, apply A, because the lines lie outside the reviewed diff, and the first of the linked items to change the file can take it.
