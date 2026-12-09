# Branch line grows with the pull request link

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from branch `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`, the review of Milestone 48.
- **Location:** `docs/mockups/src/screens/product/viewer/agent-tabs.tsx`, the link "Pull request #{number}".
- **Reason:** The link and its height come from Milestone 47 and from `ExternalLink`.

- **Terms:**
  - **Branch line:** the line under the Agent tab's session tabs, with the start branch and, on its own row, the commits and the pull request.
- **Background:** After Open pull request, the line links the pull request in the button's place.
- **Problem:** The link is 44px tall, and the button 28px, so the row grows when the link replaces the button, and the log moves.
- **Impact if no action:** The log moves once after each opened pull request.
- **Root question:** How does the row keep one height for the button and the link?
- **Options:**
  - **A.** Give the row a fixed height that holds both, with the link's touch area outside its box. Effort: Small.
- **Left out:** A smaller link, because a touch target needs 44px.
- **Wider fix:** None.
- **Previous examples:** `plans/follow-ups/viewer-panels-grow-when-lists-load.md`.
- **Recommendation:** A.
- **Action:** fix after merge, apply A, in Milestone 13 with the branch line.
