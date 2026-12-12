# mkc-store-interface

The typed transactional persistence contracts of Mokly Cloud. The services
(`mkc-auth`, `mkc-publications`, `mkc-billing` and the platform, GitHub,
viewer, agent session and agent login services and the model gateway in
`mkc-api`) run their queries through the `Store` trait and
the query traits defined here, and `mkc-store-pg` implements them for
Postgres. Depend on it from a service or from a database implementation; a
service never depends on the Postgres crate.

## Responsibilities

Own the `Store` transaction boundary, the query traits, the persisted records
and the store error contract.

## What This Crate Does

`Store` runs a `Transaction` callback in one of three modes: `transaction`,
serializable and retried after a serialization or uniqueness conflict; `read`,
read-only at READ COMMITTED; and `autocommit`, one atomic statement without a
transaction envelope, rollback or retry. The callback receives `dyn Queries`,
the union of every query trait, and returns `Decision::Commit` or
`Decision::Rollback`; a rollback lets a service reject work without adding its
policy errors to the store contract. Because a callback may run again, a
value that it makes, such as an identifier, a credential, a nonce or an event
time, must not leave the database before the commit: no provider call,
response or log may name it until then, so a retry may make a new value.
Deliver email after the commit. Build ownership queries read the live
`BuildClock` guard after their locks, on each attempt.
`Callback` adapts a closure that always commits. `run_transaction` runs a
closure that can refuse: it returns the value of the attempt that commits,
rolls back and returns a policy refusal, and gives a store failure back to
the store for its retry. The service error tells the two apart through
`TransactionError`.

Queries return `Error::Internal` with the source chain kept, plus the one
handled write conflict `SlugTaken`; an absent row is `Ok(None)` and a list may
be empty. Services decide what absence means at each call site: `mkc-auth`
owns the authentication outcomes, `mkc-api` the authorization and lifecycle
outcomes and `mkc-publications` the ingest and retention outcomes.
Secret-bearing records have no serialization derives, and every query trait
has a unimock API for service unit tests.

[`ScreenGrants`](./src/screen_grants.rs) stores one-use grants by digest
and deletes them on exchange or expiry. Consumption returns the reader ID
only when the deadline is still in the future after the row lock. The
trait also resolves a session host's branch to its project.

[`AgentLogins`](./src/agent_logins.rs) exposes metadata-only reads and whole
sealed credential replacements. Each replacement reserves a new ID. The
first refusal applies only to its login ID. A turn reads candidates for its
starter and workspace together. `TurnLoginCandidates::select` picks the
ready personal login, then the ready workspace login, then Mokly credits.
`agent_login_by_id` is the one read that returns a sealed credential: a
`StoredAgentLogin` with its owner, agent, kind, key ID and ciphertext, for
the model gateway to open.

[`AgentTurns`](./src/agent_turns.rs) keeps one record for each turn of the
model gateway. `insert_agent_turn` writes the turn's session, the login ID of
its token, the token's digest, its start and its expiry. `agent_turn_permits`
is true only while the record has the given digest, no revocation and no
end. `agent_turn_payer` reads the payer of a turn as an `AgentTurnPayer`: the
workspace of the project in which the turn runs, and the starter of the turn's
session. It is `None` for an unknown turn. `revoke_agent_turn` sets the
revocation time once, for a matching digest only, and `end_agent_turn` sets
the end time once. A `NewAgentTurn` also names the starter's GitHub grant,
when the starter has one.

[`ScopedTokens`](./src/scoped_tokens.rs) keeps the scoped GitHub tokens of
each turn, sealed for their rows. A turn runs while its record has no
revocation, no end and a later expiry. `running_turn` reads the running turn
of a turn token digest, with its project, its grant and its
`KeptScopedToken`.
`keep_scoped_token` locks the turn's row and writes a `ScopedTokenWrite` as
the kept token or as retired. Its `ScopedTokenKeep` outcome says when another
request kept a token first, when the turn ended, or when no turn has the ID. `retire_scoped_token` retires one token.
`claim_scoped_tokens` claims the tokens that are due for a revoke, also a
token whose turn is gone, skipping locked rows. `delete_scoped_token`
deletes the row of a token that the revoke loop settled, and
`delay_scoped_token` sets the next attempt after a failed revoke. A token's
row outlives its turn until that delete.

