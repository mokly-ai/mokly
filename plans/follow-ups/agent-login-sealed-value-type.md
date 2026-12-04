# The agent login write takes the sealed bytes apart from their ID

- **Severity:** Medium. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from the branch `calummoore/agents-panel-m6-agent-logins-muqf`, the wider fix of review finding 408, split off from its direct fix.
- **Location:** `crates/mkc-api/src/agent_logins/service.rs:103-153` (`set`), `crates/mkc-api/src/agent_logins/service.rs` (`associated_data`), `crates/mkc-store-interface/src/agent_logins.rs` (`AgentLoginWrite` and `save_agent_login`), and `crates/mkc-api/src/secret_sealing.rs`.
- **Reason:** The open plan decision 401 of `plans/agents-panel.md`, on what a replace or a remove does to a running turn, recommends a new login ID for each replace, which reshapes this same write. Doing this item first would be undone.

- **Terms:**
  - **Agent login:** a Claude credential that a member or a workspace stores in the `agent_logins` table, sealed with AES-256-GCM.
  - **Associated data:** the text `mokly/agent-login/v1/{id}/{subject_kind}/{subject_id}/{agent}/{kind}` that the seal binds to the ciphertext. A ciphertext opens only with the same text, so a copied row never opens as another login.
- **Background:**
  - `set` reserves one nonce for each transaction attempt. Inside each attempt it reads the existing login ID, or takes the reserved ID, seals the credential for that ID, and saves an `AgentLoginWrite` whose `id`, `owner`, `agent`, `kind` and `secret` fields are filled one by one.
  - When two first connects overlap, Postgres retries one of them, and the retry reads the ID that the other committed. So the ID can change between attempts.
  - A test of 2026-12-04 in `crates/mkc-api/src/agent_logins/_tests_/` runs the work twice in one call and checks that the second write seals for the committed ID. Nothing in the types stops a later change from saving bytes that were sealed for another ID, owner, agent or kind.
- **Problem:** `save_agent_login` takes the sealed bytes and the fields of their associated data as separate values, so a write can store bytes that never open for the row that holds them.
- **Impact if no action:** A later change of the write can answer 200 for a credential that the gateway cannot open, and only the one service test would catch it.
- **Root question:** How does Mokly make sure that the stored bytes always open for the login that holds them, whichever attempt writes them?
- **Options:**
  - **A.** Keep today's code and the service test. Effort: Small.
  - **B.** Make `AgentLoginWrite` take one sealed value that carries every field of the associated data, the ID, the owner, the agent and the kind, and that only the sealing code can build. Build it inside each attempt. Keep the service test. Effort: Medium.
  - **C.** When decision 401 gives each replace a new login ID, write every attempt under the request's reserved ID, seal once before the transaction, and remove the old login in the same transaction. A retry then cannot change the ID. Effort: Small, inside the change for decision 401.
- **Left out:** A check that opens the bytes before each save, because it adds a rejection, needs the key at the store, and B is better on every point. A random value in the associated data in place of the row ID, because a copied row would then open as another login of the same owner.
- **Wider fix:** B. The type cannot hold bytes for another login.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/transaction-callbacks-keep-outer-state.md` covers outputs of a retried run, not inputs that one run passes to the next, so it does not cover this case.
- **Recommendation:** B with the change for decision 401, or C when decision 401 chooses a new login ID for each replace.
- **Action:** fix after merge, apply B, because decision 401 can reshape the same write first.
