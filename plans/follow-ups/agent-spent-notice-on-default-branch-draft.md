# Spent notice on a default-branch draft is not drawn

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from branch `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`, the check of review finding 2309.
- **Location:** `docs/protocol/cloud/agent-usage-notices.md`, section "The Spent Notice".
- **Reason:** This branch did not change where the spent notice stands.

- **Terms:**
  - **Draft on a branch that Mokly did not make:** the Agent tab on a branch such as `main`, whose first message starts a new agent branch.
- **Background:** The spent notice stands in the Agent tab. This branch drew the sign-in notice on that draft (`agent/sign-in/default-branch`).
- **Problem:** No drawing shows the spent notice on that draft, and no page says whether its line "Starts a new branch from {branch}" stays.
- **Impact if no action:** Milestone 13 builds that state from text only.
- **Root question:** How does the draft on a branch that Mokly did not make show the spent notice?
- **Options:**
  - **A.** Draw it as the sign-in notice is drawn there: in place of the composer and its line. Effort: Small.
- **Left out:** None.
- **Wider fix:** None.
- **Previous examples:** Review finding 2309.
- **Recommendation:** A.
- **Action:** fix after merge, apply A.
