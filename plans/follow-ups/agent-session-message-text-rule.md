# Agent session message text rule

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-03, from branch `calummoore/agents-panel-m4-session-records-and-rest-n1pn`, review finding 158.
- **Location:** `crates/mkc-api/src/agent_sessions/input.rs`, `docs/protocol/cloud/agent-sessions.md` (Routes), `docs/protocol/cloud/rest-transport.md`.
- **Reason:** The rule adds validation at an API boundary that no requirement states, so the user chooses it.

- **Terms:**
  - **Starter:** the member who started an agent session. Only the starter sends its messages.
- **Background:** The send-a-message route of an agent session takes `{body}`. REST transport caps every JSON request body at 16 KiB. The route also refuses blank text and text over 16,000 characters with `validation-failed`. Neither rule is in `agent-sessions.md`. The runner accepts commands up to 1 MiB.
- **Problem:** A 16,001-character ASCII message fits the shared body cap but gets `validation-failed`, and a blank message is refused by a rule that no doc states.
- **Impact if no action:** Clients must explain two size limits, and the route keeps an unstated rule.
- **Root question:** Which message text can a starter send?
- **Options:**
  - **A.** Accept any text that fits the shared body cap, blank text included. A turn can then carry no instruction. Effort: Small.
  - **B.** Refuse blank text, and use the shared body cap as the only size rule. State the blank rule in `agent-sessions.md`. Effort: Small.
  - **C.** Keep the blank rule and the 16,000-character cap, and state both. Effort: Small.
  - **D.** Keep a text rule, and give the route its own larger body limit, as signed GitHub deliveries have, so that one text rule controls the size. The event page may then need a byte bound. Effort: Medium.
- **Left out:** A character count alone, because the body cap still applies.
- **Wider fix:** None, because the `documentation` skill already requires a decision for new boundary validation.
- **Previous examples:** None found.
- **Recommendation:** B. It keeps empty instructions out of the log and gives clients one size rule.
- **Action:** ask the user, because B adds a rule at the API boundary that no requirement covers.
