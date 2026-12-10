# Messages skip the private project gate

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-05, from `calummoore/agents-panel-m19-usage-pools-and-overage-s8ao`, the options check of its decisions on spent pools.
- **Location:**
  - `crates/mkc-api/src/agent_sessions/writes.rs`, the function `send`.
  - `crates/mkc-api/src/agent_sessions/admission.rs:17-29`, `require_plan`, the `plan-required` check of a start. `crates/mkc-api/src/agent_sessions/starts.rs:100` calls it.
  - `docs/protocol/cloud/agent-sessions-routes.md`.
  - `docs/protocol/cloud/billing-plan-gates.md`.
  - The `plan-required` row of `docs/protocol/cloud/rest-api.md`.
- **Reason:** It adds a refusal on a route that exists, and Cal's process rule of 2026-12-05 keeps each new rejection for him; it is not a defect of the usage pools work.

- **Terms:**
  - **Private project gate:** the rule that a private project of a Free workspace starts no agent branch and no session. The start then answers `plan-required`, `failed-precondition` 400, with `data: {requiredPlan: "team", feature}`.
- **Background:** Cal decided on 2026-12-02 that a private project of a Free workspace cannot start an agent session, and that the start answers `plan-required`, as builds are refused. The agent branch start and the session start check it. The send route, which posts a message to an existing session and starts its turn, checks no plan.
- **Problem:** After a Team workspace returns to Free, the existing sessions of its private projects still take messages, so they run turns and sandbox time on the Free pool. The panel of such a project shows the Team card in place of the composer, so only a client that skips the panel meets this.
- **Impact if no action:** A downgraded workspace keeps running agent work on private projects that it can no longer publish, which the gate meant to stop.
- **Root question:** Does a message to a session of a private project get the same gate as a start, after the workspace returns to Free?
- **Options:**
  - **A.** Check the gate in `send` too, after the permission check and before `agent-minutes-spent`. State it in `agent-sessions-routes.md`, in `billing-plan-gates.md` and in the `plan-required` row. Effort: Small.
  - **B.** Change nothing. A downgraded workspace's sessions go on, on its Free pool. Effort: Small.
- **Left out:** A check only when a sandbox resumes, because the send route is where a message starts sandbox time.
- **Wider fix:** None. Each route that starts agent work names its own checks in `docs/protocol/cloud/agent-sessions-routes.md`.
- **Previous examples:** Builds check the gate at each request, not only when a project is made (`docs/protocol/cloud/billing-plan-gates.md`).
- **Related:** `plans/follow-ups/agent-turn-retry-on-the-server.md`, shared fix: its option B adds a route that retries a failed turn and starts agent work. That route needs the checks of the message route, and the gate that A here adds. Decide this item first, or give that route the same gate.
- **Recommendation:** A. It applies the gate of 2026-12-02 to each message after a downgrade.
- **Action:** ask the user, because it adds a rejection on a route that exists.
