# Mokly key failure text can reach members

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch `calummoore/agents-panel-m8-model-gateway-hf2i`, a new problem that the options check of the decision on a refused Mokly key found.
- **Location:** `docs/protocol/cloud/agent-sessions.md` ("Turns"), `docs/protocol/cloud/model-gateway.md` ("Refused Logins"), and agent-runner `crates/runner-sidecar/src/proxy.rs` (`Proxy::send` and `Proxy::answer`) at commit `d0ea263`.
- **Reason:** No turn runs on Mokly credits before the turns milestone and the Mokly keys of `plans/agents-panel.md` exist, so no member can meet the problem before then.

- **Terms:**
  - **Mokly key:** one of Mokly's own Anthropic API keys. It pays for each turn on Mokly credits. The model gateway holds it as a hidden login, and no pane shows it.
  - **Model gateway:** the `runner-sidecar` gateway of `Firna-AI/agent-runner` that `mkc-api` serves under `/gateway`. It adds the stored login to each model request of a turn.
  - **Log:** the record of a session's turns in the Agent tab. It shows each turn as the runner reports it: the message, Claude's steps and the reply.
- **Background:**
  - For an API key, the gateway passes the provider's error answer on to Claude, with the provider credentials masked. At agent-runner `d0ea263`, `Proxy::send` returns an upstream HTTP 401 of an API key after it sends the refusal report, and `Proxy::answer` passes every other error answer on with a masked body.
  - So when Anthropic refuses a request on a Mokly key, Claude in the sandbox gets Anthropic's own error text. Examples are an HTTP 401 for a revoked key and an HTTP 402 `billing_error` for an account with no credit.
  - Claude Code prints such an error in its output, and the log shows the turn as the runner reports it.
  - `docs/protocol/cloud/agent-sessions.md` says only that a failed turn says "Claude couldn’t finish this turn", with **Try again**. No page says whether the log also shows the provider's text.
- **Problem:** A member whose turn runs on Mokly credits can read an error about a provider account that the member does not own, such as an empty credit balance. The text does not help the member act.
- **Impact if no action:** Members see provider billing or key errors of Mokly's own account, and they cannot fix them. It also shows the state of Mokly's provider account to every member.
- **Root question:** What does a member see in the log when a turn on Mokly credits fails at the provider for a cause that only Mokly can fix?
- **Options:**
  - **A.** Change nothing. The log shows the provider's text as Claude reports it. Effort: Small.
  - **B.** The panel shows only "Claude couldn’t finish this turn" with **Try again** for a turn that failed on a Mokly key, and hides Claude's last error step. State the rule in `agent-sessions.md`. Effort: Small.
  - **C.** The API replaces the provider's error body of a Mokly key with a fixed text before the answer reaches Claude. It needs a hook in `runner-sidecar` for the error body of a metered login, a new pin, and a rule in `model-gateway.md`. Effort: Medium.
- **Left out:** A filter of the runner's output in the sandbox, because the code of the agent can reach the runner, so the sandbox is not a place to hide text.
- **Wider fix:** C, because it holds for every client of the gateway, also a later panel or a log export.
- **Previous examples:** None found.
- **Related:** An open question of 2026-12-06 asks how an operator learns that Anthropic refused a Mokly key, or that Mokly's provider account stopped serving. Its recommended answer is an alert on the turns on Mokly credits that end with no usage record. That question is about the operator, and this item is about the member, so the two answers do not depend on each other.
- **Recommendation:** B. It keeps the member's view to the one line that the protocol already gives, with no change in agent-runner.
- **Action:** ask the user, because the recommended option adds a rule for what the panel shows that no requirement covers.