[`AgentCreditHolds`](./src/agent_credit_holds.rs) keeps one hold of Mokly
credits for each running model request, keyed by the gateway's request ID: the
workspace, the payer, the turn, whether it takes the payer's trial credit, the
amount, and its expiry. `agent_pool_holds` sums a workspace's pool holds and
`agent_trial_holds` a payer's trial holds that count at a time, and
`agent_credit_hold` reads a hold also after its expiry. The caller locks the
workspace, and on Free the trial credit, before it sums the holds and adds
one.

[`GitHubTokens`](./src/github_token.rs) keeps each member's GitHub grant:
the user token, its refresh token and its expiry, sealed for the row. A member
keeps at most one grant; `save_github_token` replaces the older one under a
new ID, and deleting the member's GitHub identity deletes the grant.
`usable_github_token` reads only a grant with no refusal mark, and
`renewable_github_tokens` lists the unmarked grants whose newest tokens are
older than a time. The rotation lease is one holder ID and an end time on the
row: `take_github_token_lease` is one conditional update that succeeds only
for an unmarked grant with no lease or a lease past its end, and
`release_github_token_lease` clears only its own holder's lease.
`lock_github_token` locks the row for a compare-and-write save, and
`github_token` reads the row without waiting for a lease or a row lock.

[`StartBranches`](./src/start_branch.rs) reads the branches from which an
agent branch starts: the default branch of the project's linked repository
first, also when the API never observed it, then the observed branches that
GitHub did not delete, newest head commit first, then the branches with no
commit date, then by name, after a complete `StartBranch` key, with an
optional case-insensitive name search. During a search, the branch whose name
is exactly the text, case included, comes directly after the default branch.

The platform traits (`Users`, `Organizations`, `Members`, `Projects`,
`Grants`) carry typed current slugs and resolve current or
historical slug claims, reporting whether the requested spelling is retired;
claim-existence reads support suggestions without exposing the owner, and the
platform still authorizes every resolved UUID. `Organizations::seat_counts`
counts distinct billable users by their strongest role. The authentication
traits (`MagicLinks`, `OAuthLogins`, `Sessions`, `RateLimits`) hold the link and OAuth credential digests,
the logins, sessions and admission windows; `Sessions::touch` is the activity
update that runs through `Store::autocommit`.
Each OAuth login has an idle deadline. The active login query returns the
user's logins in order of most recent use.

The connect traits (`ConnectCodes`, `ConnectLinks`, `ConnectSockets`,
`ConnectReplicas`) hold the one-use connect code digests, the links of branch
sandboxes and the heartbeats of the API replicas. Each code and each link is
bound to an opaque sandbox ID, its project and its branch.
`ConnectCodes::connect_code` locks the code row until the transaction ends,
and `consume_connect_code` reports whether it used an unused, unexpired code.
`ConnectLinks` inserts a link offline, marks the current link of a sandbox
replaced and reads the current link as `LinkState`. A sandbox ended when no
sandbox record with its ID has not ended, so the link of a sandbox ID with no
record counts as ended.

`ConnectSockets` holds the queries of the link listener in `mkc-api`.
`find_connect_token` looks up a link by the SHA-256 of its token and returns
its `TokenLink`.
`check_connect_link` reads the `LinkCheck` of a link: its replica, its last
online change, whether a newer exchange replaced it and whether it or its
sandbox ended. `find_connect_screen_route` reads the `LinkRoute` of an online,
current link of a running sandbox: the replica that holds it and the internal
address of that replica. The address is optional, because an older replica
row can have none. `claim_connect_socket` refreshes the heartbeat and the
internal address of a replica and claims a current link of a running sandbox
for that replica. It returns the stored change time. That time and the
replica are the version of the claim, which `SocketClaim` holds with the link
ID. `release_connect_socket` and the serve and branch writes change the link
only while that claim still matches, and each returns whether it did. The
release also writes the unsaved values of its `FinalSocketStatus`, the last
serve state and branch of the socket, in the same statement. The goodbye
write takes the link ID alone, also after the release, and it keeps the first
goodbye time. `ConnectReplicas` writes the heartbeat and the internal address
of a replica. It marks offline the online links of each replica whose
heartbeat is at or before a cutoff. It also sets the end time on the links
whose sandbox ended.

