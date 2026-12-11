# The right panel's file comment opens twice

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-11, from branch `calummoore/agents-panel-m13-agents-panel-aae3`, a problem outside the scope that the checks of review findings 2980 and 2988 of round 7 found.
- **Location:** `packages/viewer/src/shell/right_panel.tsx:1-4`: lines 1 to 3 repeat the start of the file's doc comment, and line 4 opens the comment again.
- **Reason:** It is a comment only, and the conflict resolution of merge `a3653c09e` on the agents panel branch left it, so `origin/main` does not have it.

- **Terms:** None.
- **Background:** Each source file starts with a doc comment that says what the file holds.
- **Problem:** The comment of `right_panel.tsx` starts with a cut copy of its first three lines.
- **Screenshot:** None: it is a source comment.
- **Impact if no action:** A reader of the file meets a broken first comment.
- **Root question:** How does the file keep one doc comment?
- **Options:**
  - **A.** Remove the cut copy, lines 1 to 3. Effort: Small.
- **Left out:** A lint for doubled comments, because one case does not need a gate. Fewer than three approaches are real, because the copy either goes or stays.
- **Wider fix:** None. The merge audit of the `git-merge` skill already asks for a review of each resolved path.
- **Previous examples:** None found.
- **Related:** None.
- **Recommendation:** A.
- **Action:** fix after merge, apply A, because it is a comment, and a later change of the file can take it.
