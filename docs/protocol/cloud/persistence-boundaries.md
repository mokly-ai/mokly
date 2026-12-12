# Persistence Boundaries

Each table has one query owner and one behavior owner. The query owner holds
the SQL and the row mappings; the behavior owner decides what a row means.
The [architecture doc](../../architecture/cloud.md) describes the store, service and
interface crates and the direction of their dependencies.
[Transactions, migrations and retention](./persistence-transactions.md)
defines atomic work, the migration lifecycle and the retention of
authentication and GitHub records.

Absence is a service decision at each lookup: an unknown magic link is an
invalid link, a missing session or user is unauthenticated, and an
inaccessible platform resource is not found. A policy rejection rolls back
the transaction and is not a store failure. An internal query failure keeps
its source chain in diagnostics and can be retried. Only the API maps
authentication, platform and store outcomes to HTTP.

The database keeps the persistence name `organization` for the workspace: the
`organizations` and `organization_slugs` tables and every `organization_id`
column hold workspaces, and only the API and the product say workspace.
Renaming the tables was rejected because merged migrations are immutable, so
it would take a new migration over every table that names the workspace for a
name no user reads.

## Table Ownership

| Table                       | Query owner  | Behavior owner                                             |
| --------------------------- | ------------ | ---------------------------------------------------------- |
| users                       | mkc-store-pg | mkc-auth, account service in mkc-api                       |
| organizations               | mkc-store-pg | platform and billing services in mkc-api                   |
| organization_slugs          | mkc-store-pg | platform service in mkc-api                                |
| memberships                 | mkc-store-pg | platform service in mkc-api                                |
| projects                    | mkc-store-pg | platform service in mkc-api                                |
| project_slugs               | mkc-store-pg | platform service in mkc-api                                |
| project_grants              | mkc-store-pg | platform service in mkc-api                                |
| api_keys                    | mkc-store-pg | platform service in mkc-api                                |
| magic_links                 | mkc-store-pg | mkc-auth                                                   |
| sessions                    | mkc-store-pg | mkc-auth                                                   |
| integrations                | mkc-store-pg | GitHub integration service in mkc-api                      |
| auth_rate_limits            | mkc-store-pg | mkc-auth                                                   |
| github_installations        | mkc-store-pg | GitHub integration service in mkc-api                      |
| github_repositories         | mkc-store-pg | GitHub integration service in mkc-api                      |
| github_project_repositories | mkc-store-pg | GitHub integration service in mkc-api                      |
| github_user_identities      | mkc-store-pg | GitHub integration service in mkc-api                      |
| github_user_tokens          | mkc-store-pg | GitHub integration service and model gateway in mkc-api    |
| github_oauth_flows          | mkc-store-pg | GitHub integration service in mkc-api                      |
| github_webhook_deliveries   | mkc-store-pg | GitHub delivery worker in mkc-api                          |
| github_pull_requests        | mkc-store-pg | GitHub delivery worker in mkc-api                          |
| github_branches             | mkc-store-pg | GitHub delivery worker in mkc-api                          |
| github_check_runs           | mkc-store-pg | shared, see below                                          |
| billing_customers           | mkc-store-pg | billing service in mkc-billing                             |
| billing_checkout_sessions   | mkc-store-pg | billing service in mkc-api                                 |
| billing_subscriptions       | mkc-store-pg | billing service in mkc-billing                             |
| billing_subscription_items  | mkc-store-pg | billing service in mkc-billing                             |
| billing_seat_commands       | mkc-store-pg | seat worker in mkc-billing                                 |
| billing_deliveries          | mkc-store-pg | billing worker in mkc-billing                              |
| agent_usage_entries         | mkc-store-pg | agent usage policy in mkc-billing                          |
| agent_pool_periods          | mkc-store-pg | agent usage policy in mkc-billing                          |
| agent_trial_credits         | mkc-store-pg | agent usage policy in mkc-billing                          |
| agent_overage_reports       | mkc-store-pg | agent usage policy in mkc-billing                          |
| agent_credit_holds          | mkc-store-pg | model gateway in mkc-api, mkc-billing's agent usage policy |
| publications                | mkc-store-pg | mkc-publications                                           |
| publication_files           | mkc-store-pg | mkc-publications                                           |
| blobs                       | mkc-store-pg | mkc-publications                                           |
| publication_events          | mkc-store-pg | mkc-publications                                           |
| publication_branch_aliases  | mkc-store-pg | mkc-publications                                           |
| catalogue_grants            | mkc-store-pg | mkc-publications                                           |
| screen_grants               | mkc-store-pg | mkc-session-host                                           |
| publication_screen_views    | mkc-store-pg | mkc-publications                                           |
| builds                      | mkc-store-pg | build scheduler and worker in mkc-publications             |
| build_upload_grants         | mkc-store-pg | build worker and ingest in mkc-publications                |
| build_log_chunks            | mkc-store-pg | build scheduler and worker in mkc-publications             |
| build_checks                | mkc-store-pg | build scheduler and worker in mkc-publications             |
| agent_branches              | mkc-store-pg | agent session service in mkc-api                           |
| agent_sessions              | mkc-store-pg | agent session service in mkc-api                           |
| agent_session_messages      | mkc-store-pg | agent session service in mkc-api                           |
| agent_session_events        | mkc-store-pg | agent session service in mkc-api                           |
| agent_hidden_tabs           | mkc-store-pg | agent session service in mkc-api                           |
| agent_turns                 | mkc-store-pg | agent session service and model gateway in mkc-api         |
| agent_turn_github_tokens    | mkc-store-pg | Git credential route and revoke loop in mkc-api            |
| agent_logins                | mkc-store-pg | agent login service and model gateway in mkc-api           |
| agent_runner_states         | mkc-store-pg | `runner-receiver` of agent-runner                          |
| agent_runner_receipts       | mkc-store-pg | `runner-receiver` of agent-runner                          |
| agent_runner_commands       | mkc-store-pg | agent runners in mkc-api                                   |
| agent_runner_cursors        | mkc-store-pg | receipt projector in mkc-api                               |
| agent_runner_child_threads  | mkc-store-pg | receipt projector in mkc-api                               |
| agent_branch_sandboxes      | mkc-store-pg | agent session service in mkc-api, mkc-agent-sandboxes      |
| agent_sandbox_intervals     | mkc-store-pg | mkc-agent-sandboxes                                        |
| connect_codes               | mkc-store-pg | connect service in mkc-api                                 |
| connect_links               | mkc-store-pg | connect service and link listener in mkc-api               |
| connect_replicas            | mkc-store-pg | link listener in mkc-api                                   |