The GitHub traits own installation and repository bindings, one-use OAuth
flow hashes, stable user identities with their login and optional display
name, current branch and pull request
observations, check identities and the durable webhook delivery queue with
its atomic claims, lease recovery and fenced completion. Check recording
preserves marked rerequests and rejects identity conflicts. Both Re-run
workers use one parent-first claim for at most 100 marks of one external-ID
prefix. It locks organizations, then projects, in UUID order before the check
rows. Busy parents and checks stay marked. Effects and mark clears commit in
the same transaction. Provider calls remain outside those transactions.
`github_installation::InstallationState` distinguishes a connected binding,
provider suspension and absence; a local disconnect is always absent.
`Integrations` reads the persisted provider account of a user or an
organization.

The publication traits (`Publications`, `Blobs`, `PublicationEvents`,
`PublicationScreens`) hold immutable publication metadata, project-scoped
blob rows with their durability marker, the path references that drive the
transactional reference counts, the check-delivery outbox with its retry
versions and dead letters, one-use catalogue grants and the validated
screen/view selections that sharing checks. `publication_changes` holds the
immutable Changes observation that `Publications::ready_publication` commits.
The accepted index supplies these counts. `PublicationMetadata.base_sha`
identifies a comparison. The stored index retains its comparison generation
root. The catalogue index itself uses the
fixed publication-file path `mokly-viewer/index.json`.
`fail_build_uploads` closes an ending attempt from its stored start time,
releases references and records failed events in the build transaction.
A build-linked `Publication` carries a unique `build_failure_event_id`,
reserved by its admission caller before the transaction. Cleanup uses this
UUID v7 rather than generating IDs in SQL.

Each delivery claims one due event immediately before provider work in a short
transaction. The claim reserves five minutes and advances the retry version.
Success and failure writes require that version. Failure keeps the existing
backoff and permanent budget rules without another version increment. A dead
process's claim becomes due again after five minutes; operator requeue also
fences stale outcomes.

`ViewerReads` defines the project-scoped branch union, pull request,
publication history and exact publication reads with typed compound cursor
keys; every viewer read requires caller authorization and returns `None` for
a missing, expired or foreign record.
`ViewerPullRequest.repositories` retains the bound, head and base GitHub IDs
in the domain's `PullRequestRepositories` value. The API uses its shared fork
rule. This fact is independent of build visibility, role and plan.

`AgentSessions` owns project-scoped agent branches, session records, branch
pages and event windows. A branch name is unique in its project, and a name
conflict returns `false` so the service can choose another name. A start locks
the workspace and reads its plan. The service creates the branch when needed,
the session and its first message in one transaction. Session log writes lock
the session and give each message, stop or `sandbox` event its sequence. A
`sandbox` event has no actor and carries the `SandboxEndCause` of its branch's
sandbox. The first message read skips this event. `agent_session` and
`agent_sessions` give each `AgentSession` its activity and its
`latest_turn_login_id`, the login of its stored turn with the greatest start
order, the order that Postgres gives each turn insert, ended turns included,
or `None` before any turn.
`agent_branch_name_exists` checks whether a project has a branch name.
`hide_agent_session_tab`, `show_agent_session_tab` and
`hidden_agent_session_tabs` hide, show and read the tabs that one reader hid.
`agent_branches` returns a newest-first page of a project's branches after an
optional `AgentBranchKey`, each an `AgentBranchRead` with the facts of the
single read. `agent_branch_read` returns an `AgentBranchRead`: the branch, whether GitHub
reported a tip for its name in the linked repository, and its
`BranchPullRequest`. That pull request has the branch as its head and the
linked repository as its head and base. An open one into the start branch
comes first, then any open one, then any other, each by the highest number.
`first_agent_session` returns the `FirstSession` of a branch: the title and
the first message of its oldest session. The read also gives the
`BranchSandboxFact` of the branch: the state and setup step of its sandbox
record that has not ended, or `Lost` when it has none. Its `sandbox_link` is
the `BranchSandboxLink` of that record's current link, the one that no
exchange replaced: the link ID and whether it is online, or none when the
branch has no such record or the record has no link.

