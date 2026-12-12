# Live notice load unwatched in production

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-04, from the unchecked post-merge task of the plan of the branch `calummoore/live-channel-foundation-implementation-n1hi` (the live channel foundation), which its pull request deletes. Updated 2026-12-06 from the branch `calummoore/agents-panel-m5-session-live-notices-oeei`, which adds the agent notices.
- **Location:** `infra/terraform/modules/sql/main.tf:38-48`, the `max_connections` flag and its budget comment.
- **Reason:** The load exists only after the change runs in production.

- **Terms:**
  - **Notice:** a `pg_notify` that a trigger sends on the channel `mkc_live_notice` when a build, a build log chunk, an agent branch, an agent session or a session event commits (`crates/mkc-db/migrations/202612031201_build_live_notices/up.sql` and `crates/mkc-db/migrations/202612051130_agent_live_notices/up.sql`).
  - **Relay sessions:** the dedicated Postgres sessions of each API pod: one for `LISTEN` for the pod's whole life, and one for `NOTIFY` from the first tick with client events (`docs/ops/environment.md`).
- **Background:**
  - Every notifying commit takes a lock that serializes the notifying commits of the database. No production measurement exists.
  - A running build sends most of the build notices. Each output stream with output cuts a log chunk every second, or sooner when 64 KiB is ready (`crates/mkc-build-sandbox/src/output.rs`, `MAX_CHUNK_BYTES` in `crates/mkc-build-interface/src/log.rs`). Each chunk commits in its own transaction with one `build-log` notice (`crates/mkc-publications/src/build_worker/sink.rs`). So a running build makes about one notifying commit per second for each stream with output.
  - Agent sessions also notify: each stored session event commits one notice. Today the events are the members' messages and stops. Once turns run, the API also stores each event of the runner (`docs/protocol/cloud/agent-sessions-sandbox.md`), so the events of running turns set the agent rate.
  - The connection budget counts 11 sessions per API pod, the relay included: 155 connections with one outgoing pod per workload in a rollout, and 174 with two. Both stable instances allow 178 (decision of 2026-12-03 by Cal). The stable `api` and `catalogue` Deployments wait 35 seconds after a pod is ready, so a rollout step normally has one outgoing pod.
- **Task:** For a week after each deploy that adds notice triggers to production, watch the production Cloud SQL instance: the number of connections at its peak, including during rollouts, and the rate of notifying commits and their lock waits. The build notices are on `main` since 2026-12-04, and every push to `main` deploys. The agent notices reach production when the agents panel work merges into `main`. Take the notify rate from the insert rates of `build_log_chunks` and `agent_session_events`, which carry most notices, and the lock waits from Query Insights.
- **Impact if no action:** A limit that is too low, or a notify rate that slows commits, shows only as failed requests, slow builds or slow agent turns.
- **Needs:** Each change deployed to production, and access to the Cloud SQL metrics and Query Insights of the production project.
- **Done when:** The peak connection count and the notify rate of one week after each deploy are recorded in `plans/follow-ups/database-connection-budget.md`, with a note whether the limit of 178 keeps its reserve.
- **Related:**
  - `plans/follow-ups/database-connection-budget.md` covers the same flag in `main.tf`, the limit of 178 and the relay sessions. This task records its result there.
  - `plans/follow-ups/notice-trigger-column-coverage.md` names the same notice migrations. The agent rate above holds only while `agent_sessions` keeps `last_sequence` silent.
  - `plans/follow-ups/connect-link-writes-flood-notifying-commits.md`: the same load. Connect links are a second source of notifying commits beside builds, and that item bounds them.