Agent branch names are unique within each project. Each session belongs to
an agent branch of the same project. A branch keeps its start branch and its
creator's ID and name. A session keeps its starter's ID and name, its nullable
title and its event sequence. A session's title is written once, only while
the session has none. The first message, session and any new agent
branch commit together. Events are messages, stops, sandbox ends and the
events of a turn that [Agent sessions: turns](./agent-sessions-turns.md#the-log)
defines. Branches and sessions have no end state.

A stored message keeps the model and the effort of the composer, the turn that
took it, and the time of its drop. A message waits while no turn took it and
nothing dropped it. No write changes the text of a stored message.

One `agent_hidden_tabs` row means that one reader hid the tab of one
session. The row goes with its session and with the reader's account.

Each turn that a runner runs has one `agent_turns` row. The row names the
sandbox record that runs the turn. It holds the turn's model and effort, its
login ID, its start and the expiry of its turn token. It also holds the stop
cause of the turn, `member`, `time-limit`, `minutes` or `credits`, or none.
The first stop that sets a cause keeps it. The row keeps a SHA-256 digest of
the token, never the token. It also keeps the times of the token's
revocation and of the turn's end. The start of a turn writes its row, the
model gateway writes the revocation, and the end of the turn writes the end.
The gateway reads the row at each request, as
[Model gateway](./model-gateway.md#turn-tokens) says. The row also names the
starter's GitHub grant when the starter has one. A replacement or a deletion
of that grant clears the name. The row also names the stored runner end
that gave the turn's `turn-end` event, when the runner's end gave it.

Each `agent_turn_github_tokens` row holds one GitHub token of a turn, as
[GitHub App requests](./github-app-requests.md#the-github-token-of-a-turn)
defines, sealed with the keys of agent logins. A retirement marks a token
that its turn no longer keeps, so the revoke loop revokes it. A turn keeps at
most one token that is not retired. A row stays until the revoke loop settles
its token, and the loop then deletes the row. A row outlives its turn, also
when a deletion of the turn's project or workspace removes the turn.

Each runner state row names the sandbox record of its runner. A runner reads
and writes only the rows of its own record, and its receipts go with its
state row. Each receipt has a number that orders the receipts of its runner
as they commit. Mokly keeps a receipt cursor for each runner. It names the
newest receipt that Mokly read to write the session events. Mokly also keeps
each child thread of a runner with the session of its parent thread.

Each `agent_runner_commands` row holds one command of a turn for the runner of
a sandbox, sealed with the keys of agent logins and bound to
its sandbox and its command ID. A sandbox holds at most one row for each
command ID. The transaction that stores the runner's first end of the turn
deletes the turn's rows, and the end of the sandbox record deletes the
record's rows. An end of the turn by the API keeps its rows, so that the
runner still gets the turn's `stop`. A `turn` or `stop` row that the API
refuses to send, because it stored the runner's end of the turn, also goes,
and so does a `message` row that the runner answers as too late for its turn.

Each running model request of a turn on Mokly credits has at most one
`agent_credit_holds` row, keyed by the gateway's ID of the request. The row
names the workspace, the payer and the turn, and holds the amount, the start,
the expiry and the credits that the hold takes: the trial credit, or the Team
period with the pool's credits and the overage limit that the hold counted.
The model gateway writes the row before it forwards the request. The charge
of the answer, or the end of a request with no usage record, deletes it, as
[Agent credit holds](./agent-credit-holds.md) says. A delete of the project
or of the workspace keeps the row, so that the charge of a late answer still
finds its payer and its credits. Each new hold deletes the rows of its
workspace and of its payer, in any workspace, that expired a day before.

Each member has at most one `github_user_tokens` row. The row holds the
member's kept GitHub user token, its refresh token and its expiry, sealed with
the keys of agent logins. The GitHub sign-in and connection write the row and
replace an earlier row. The model gateway saves each refreshed token and marks
a token that GitHub refuses to refresh. Deleting the GitHub identity deletes
the row.

The tables of OAuth codes and logins have the query owner `mkc-store-pg` and
the behavior owner `mkc-auth`.

The generated Diesel schema in `mkc-db` is the column reference for every
table; its [README](../../../crates/mkc-db/README.md) names it.

Cloud build tables use the same query owner and follow [Cloud builds](./cloud-builds.md). The build scheduler and
worker in `mkc-publications` own `builds`, `build_log_chunks` and
`build_checks`; ingest records a build's publication and consumes its
`build_upload_grants` row, which the worker mints. `projects.automatic_builds`
belongs to the platform service. Ingest owns `publications.build_id` and
`build_failure_event_id`; it reserves the cleanup UUID v7 before admission.
Attempt endings reuse that stored ID for the failed event. The
scheduler, worker and check outbox run in every configured API replica.
Ingest checks the stored grant and build on each request and transaction;
consumption sets the build's publication in the ready transaction. Build claim transactions lock
a workspace before they count its builds and lock one candidate.
The caller must handle that candidate in the same transaction, as the
[lifecycle](./cloud-build-lifecycle.md#claims-leases-and-retries) defines. Log appends lock
the build and allocate sequences from a counter that retries never reset.
Build check bumps preserve the independent five-minute delivery claim;
claimed attempts fence success and failure, including after a state bump.

PR observations retain nullable head and base repository IDs, so query-only
scheduling and re-run can apply the fork rule without a provider request.
`github_check_runs` is shared: GitHub handlers mark rerequest intent, and the
publication and build check workers in `mkc-publications` own the output of
their rows and clear that intent.
Check identity recording upserts by external ID without clearing rerequest
intent. Publication rerequest consumption locks a bounded owner-prefix batch
and inserts the fresh event in the same transaction that clears its mark.
Due publication-event reads grant no ownership. Immediately before delivery,
a conditional per-row claim advances the retry version and reserves five
minutes through `next_attempt_at`. It returns the current permanent budget.
Success and failure queries require that claimed version; failure does not
advance it again. Requeue advances it to reject both kinds of stale outcome.
Provider requests never run inside these transactions.

OAuth state, verifier and session values are stored as hashes. GitHub App
user tokens and refresh tokens are stored encrypted, as
[GitHub sign-in](./github-sign-in.md#web-flow) defines.
The GitHub delivery row is the durable queue;
[GitHub App](./github-app.md) defines claims, retry deadlines and
reconciliation.

Billing rows live as long as their workspace. Billing delivery rows have no
age-based retention and need their own retention decision.
`organizations.plan` holds one of the catalogue's plan values and is written
only by the billing webhook worker; see [Billing](./billing.md).
The billing service owns the workspace's agent overage limit. Each
[agent trial credit](./agent-usage.md#pools) belongs to the user and survives
deletion of a workspace. Deleting the workspace removes its ledger, pool
periods and overage reports.

Deleting a workspace or a project cascades to its subordinate records,
including every current and retired slug claim. The credit hold rows of its
requests do not cascade, as the holds above say. The GitHub token rows of its
turns do not cascade either, as the project-owned blob rows of
[Publication storage](./persistence-publication-storage.md) do not. They stay
until the revoke loop settles and deletes them. Decision: the token rows
outlive their turn, rather than a cascade, a revoke at the deletion, or a
refused deletion, because the revoke loop then revokes and retries each token,
whatever deletes its turn. Slug claims follow
[Platform model](./platform-model.md#slugs); their constraints serialize
concurrent create, rename and suggestion races, and service policy maps a
losing write to the typed slug outcome. A user email, a workspace member
email, a project repository and config identity, and a project and user grant
pair are each unique. A consumed magic link keeps its digest and its
consumption time, so a replay is told apart from an unknown credential. Only
hashes of link, OAuth code, OAuth token, session and API key credentials are
stored. The
CSRF token is stored for exact session binding. No email body or raw magic
link is persisted.

Project and workspace deletion succeed with published builds, whether the
linked publications are ready or expired. Deletion removes the builds and
publications with their parent. Postgres regression tests cover both parent
types and both publication states.

## Publication Storage

[Publication storage](./persistence-publication-storage.md) defines the
transaction boundary of publications and blobs, the build and publication lock
order, the canonical blob lock order and the object prefixes.