The sandbox traits own the branch sandbox records, one for each sandbox of an
agent branch, whose ID is also the connect `sandbox_id`. A branch has at most
one record that has not ended. The module doc of
[`agent_sandboxes`](./src/agent_sandboxes.rs) states the lock order of the
sandbox transactions.
`AgentSandboxes` holds the queries of the API's transactions: the insert of a
`starting` record at setup `cloning` with its `create` job and its first open
interval, the lock of the current record of a branch, the locked list of the
`UnpausedSandbox` records of a workspace with their busy flag, idle time and
session, the pause and the resume with their intervals and jobs, the reader
report, and the `SandboxBinding` that the connect exchange compares with its
code. `AgentSandboxJobs` holds the worker's queries: the job claim with a
lease, the job writes that hold only while the job ID is still the record's,
the end of a record with its cause and its `destroy` job, which also deletes
its waiting runner commands, one `sandbox` event
for each session of a branch, the reads of the idle, lost and renewal passes
and of the reconciler, and the renewal write, which starts a new interval
after the provider timeout ended. `AgentSandboxIntervals` holds the meter's
due intervals, its interval lock and the move of a charge mark. Each interval
ends no later than its timeout end, `PROVIDER_TIMEOUT_SECONDS` after the later
of its start and the record's newest renewal.

`AgentRunnerCommands` holds the runner command queue of each sandbox record.
`queue_agent_runner_command` stores a `NewRunnerCommand`, sealed, in the
caller's transaction, and its commit notifies the replicas with the record ID.
A second command with the command ID of a waiting command of the record
returns `false` and changes nothing. `waiting_agent_runner_commands` reads the
`QueuedRunnerCommand` rows of a record in queue order. The queue holds only
sealed bytes and never the text of a command. A command waits until the first
end of its turn is stored or its record ends.
`delete_waiting_agent_runner_command` removes one row by sandbox and queue ID
when the receiver refuses the send because the turn already ended.

The billing traits persist one customer, one current Checkout session and one
subscription per organization. They retain confirmed seat and metered item
identities, leased seat commands, webhooks and whole-cent overage deliveries.
The maintenance queries take explicit cutoffs and return
counts without owning the retention policy.

