# New branch dialog lacks the limit refusal

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from branch `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`, the check of review finding 2307.
- **Location:** `docs/protocol/cloud/agent-sessions-sandbox.md`, "The Limit Of Two", and `docs/protocol/cloud/viewer-chrome-agent.md`, "New Branch".
- **Reason:** The primary branch has the same gap; this branch drew only the refusal of a message.

- **Terms:**
  - **Limit refusal:** `agent-sandbox-limit`, the refusal of a start or a message while both running branch sandboxes of the workspace run turns.
- **Background:** A start from the New branch dialog can meet the limit, as a message can.
- **Problem:** No page says where the dialog shows the refusal, and no drawing shows it.
- **Impact if no action:** Milestone 13 builds the dialog's refusal from no spec.
- **Root question:** Where does the New branch dialog show the limit refusal?
- **Options:**
  - **A.** Draw it by the Write failure rule around the dialog's Create, with the rows above, as the Agent tab draws it around the composer. Effort: Small.
- **Left out:** A notice in place of the field, because the message must stay for the next press.
- **Wider fix:** None.
- **Previous examples:** None found.
- **Recommendation:** A.
- **Action:** fix after merge, apply A, as a mockup task before Milestone 13 builds the dialog.
