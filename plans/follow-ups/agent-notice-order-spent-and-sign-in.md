# Spent and sign-in notices have no order

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from branch `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`, the review of Milestone 48.
- **Location:** `docs/protocol/cloud/viewer-chrome-agent.md`, the sign-in notice and the spent notice.
- **Reason:** Both notices existed before this branch; it only added places of the sign-in notice.

- **Terms:**
  - **Spent notice:** the notice that takes the composer's place while the workspace gets no new sandbox time.
  - **Sign-in notice:** the notice "Your GitHub sign-in has ended", while the API cannot use the reader's GitHub token.
- **Background:** Each notice takes the composer's place in the Agent tab and the place of the field in the New branch dialog.
- **Problem:** No rule says which notice shows when both apply.
- **Impact if no action:** Milestone 13 picks an order in code, with no spec.
- **Root question:** Which notice shows first when both apply?
- **Options:**
  - **A.** The spent notice first, because a sign-in then still cannot start a turn. Effort: Small.
  - **B.** The sign-in notice first, because the reader can act on it at once. Effort: Small.
- **Left out:** Both notices at once, because each takes the same place.
- **Wider fix:** None.
- **Previous examples:** `agent-logins.md` already puts the spent notice before the no-login notice.
- **Recommendation:** A, as the no-login notice already yields to the spent notice.
- **Action:** decide after merge, as a design call of Milestone 13 under rule 185.