Those cutoffs cover magic links, OAuth codes and logins, sessions, rate-limit
counters, connect records, GitHub OAuth flows, terminal webhook deliveries,
publication candidates, expired catalogue grants and collectible blobs. The
magic link, OAuth, session, counter and connect deletes also take a
`PruneBatch`, which bounds one delete statement by a row limit and a timeout.
The store caps them at 1,000 rows and five seconds and applies the timeout
only inside the current transaction. A statement that reaches the timeout
returns `Error::Internal`. `ConnectRetention` holds the code, link and replica
deletes of the connect step of `mkc-api prune`;
[connected machines](../../docs/protocol/cloud/connected-machines-limits.md#retention)
says which rows a cutoff makes eligible. Publication
candidates are unfinished attempts past their deadline and failed attempts
past the age cutoff; ready and expired
publications are never candidates. `PublicationEvents::dead_letter_count`
counts only undelivered dead letters; operator recovery reuses that same store
boundary without touching a provider.
Build queries persist scheduling, reference supersession, attempt leases,
upload grants, bounded logs, mixed history and the check outbox. Query errors
remain `Internal`; services decide eligibility, retry delays and runner
outcomes. `BuildFailure` contains the failure causes of the 0.18.0 runner.
Unrecognized CLI codes use `Exit`.
`Builds::claim_build` locks an organization and one due or expired
candidate. Every running build counts towards the organization's limit of
two. Start, reject, recover or take over the candidate before the transaction
commits. `Builds::take_over_build` replaces the expired lease of a running
publish attempt with recorded launch intent. It returns the same attempt with
its sandbox reference, original deadline and both stream offsets. The worker
can record the sandbox and launch intent and release a matching live lease through `Builds`.
`Builds::requeue_stopped_build` restores a dropped attempt under its live
lease before launch intent. The transaction clears attempt state, removes
the unused grant, and makes the build and its check due immediately.

Claims, lease writes and grant consumption take the same `dyn BuildClock`
guard. They sample it after their ownership locks and
after each transaction retry. A claim rechecks its locked candidate. Renewal
extends from that reading only while the stored expiry is strictly later.
Attempt starts take fresh times under the claim locks. Log writes use the
attempt operation ID and a permanent sequence counter.
`BuildLogs::append_publish_log` also checks the range against the stream's
stored offset and advances it with the append. A range conflict returns the
current offset so the caller can read from that position.
State changes bump checks without ending an active
delivery claim. `BuildReads::build_history` pages both kinds in one statement;
its caller supplies member access. Ready and expired publications keep history
when terminal build pruning clears their nullable build link.
`Builds::build_by_id` is a trusted outbox read; HTTP callers use the scoped
`build` operation. PR observations retain nullable head/base repository IDs
for query-only fork eligibility. Ingest resolves grants by digest and consumes
them with their ready publication in one transaction. The build must be
running on the grant's attempt and both deadlines must be in the future.
Uploads can continue during a lease gap. Completion calls
`BuildUploadGrants::lock_build_grant` before authorization or publication writes.
The query locks the project, build, grant and completion publications in the
[persistence order](../../docs/protocol/cloud/persistence-publication-storage.md#build-and-publication-lock-order).
Consumption keeps those locks through the ready commit. Outcome writes preserve
the documented ranking across concurrent requests.

## Quick Start

```rust
use mkc_domain::ids::UserId;
use mkc_store_interface::error::Result;
use mkc_store_interface::store::{Callback, Store};
use mkc_store_interface::user::User;

/// Read one user in a read-only transaction; an absent row is `None`, not an error.
fn load_user(store: &dyn Store, id: UserId) -> Result<Option<User>> {
    let mut user = None;
    store.read(&mut Callback(&mut |queries| {
        user = queries.user(id)?;
        Ok(())
    }))?;
    Ok(user)
}

/// Write in a serializable transaction; the store retries the callback after a conflict.
fn rename_user(store: &dyn Store, user: &User) -> Result<()> {
    store.transaction(&mut Callback(&mut |queries| queries.save_user(user)))
}
```

## Development

```sh
cargo test -p mkc-store-interface
cargo clippy -p mkc-store-interface --all-targets -- -D warnings
```

An insert with a domain uniqueness constraint pre-checks that constraint
inside the callback, so a retry after a uniqueness race observes the winner
and returns the typed policy outcome instead of a store error. A callback
that can refuse runs through `run_transaction` with an error type that
implements `TransactionError`; `Callback` always commits. Add a query to the trait of the table it reads, and keep the
trait query-only: policy, hashing, clocks and provider calls stay in the
service.

### Key Code

- [agent_sessions.rs](./src/agent_sessions.rs) defines agent branch and session records, the session sort key, the queries for starts and event writes, the branch name check, the hidden tab writes and read, the branch read `agent_branch_read`, the first session read with its `FirstSession`, the newest-first branch page `agent_branches`, the `sandbox` event kind, and the title job's claim of the oldest session with no title, its read of the first message, and the write that fills an empty title. A session lock returns whether it found the row. A separate read returns the session, its activity and the login of its newest stored turn from committed rows.
- [agent_branch_list.rs](./src/agent_branch_list.rs) — `AgentBranchKey`, the creation time and ID that place a branch in its project's newest-first list, and the branch read with its GitHub and sandbox facts: `AgentBranchRead`, its `BranchPullRequest` and its `BranchSandboxLink`, with `AgentBranchRead::key`, the key of a row for the next page.
- [agent_logins.rs](./src/agent_logins.rs) — `AgentLogins`, the login metadata reads, the sealed replacements and the refusal mark, with `StoredAgentLogin`, the sealed login that `agent_login_by_id` returns.
- [agent_turns.rs](./src/agent_turns.rs) binds turns to sandboxes, locates unended turns, and stores their first stop cause and end. `AgentTurnLocation` tells the stop worker which workspace and sandbox record to lock.
- [agent_session_messages.rs](./src/agent_session_messages.rs) reads dispatch candidates, locks branch sessions in ID order, and assigns or drops waiting messages. [agent_session_events.rs](./src/agent_session_events.rs) defines the stored payloads of the turn events, including display paths for changed files.
- [agent_receipt_projection.rs](./src/agent_receipt_projection.rs) defines the receipt cursor, child thread ownership and the queries that apply a runner's receipts to its branch and sessions.
- [agent_sandboxes.rs](./src/agent_sandboxes.rs) — `AgentSandboxes`, the record queries of the API's transactions, with `BranchSandbox`, its state, setup, job and end values, `SandboxEndCause`, `NewBranchSandbox`, `SandboxResume`, `UnpausedSandbox`, `SandboxBinding` and `BranchSandboxFact`.
- [agent_sandbox_jobs.rs](./src/agent_sandbox_jobs.rs) — `AgentSandboxJobs`, the worker's job claims, job writes, record end, `sandbox` events and pass reads, with `SandboxCandidate` and `SandboxRenewal`.
- [agent_sandbox_intervals.rs](./src/agent_sandbox_intervals.rs) — `AgentSandboxIntervals` and `SandboxInterval`, the meter's due intervals, interval lock and charge mark.
- [agent_runner_commands.rs](./src/agent_runner_commands.rs) defines how to queue sealed commands, read them in ID order, and delete one refused command.
- [agent_turns.rs](./src/agent_turns.rs) defines `AgentTurns`. Its `record_agent_turn_end_receipt` records the receipt when the caller publishes a main turn's runner end. Its `agent_turn_end_receipt` reads that published receipt with the ID and ended state of the sandbox that ran the turn.
- [scoped_tokens.rs](./src/scoped_tokens.rs) — `ScopedTokens`, the sealed scoped GitHub tokens of the turns: the running turn of a token digest, the keep write, and the retire, claim, `delete_scoped_token` and delay of the revoke loop, with `RunningTurn`, `KeptScopedToken`, `ScopedTokenWrite`, `ScopedTokenKeep` and `ClaimedScopedToken`.
- [github_token.rs](./src/github_token.rs) — `GitHubTokens`, the members' sealed GitHub grants, their refusal marks and their rotation leases, with `StoredGitHubToken`, `GitHubTokenWrite` and `GitHubTokenRotation`.
- [start_branch.rs](./src/start_branch.rs) — `StartBranches` and `StartBranch`, the Start from list of a project's linked repository and its ordering key.

- [store.rs](./src/store.rs) — `Store`, the three execution modes: `transaction` (serializable, retried up to eight attempts), `read` (READ COMMITTED, read-only) and `autocommit` (one statement, no retry); `Queries`, the union of every query trait a callback receives; `Decision::Rollback`, the policy rejection that commits nothing without a store error; `run_transaction` and `TransactionError`, the shared runner that returns a committed value or a policy refusal and lets the store retry a store failure.
- [Receipt projection queries](./src/agent_receipt_projection.rs) lock runner state rows and claim cursors. `Queries::savepoint` can roll back projection work inside the caller's transaction. [Message queries](./src/agent_session_messages.rs) settle the messages a turn did not consume.
- [error.rs](./src/error.rs) — `Error::Internal`, which keeps the source chain of a database, pool or decoding failure, and `SlugTaken`, the one handled write conflict.
- [user.rs](./src/user.rs), [magic_link.rs](./src/magic_link.rs) and [rate_limit.rs](./src/rate_limit.rs) — `Users`, `MagicLinks` and `RateLimits`, the account, one-use link and admission-window records that `mkc-auth` owns.
- [session.rs](./src/session.rs) — the `Sessions` queries, including `touch`, the conditional activity update that runs through `Store::autocommit`.
- [auth_prune.rs](./src/auth_prune.rs) — `PruneBatch`, the row limit and statement timeout that bound one authentication or connect delete; the store caps them at 1,000 rows and five seconds.
- [connect_code.rs](./src/connect_code.rs) and [connect_link.rs](./src/connect_link.rs) — `ConnectCodes`, the insert, locking read and conditional consumption of one-use connect code digests, and `ConnectLinks`, the link insert, the replacement of the current link of a sandbox and the `LinkState` read with its typed `ServeState`.
- [connect_socket.rs](./src/connect_socket.rs) and [connect_replica.rs](./src/connect_replica.rs) — `ConnectSockets`, the token lookup, the check read, the screen route read, the versioned claim and release and the status writes of the link listener, with the `TokenLink`, `LinkCheck` and `LinkRoute` records, and `ConnectReplicas`, the replica heartbeat with its internal address, the stale sweep and the end of the links of ended sandboxes.
- [connect_retention.rs](./src/connect_retention.rs) — `ConnectRetention`, the `prune_connect_codes`, `prune_connect_links` and `prune_connect_replicas` deletes, each taking an explicit cutoff and a `PruneBatch` and returning its delete count.
- [organization.rs](./src/organization.rs) — `Organizations` with `OrganizationLookup`, the slug-resolved read that reports a retired spelling, and `seat_counts`, the per-kind count of distinct billable users that the billing read and the seat worker share.
- [project.rs](./src/project.rs), [member.rs](./src/member.rs) and [grant.rs](./src/grant.rs) — projects, membership, direct grants and repository/config lookup.
- [api_key.rs](./src/api_key.rs) and [scopes.rs](./src/scopes.rs) — owned API keys, digest lookup, revocation, activity and the typed scope inventory.
- `OAuthLogins` gives the auth service the queries for code consumption, login locking, token rotation and bounded retention. [oauth.rs](./src/oauth.rs)
- [integration.rs](./src/integration.rs) and [github_installation.rs](./src/github_installation.rs) — `Integrations`, the persisted provider account of a user or organization, and `GitHubInstallations` with `InstallationState`.
- [github_repository.rs](./src/github_repository.rs), [github_refs.rs](./src/github_refs.rs), [github_check.rs](./src/github_check.rs), [github_identity.rs](./src/github_identity.rs) and [github_delivery.rs](./src/github_delivery.rs) — `GitHubRepositories`, `GitHubRefs`, `GitHubChecks`, `GitHubIdentities` and `GitHubDeliveries`: the repository bindings, branch and pull request observations, check identities, OAuth flows and the leased webhook delivery queue; [github_state.rs](./src/github_state.rs) holds their finite persisted states.
- [blob.rs](./src/blob.rs) — `Blob`, `PublicationFile` and the `Blobs` queries: the batch reservation calls `project_blobs`, `reserve_blobs` and `insert_publication_files`, the exact `blob_by_key` lookup by hash and incarnation, the idempotent incarnation-fenced `mark_blob_stored` confirmation and the `pending_publication_blobs` read of non-durable hashes.
- [publication.rs](./src/publication.rs) — `Publications`, the lifecycle queries including `ready_publication`, `delete_failed_publication`, the bounded `publication_candidates` read of unfinished and failed attempts, and `expire_publication`, the historical `ready` to `expired` transition that no scheduled cleanup calls; `Publication` and `PublicationState`; and `PublicationFailure`, whose `delivers_failure_check` names the failure kinds that post a failing Changes check.
- [github_retention.rs](./src/github_retention.rs) — `GitHubRetention`, the bounded deletes of expired OAuth flows and terminal webhook deliveries, each taking an explicit cutoff and limit and returning its delete count.
- [publication_event.rs](./src/publication_event.rs) and [publication_changes.rs](./src/publication_changes.rs) — `PublicationEvents`, the check-delivery outbox with `dead_letter_count` and the one-use `CatalogueGrant` queries, and `Changes`, the immutable counts or no-comparison observation.
- [publication_screens.rs](./src/publication_screens.rs) — `PublicationScreens` writes distinct view pairs grouped under one validated path in each `ScreenViews`. The exact membership query takes a `Selection` whose path the caller validates first.
- [viewer.rs](./src/viewer.rs) — `ViewerReads` and its `ViewerBranch`, `ViewerPullRequest`, `ViewerPublication`, `PublicationSummary` and `PublicationPullRequest` rows, with the `BranchKey`, `PullRequestKey` and `PublicationKey` cursor keys and `HistoryFilter`.
- [build.rs](./src/build.rs), [build_log.rs](./src/build_log.rs) and [build_check.rs](./src/build_check.rs) — `Builds`, `BuildLogs` and `BuildChecks`: the build scheduling, lease and outcome queries, the bounded log chunks and the versioned build check outbox; [build_history.rs](./src/build_history.rs) and [build_grant.rs](./src/build_grant.rs) hold `BuildReads` and `BuildUploadGrants`.
- [billing_subscription.rs](./src/billing_subscription.rs) — `BillingSubscriptions`, `BillingSubscription` and `BillingSubscriptionItem`, the subscription and seat-item rows with their separate lifecycle and payment clocks.
- [agent_usage.rs](./src/agent_usage.rs) — `AgentUsageQueries` locks the workspace, finds Stripe periods and saved sandbox slices, and records usage, trial credit, limits and billable overage.
- [agent_credit_holds.rs](./src/agent_credit_holds.rs) — `AgentCreditHolds` and `AgentCreditHold`, the holds of Mokly credits that the model gateway takes before each request on Mokly credits, their sums, their reads, their ends and the prune of expired holds.
- [agent_overage_delivery.rs](./src/agent_overage_delivery.rs) — `AgentOverageDelivery` claims due reports and records outcomes under the same lease.
- [billing_delivery.rs](./src/billing_delivery.rs) — `BillingDeliveries` and `BillingDelivery`, the Stripe webhook queue with its leases and retry state.
- [billing_customer.rs](./src/billing_customer.rs), [billing_checkout.rs](./src/billing_checkout.rs), [billing_seat_command.rs](./src/billing_seat_command.rs) and [billing_state.rs](./src/billing_state.rs) — `BillingCustomers`, `BillingCheckoutSessions`, `BillingSeatCommands` and the finite subscription and failure states.

### Related Docs

- [Agent sessions](../../docs/protocol/cloud/agent-sessions.md)

- [Persistence boundaries](../../docs/protocol/cloud/persistence-boundaries.md)
- [Cloud builds](../../docs/protocol/cloud/cloud-builds.md)
- [Platform model](../../docs/protocol/cloud/platform-model.md)
- [Authentication](../../docs/protocol/cloud/auth-sessions.md)
- [Connected machines](../../docs/protocol/cloud/connected-machines.md) and the [Mokly connect link](../../docs/protocol/mokly-connect-link.md)
- [GitHub App](../../docs/protocol/cloud/github-app.md)
- [GitHub App requests](../../docs/protocol/cloud/github-app-requests.md#the-github-token-of-a-turn)
- [Changes check](../../docs/protocol/cloud/changes-check.md)
- [Retention](../../docs/protocol/cloud/retention.md)
- [Viewer read model](../../docs/protocol/cloud/viewer-read-model.md)
- [Billing workers](../../docs/protocol/cloud/billing-workers.md)
- [Architecture](../../docs/architecture/cloud.md) — the components, their boundaries, and the data flows this crate takes part in.
