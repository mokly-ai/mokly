# Live notice load unwatched in production

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-04, from the unchecked post-merge task of the plan of the branch `calummoore/live-channel-foundation-implementation-n1hi` (the live channel foundation), which its pull request deletes.
- **Location:** `infra/terraform/modules/sql/main.tf`, the `max_connections` flag and its budget comment.
- **Reason:** The load exists only after the change runs in production.

- **Terms:**
  - **Notice:** a `pg_notify` that a trigger sends on the channel `mkc_live_notice` when a build or a build log chunk commits (`crates/mkc-db/migrations/202612031201_build_live_notices/up.sql`).
  - **Relay sessions:** the dedicated Postgres sessions of each API pod: one for `LISTEN` for the pod's whole life, and one for `NOTIFY` from the first tick with client events (`docs/ops/environment.md`).
- **Background:**
  - Every notifying commit takes a lock that serializes the notifying commits of the database. Builds commit rarely, so the expected rate is low. No production measurement exists.
  - The connection budget counts 11 sessions per API pod, the relay included: 155 connections with one outgoing pod per workload in a rollout, and 174 with two. Both stable instances allow 178 (decision of 2026-12-03 by Cal). The stable `api` and `catalogue` Deployments wait 35 seconds after a pod is ready, so a rollout step normally has one outgoing pod.
- **Task:** For a week after the deploy, watch the production Cloud SQL instance: the number of connections at its peak, including during rollouts, and the rate of notifying commits and their lock waits.
- **Impact if no action:** A limit that is too low, or a notify rate that slows commits, shows only as failed requests or slow builds.
- **Needs:** The merged change deployed to production, and access to the Cloud SQL metrics and Query Insights of the production project.
- **Related:** `plans/follow-ups/connect-link-writes-flood-notifying-commits.md`: the same load. Connect links are a second source of notifying commits beside builds, and that item bounds them.
- **Done when:** The peak connection count and the notify rate of one week are recorded in `plans/follow-ups/database-connection-budget.md`, with a note whether the limit of 178 keeps its reserve.
