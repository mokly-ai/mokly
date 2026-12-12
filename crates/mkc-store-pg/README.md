# mkc-store-pg

The Postgres implementation of the Mokly Cloud persistence contracts. It
implements `Store` and every query trait of `mkc-store-interface` with Diesel
against the schema that `mkc-db` migrates. Construct it once at a composition
root (`mkc-api`, `mkc-catalogue-server` or a test harness) and pass the
`Arc<dyn Store>` to the services; the services depend on the interface crate,
never on this one.

## Responsibilities

Run the SQL, map private rows to the interface records, and enforce the
transaction isolation and retry policy of the `Store` modes.

## What This Crate Does

`PgStoreFactory::connect` opens a bounded connection pool and returns the
store. The pool opens a connection only when a call needs one, up to eight, and
closes each connection at most 90 seconds after its last call. `connect` opens
one connection, so an unreachable database fails at startup.
`PgStoreFactory::connect_stores` opens one such pool and returns `PgStores`:
the platform store and the `RunnerStores` of the runner receiver, which share
its connections. `Store::transaction` runs the callback serializable and retries a
serialization or uniqueness failure with exponential backoff and jitter;
`Store::read` runs read-only at READ COMMITTED; `Store::autocommit` runs one
statement without a transaction envelope. A `Decision::Rollback` commits
nothing and is not an error. Queries return `Error::Internal` with the source
kept or the handled `SlugTaken` conflict, and `Option` for a missing row;
authorization lives in the service callback and is rechecked on every
attempt. The doc comments of each module hold the SQL, the lock order and the
index choices.

Slug writes claim the authoritative registry row before they insert or update
the subject: reusing the same subject's historical claim succeeds and another
subject receives `SlugTaken`, and lookups resolve through the registry and
report whether the requested spelling is retired. The GitHub modules persist
installation and repository bindings, one-use OAuth flow hashes, stable
identities with their login and display name, current branch and pull request
observations and check
identities, and give the delivery worker atomic claims, expired-lease
recovery and fenced completion. Check recording preserves marked rerequests
and rejects identity conflicts. Both Re-run workers use one parent-first
claim for at most 100 marks of one external-ID prefix. It locks
organizations, then projects, in UUID order before the check rows. Busy
parents and checks stay marked. Effects and mark clears commit in the same
transaction. Provider calls remain outside those transactions.
The billing modules persist customers, exact
Checkout sessions, subscriptions, confirmed seat and metered items, leased seat
commands, webhook and overage deliveries with lease checks, and the one
statement that counts distinct active users by their strongest seat kind.

Agent login metadata reads select the ID, the kind and the refusal mark. The
turn login query reads both owners in one statement. Credential replacement
locks the existing ID and writes the kind, key ID and ciphertext together.
The read of one login by ID also selects its owner, agent, key ID and
ciphertext, for the model gateway. It fails on a row whose owner, agent or
kind it does not know.

The agent turn queries insert one row for each turn. The permit check matches
the turn ID and the token digest, and needs no revocation and no end. A
revocation sets its time once and only for a matching digest. An end sets its
time once.

The scoped token queries read a running turn by its unique token digest with
its project and its kept token in one statement. The keep write locks the
turn's row with `FOR UPDATE`. Of two writes that replace the same kept
token, the first wins, and the other token goes in retired, as a token of a
turn that no longer runs does. The
revoke claim takes the oldest tokens that are retired or whose turn has a
revocation, an end or a passed expiry, or whose turn row is gone. It skips
rows that another transaction locks, and moves their next attempt to the end
of the claim. A token row has no foreign key to its turn, so a deletion of the
turn's project or workspace leaves the row for the claim. The delete of a
settled token removes its row by ID.

The GitHub grant queries keep one sealed grant for each member. A new grant
deletes the member's older grant and inserts its row in the caller's
transaction, and the identity's foreign key deletes the grant with the GitHub
identity. A lease take is one conditional update of an unmarked row with no
holder or a lease end at or before the caller's time; a release clears the
holder and the end only where the holder matches. The save locks the row with
`FOR UPDATE` before the service compares and writes, and the plain read takes
no row lock, so a read never waits for a save or a lease. The renewal list
reads unmarked grants saved strictly before the cutoff through a partial
index.

The start branch query lists the default branch of the project's linked
repository first, with its `committed_at` when it has a head, then the
repository's other branches with a head, newest `committed_at` first with null
dates last, then bytewise name, in one statement. Its search compares the lowercased name with
the lowercased text by position, so `%`, `_` and `\` match only themselves.
During a search, the non-default branch whose name equals the text byte for
byte, case included, comes directly after the default branch, whatever its
`committed_at`. The cursor key holds no rank, so the query takes the rank of
the `after` key from the search: default, exact when its name equals the
search, else the other matches.

Screen grant exchange calls the API-owned `consume_screen_grant` function.
It deletes the matching digest for the branch and returns the reader only
if the grant is still valid after the delete locks the row. The API's
publication maintenance task prunes expired grants. The branch screen route
joins the current sandbox, its online link and a replica with a fresh heartbeat.

The connect modules key each one-use connect code by its SHA-256 digest, read
it with `FOR UPDATE` and use it with one conditional update that requires it
unused and unexpired, so a used or expired code changes no row. A link insert
starts offline, the replacement sets the replacement time of the current link
of a sandbox, and the state read maps the stored serve columns to the typed
`ServeState`.

`connect_sandbox.rs` holds the one SQL predicate for the end of a sandbox: a
sandbox ended when no sandbox record with its ID has not ended, so the link of
a sandbox ID with no record counts as ended. The token lookup, the check, the
screen route read, the claim and the end step take the end of a sandbox only
from this predicate. The claim refreshes the
replica heartbeat and its address and claims the link row in one statement.
Each claim stores a later change time than the row holds, also when the clock
moves back. The release and the serve and branch writes share one condition:
they change the row only when the replica and the claim time still match. The
release writes the final serve and branch values and the offline state in
that one update. The serve write replaces the four serve columns. The goodbye
write takes the link ID alone, also after the release, and keeps the first
goodbye time. A heartbeat writes the current address of the replica, never
moves the stored heartbeat back, and creates the row of a replica again after
the row was deleted. The screen route read joins an online, current link of a
running sandbox to the row of its replica, and returns the replica and its
stored address. An older replica row with no address gives no address. The
sweep locks the stale heartbeat rows that an online link names before it marks
their links offline. It locks no row of a stopped replica that no online link
names. The end step sets the end time on each link of an ended sandbox that has
none yet.

The publication modules enforce the conditional lifecycle transitions, the
ready-identity uniqueness, exact path-to-hash reads, one-use grants and
incarnation-fenced collection. Blob rows are keyed by project and hash, so
equal bytes in two projects have separate incarnations and durability, and
every reference-releasing query locks the referenced blobs in one canonical
order before its cascade runs. Reservation inserts or locks each blob row in
the same order, at most 1,000 rows per statement. Releasing the files of a
ready publication is refused, so a published catalogue keeps its file list
until its project or workspace is deleted. The outbox queries return due
events, optionally scoped
to one project before the batch limit, and fence retries and requeues with a
version. Retention candidates are unfinished attempts past their deadline and
failed attempts past the age cutoff, never ready or expired rows. Retention and
collection candidates are bounded reads whose predicates match partial
indexes. Auth, connect and GitHub cleanup receive explicit cutoffs and row
limits and return bounded delete counts; services own those windows. Each auth
and connect cleanup delete also sets a transaction-local `statement_timeout`
from its `PruneBatch`, so a slow delete or a lock wait fails with
`Error::Internal` instead of running on. Each connect delete removes the
oldest eligible rows first. The code delete matches the code-expiry index, the
link delete matches the partial index ordered by the earlier of the replacement
and end times and then by link ID, and the replica delete skips a replica that
a link names. GitHub cleanup uses
the flow-expiry index and a terminal-delivery partial index and never deletes
pending or processing deliveries.

Each delivery claims one due event immediately before provider work in a short
transaction. The claim reserves five minutes and advances the retry version.
Success and failure writes require that version. Failure keeps the existing
backoff and permanent budget rules without another version increment. A dead
process's claim becomes due again after five minutes; operator requeue also
fences stale outcomes.

The viewer modules page in SQL with complete ordering keys: one statement per
list returns the branch union or the pull requests with each reference's
newest attempt, newest build, and latest ready publication, history includes
failed and expired rows with their Changes observations except the unfinished
and failed uploads of a build, which the build stands for, and an exact read
excludes expired and foreign records. The newest-attempt probes and the
`listHistory` statement also skip failed `superseded` replay attempts, which
another publication of the same identity stands for. `listPublications` and
exact reads keep them.
The share-selection query compares the SHA-256
digest and the full path of a stored `screen_path`.

The agent session queries store project-scoped agent branches and their
sessions. Branch insertion handles a project/name conflict without aborting
the transaction. Session lists join the agent branch by name and use the
complete newest-first key. Messages and their events commit together, and
session row locks protect sequence allocation. The exact and the paged session
reads take each session's activity, its last sequence and the login of its
stored turn with the greatest `start_order`, from one statement.
A name check reads whether a
project has an agent branch of a given name. A hide keeps the first hide time
of a tab, a show of a shown tab changes nothing, and one read returns the
hidden tabs of a reader among given sessions. The branch read and the paged
branch list share one statement, `branch_read.sql`, with an optional branch ID
or a newest-first keyset page of the project's branches. It joins the project's linked repository, the stored tip of
the branch's name, the branch's pull request by head ref, the branch's
sandbox record that has not ended, and that record's current link, the one that
no exchange replaced. A `sandbox` event writes its `sandbox_cause` with an empty
actor. The first message read skips this event. The first session read gives
the title and the first message of a branch's oldest session. A title
claim holds the oldest session with no title and no live claim, and skips a
session that another transaction locked. A title write fills only an empty title
and ends the claim. Only the write sends a live notice.

The sandbox record queries keep at most one record that has not ended for each
branch: an insert into a branch that has one inserts nothing and returns
`false`. Its conflict target names the predicate of the partial unique index as
a literal, because Postgres matches a bound parameter of a generic plan to no
partial index. An insert, a resume, a pause and an end open or close the
record's interval in the same transaction, and an end also deletes the record's
waiting runner commands there. A close never sets an end before
the interval's start or after its timeout end: the later of its start and the
record's newest renewal, plus `PROVIDER_TIMEOUT_SECONDS`. The limit's lock and
the idle pass share `activity.sql`. A sandbox is busy while it starts, runs
a turn, or has a message that waits for a turn. Its idle time begins at the
latest of its start, its reader report, the event at the last
sequence of each session of its branch and its branch's newest turn end. The limit locks the unpaused
records of a workspace with `FOR UPDATE OF`. A job claim takes the due jobs with
`FOR UPDATE SKIP LOCKED`, the never claimed ones first and then the oldest
claim, and each job write changes the record only while its job ID still
matches. The worker's read of one record by its ID returns an ended record
too. A job finish turns a `starting` record `running` only after its setup is
done. A reader report and a renewal never move a time back. A renewal locks
its record before its interval writes, and a renewal after the timeout end
closes the open interval at that end and opens a new one at the renewal. The
interval queries list the open intervals with at least one uncharged second
before their timeout end and the closed intervals with uncharged time, and
move a charge mark only forward and never past the interval's end.

`RunnerStores::bind` returns the durable `runner-receiver` store of one
sandbox record, `PgRunnerStore`, on the pool of the platform store. Each
runner checkpoint names its record. The bound store reads and writes only the
checkpoints of its record: another record's checkpoint reads as none, and a
write to a runner ID whose checkpoint belongs to another record fails and
changes nothing, which the receiver reports as `StoreError`. A write runs at
READ COMMITTED: it locks the runner's checkpoint with `SELECT ... FOR NO KEY UPDATE`,
reads the newest committed state after the lock wait, and commits the new
state with any new receipt. So two writers of one runner do not conflict, and
no session lock is needed. A commit that fails with a serialization or
uniqueness error is retried, and the retry reuses the computed transition only
while the locked state is unchanged. A runner's first write also writes its
sandbox record, with no change, before it inserts the checkpoint.
`lock_sandbox_receipt_runners`, the lock of the finalizer that ends the turns
of records, locks the records `FOR NO KEY UPDATE` before it reads their
checkpoints. So a serializable finalizer whose snapshot is older than a
runner's first write fails on that record lock with a serialization error,
and its retry finds the runner. The transaction that stores the first end of a
turn also deletes the waiting runner commands of that turn of the record.
When the projector publishes a main turn's runner end, it records
`end_runner_id` and `end_receipt_id` on the turn in the same transaction.
The turn end query uses that pair to find the published receipt through
`agent_runner_receipts_position`. It also returns the sandbox record ID
and whether that record ended. A turn with a null reference has no receipt
for the diff read.

The runner command queue stores sealed commands with an identity ID that gives
the queue order. An insert whose command ID the record already has inserts
nothing and returns `false`; its trigger notifies `mkc_runner_command` with the
record ID after the commit.
The pump can delete one refused command by sandbox and queue ID.

Build persistence serializes claims and starts through an organization row
lock. It counts every running build in a fresh statement and skips locked
candidates. The limit of two applies across the organization's projects at
READ COMMITTED. Start, take over or recover the claimed row in the same
transaction. A candidate read alone reserves no work after commit.
Takeover replaces the expired lease of a running publish step
that has launch intent for its attempt operation. The attempt, grant,
deadline and log stay. Sandbox recording, launch intent and lease release
use the matching live lease.
The clean-stop requeue locks the project and build before reading the lease
clock. It restores the attempt count, deletes the unused grant and attempt
log, and bumps the check. It keeps the permanent log sequence.

Logs lock their build and allocate permanent sequences. Each chunk stays
whole, with up to 256 KiB in the head and up to 768 KiB in the rolling
tail. A publish append checks the operation ID and the current stream offset.
The insert and offset update share a SQL statement. A range conflict returns
the persisted offset for that stream. A new attempt clears the sandbox
reference and starts both offsets at zero. Attempt cleanup preserves the
permanent sequence counter.

Upload consumption locks the
project, build, grant and completion publications in that order. Completion
takes these locks before its first publication write. The project key-share
lock covers the branch alias foreign key; publication locks also cover a ready
identity winner. Consumption then finds those locks already held, so
cancellation and a ready completion have one winner. Claims, lease writes
and grant consumption use the shared `BuildClock` guard.
They sample it after all required ownership locks and again after transaction
retries. Claims recheck the locked candidate. Renewal requires a stored expiry
strictly later than its fresh reading and extends from that reading.
Consumption checks the grant and deadline against its fresh reading. The
grant must belong to the running attempt. Uploads can finish during a lease
gap. Equality is expired. Renewal cannot restore an expired lease.
Ranked outcomes survive concurrent lower-ranked answers. Ending-attempt
cleanup selects unfinished build uploads from the stored start time, pre-locks
all affected blobs in canonical order, releases references and records failed
events in the same build-transition transaction. Supersession pre-locks all
affected publications across its build batch before any blob. Cancellation
and supersession
use the same query as finalization and lease recovery. Events use the UUID v7
reserved by the upload caller before admission; SQL generates no event IDs. Check bumps preserve
a separate five-minute claim; attempts fence both outcomes and success
acknowledges only the claimed state version. Terminal pruning deletes failed
uploads under the canonical blob lock order and cascades build children.
It locks grants and every linked publication before blobs, including retained
ready and expired rows. It selects a bounded candidate batch first and locks
their projects in UUID order before the builds and supersession links.
This also serializes pruning and parent deletion. Parent deletion locks its
organization when needed,
all projects, builds, grants and publications before its blob pre-locks.

Publication metadata reads and writes use `base_sha` to identify comparisons.
The private row keeps the unused `comparison_path` column for deploy rollback.
New rows leave it null, and metadata updates do not write it.

The Postgres integration module under `src/_tests_/build_pg` uses the actual
private query implementation with two overlapping READ COMMITTED connections.
It checks blocked writes with `pg_blocking_pids` before releasing the first
transaction. Each test owns one `mkc-test-pg` schema. The publications worker
and webhook scheduling now use these queries. PR mappings retain nullable
head and base repository IDs for the fork rule.
Viewer PR reads return these
IDs and the bound repository's GitHub ID in the existing SQL statement.
The API applies the shared domain rule; this adapter adds no eligibility policy.

## Quick Start

```rust
use std::sync::Arc;

use mkc_store_interface::error::Result;
use mkc_store_interface::store::Store;
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;

/// Connect the Postgres store once and share it as `Arc<dyn Store>`.
fn connect(database_url: &str) -> Result<Arc<dyn Store>> {
    PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect(database_url)
}
```

A process that also runs `runner-receiver` connects both stores on one pool and
binds a runner store to the sandbox record of each runner channel:

```rust
use std::sync::Arc;

use mkc_store_interface::error::Result;
use mkc_store_pg::connection::{PgStoreFactory, PgStores, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use runner_receiver::RunnerStore;
use uuid::Uuid;

/// The platform store and the runner store of one sandbox record, on one pool.
fn connect_runner(database_url: &str, sandbox: Uuid) -> Result<Arc<dyn RunnerStore>> {
    let PgStores { store: _, runners } = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect_stores(database_url)?;
    Ok(runners.bind(sandbox))
}
```

Migrate before you connect: `mkc-api` and `mkc-catalogue-server` run the
`DieselMigrations` runner of `mkc-db` first.

## Development

```sh
cargo test -p mkc-store-pg
cargo clippy -p mkc-store-pg --all-targets -- -D warnings
MKC_TEST_DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  cargo test -p mkc-store-pg --test maintenance -- --nocapture
```

The integration tests need Postgres 16 and `psql`, read
`MKC_TEST_DATABASE_URL` (default
`postgres://postgres:postgres@localhost/mkc_test`) and run each test in its
own `mkc-test-pg` scratch schema, so a test never reads another test's rows.
The agent session notice tests, also those of the GitHub branch and pull
request writes, start an `mkc-live-pg` relay and read the live notices that
their committed writes send.
An unreachable database fails when `MKC_TEST_DATABASE_URL` or `CI` is set;
only an unconfigured developer machine skips, with a printed reason.
Developers with Docker can start the root Compose file. Add a query to the
module that owns its table, and keep it query-only: policy, hashing, clocks
and provider calls stay in the service.

### Key Code

- [Agent session queries](./src/agent_sessions/mod.rs) store and read agent branches, page their sessions, read the start plan, and write the event log. [Branch queries](./src/agent_sessions/branches.rs) also check whether a branch name is taken, read a branch or a newest-first page of the project's branches with the same GitHub and sandbox facts through [branch_read.sql](./src/agent_sessions/branch_read.sql), read the first session, [tab queries](./src/agent_sessions/tabs.rs) hide, show and read the tabs that each reader hid, and [title queries](./src/agent_sessions/titles.rs) claim the oldest session with no title, read its first message and fill its empty title.
- [Agent login queries](./src/agent_logins.rs) read login metadata, replace credentials under new IDs in a transaction, record the first refusal for an ID, and read one sealed login by ID for the model gateway.
- [Agent turn queries](./src/agent_turns.rs) insert turn rows, check their tokens, lock unended turns, record the first stop cause and end, and read the runner receipt of a turn's first end. [Deadline queries](./src/agent_turn_deadlines.rs) locate turns that reached the cap or whose tokens expired.
- [Receipt projection queries](./src/runner/projection.rs) lock the sandbox records and then their runner state rows for finalization, claim cursors and read receipts in order. They store child thread ownership with the original ID bytes and record the current sandbox's commit count. [Dispatch candidates](./src/agent_sessions/dispatch.sql) select the running sandboxes with waiting sessions.
- [Session reads](./src/agent_sessions/reads.rs) give unended turns precedence when finding activity, and [read.sql](./src/agent_sessions/read.sql) gives the exact and the paged read the activity, the last sequence and the newest stored turn's login in one statement. The [session lock](./src/agent_sessions/mod.rs) returns an existence result from one statement. [Message queries](./src/agent_sessions/messages.rs) read, assign and drop waiting messages. One settlement write handles unused assignments and late refusals. [Session event queries](./src/agent_sessions/events.rs) give each event a sequence and store the typed turn payloads.
- [Sandbox record queries](./src/agent_sandboxes/mod.rs) — [records.rs](./src/agent_sandboxes/records.rs) implements `AgentSandboxes`, [jobs.rs](./src/agent_sandboxes/jobs.rs) with [passes.rs](./src/agent_sandboxes/passes.rs) implements `AgentSandboxJobs`, [intervals.rs](./src/agent_sandboxes/intervals.rs) implements `AgentSandboxIntervals`, [activity.rs](./src/agent_sandboxes/activity.rs) and [activity.sql](./src/agent_sandboxes/activity.sql) give the busy and idle facts of the limit and the idle pass, and [columns.rs](./src/agent_sandboxes/columns.rs) maps the text columns, the event cause included.
- [Sandbox record tests](./tests/agent_sandboxes_tests.rs) check the inserts, locks, pauses, resumes, ends, reader reports, limit facts, job claims, fenced job writes, `sandbox` events, pass reads and intervals against Postgres; the [branch read tests](./tests/agent_sessions/branch_read_tests.rs) check the sandbox fact, the [branch link tests](./tests/agent_sessions/branch_link_tests.rs) the current link of the record, the [sandbox notice cases](./tests/agent_sessions/sandbox_notice_cases.rs) the record notices, and the [connect record tests](./tests/connect/record_tests.rs) the end of a link whose record ended or is missing.
- [Runner command queries](./src/agent_runner_commands.rs) implement `AgentRunnerCommands`, the queue write that a repeated command ID leaves unchanged and the queue-order read, and give the runner store and the end of a record their deletes. The [queue tests](./tests/agent_sandboxes/commands_tests.rs) check them against Postgres.
- [Agent credit hold queries](./src/agent_credit_holds.rs) insert, read and delete the holds of Mokly credits with the credits that each one takes, sum the live pool holds of a workspace and the live trial holds of a payer, and prune the holds of a workspace and of a payer that expired before a cutoff.
- [Scoped token queries](./src/scoped_tokens/queries.rs) implement `ScopedTokens`: the running turn read of [running_turn.sql](./src/scoped_tokens/running_turn.sql), the keep write under the turn's row lock in [keep.rs](./src/scoped_tokens/keep.rs), the revoke claim of [claim.sql](./src/scoped_tokens/claim.sql), and `delete_scoped_token`, the delete of a settled token's row; [rows.rs](./src/scoped_tokens/rows.rs) holds the row mapping. The [scoped token tests](./tests/scoped_tokens_tests.rs) check them against Postgres.
- [GitHub grant queries](./src/github_token.rs) replace a member's sealed grant, read and lock it, take and release its rotation lease, write rotated tokens, mark a refusal, and list the grants to renew; [github_rows/token.rs](./src/github_rows/token.rs) holds the row mapping.
- [start_branch.rs](./src/start_branch.rs) and [start_branch.sql](./src/start_branch.sql) — the `listStartBranches` rows: the default branch first, then the observed branches that GitHub did not delete, newest `committed_at` first with null dates last, then bytewise name, with the optional name search, which puts the branch whose name is exactly the search text directly after the default branch and takes the exact rank of the `after` key from the search.
- [Agent turn tests](./tests/agent_turns_tests.rs) check permits, payers, revocations and ends against Postgres, and the [sealed read tests](./tests/agent_logins/sealed_read_tests.rs) check the sealed login read.
- [Runner store](./src/runner/mod.rs) — `RunnerStores`, whose `bind` returns the `RunnerStore` of one sandbox record; [store.rs](./src/runner/store.rs) holds the bound store and its READ COMMITTED write loop, and [state.rs](./src/runner/state.rs) the checkpoint and receipt SQL that filters on the record, with the write of the record at a runner's first write. The [runner store tests](./tests/runner_store_tests.rs) check the binding, the pool, the end of a turn, the receipts, and the retry of a finalizer whose snapshot is older than a runner's first write against Postgres through `runner-receiver`.
- [Store errors](./src/store_error.rs) — `log_and_convert`, which logs the safe chain of a store failure once and returns the opaque error of an agent-runner store adapter. The runner store, both model gateway stores, the gateway's usage sink and its request hooks use it.

- [connection.rs](./src/connection.rs) — `PgStoreFactory`, `PgStores` and the pool of up to eight connections with a five-second acquisition wait; it implements the transaction, read and autocommit modes of `Store`.
- [transaction.rs](./src/transaction.rs) — one attempt: serializable for platform writes, READ COMMITTED for the runner store's writes, READ COMMITTED read-only for reads; a `Decision::Rollback` is not an error, and a query error rolls back with its source kept.
- [retry.rs](./src/retry.rs) — `Backoff`, eight attempts on serialization and uniqueness failures with base delays 5, 10, 20, 40, 80, 160 and 250 ms plus uniform jitter up to the delay.
- [runtime.rs](./src/runtime.rs) — `Runtime`, the injected sleep and jitter the retry policy uses, and the native `SystemRuntime`.
- [queries.rs](./src/queries.rs) — `PgQueries`, the borrowed transaction connection that implements `Queries`. Its savepoint rolls back failed work and lets a serialization conflict retry the enclosing transaction.
- [user.rs](./src/user.rs), [magic_link.rs](./src/magic_link.rs) and [rate_limit.rs](./src/rate_limit.rs) — the account, one-use link and admission-window queries that `mkc-auth` calls.
- [desktop_grant.rs](./src/desktop_grant.rs) — desktop grant insertion, `SELECT FOR UPDATE` for service-owned challenge checks, conditional unused and unexpired consumption, and expiry-based pruning.
- [desktop_grant_tests.rs](./tests/desktop_grant_tests.rs) — Postgres concurrency, expiry, inherited deadline, replay and inclusive retention checks in isolated schemas.
- [connect_code.rs](./src/connect_code.rs) and [connect_link.rs](./src/connect_link.rs) — the connect code insert, `SELECT FOR UPDATE` read and conditional one-use consumption, and the link insert, the replacement of the current link of a sandbox and the read of its state.
- [connect_socket.rs](./src/connect_socket.rs), [connect_replica.rs](./src/connect_replica.rs) and [connect_sandbox.rs](./src/connect_sandbox.rs) — the token lookup, the check read, the screen route read, the claim that refreshes the heartbeat and the address in the same statement, the versioned release and the status writes; the heartbeat upsert with the address, the stale sweep and the end step; and `sandbox_ended`, the one SQL predicate for the end of a sandbox.
- [connect_tests.rs](./tests/connect_tests.rs) — Postgres checks of the code row lock, one-use consumption before the exclusive deadline, the replacement of the current link and the mapping of each stored serve state.
- [listener_tests.rs](./tests/connect/listener_tests.rs), [release_tests.rs](./tests/connect/release_tests.rs), [heartbeat_tests.rs](./tests/connect/heartbeat_tests.rs), [route_tests.rs](./tests/connect/route_tests.rs) and [sweep_tests.rs](./tests/connect/sweep_tests.rs), modules of `connect_tests.rs` that share its [fixture](./tests/connect/fixture.rs) — Postgres checks of the claim versions, the fenced release and its final status values, the status writes, the lifecycle flags of the token lookup and the check, the address that each claim and heartbeat writes, the filters of the screen route read, the heartbeat boundary of the sweep and the replica rows that it locks, the heartbeat that recreates a deleted replica row, and the end step.
- [session.rs](./src/session.rs) — session rows and `touch`, one conditional UPDATE whose predicate rechecks staleness, run through `Store::autocommit`.
- [auth_prune.rs](./src/auth_prune.rs), [magic_link_retention.sql](./src/magic_link_retention.sql), [desktop_grant_retention.sql](./src/desktop_grant_retention.sql), [session_retention.sql](./src/session_retention.sql) and [rate_limit_retention.sql](./src/rate_limit_retention.sql) — `configure_batch`, which sets the transaction-local `statement_timeout` of a `PruneBatch` and caps its row limit at 1,000, and the bounded authentication deletes that each remove at most that many eligible rows.
- [connect_retention.rs](./src/connect_retention.rs), [connect_code_retention.sql](./src/connect_code_retention.sql), [connect_link_retention.sql](./src/connect_link_retention.sql) and [connect_replica_retention.sql](./src/connect_replica_retention.sql) — the bounded `ConnectRetention` deletes, each after `configure_batch`, of expired codes, replaced or ended links and stale replicas that no link names.
- [connect_retention_tests.rs](./tests/maintenance/connect_retention_tests.rs) — Postgres checks of the inclusive cutoff, used and unused codes, replaced and ended links, the replica that a link names and oldest-first batches.
- [organization.rs](./src/organization.rs) — organization rows and `claim_slug`, which claims the registry row before the write; a claim is current when it equals the stored slug, so no current flag exists. `seat_counts` is the one statement that counts distinct active users by their strongest role.
- [project.rs](./src/project.rs), [member.rs](./src/member.rs), [grant.rs](./src/grant.rs) and [token.rs](./src/token.rs) — the project rows with their slug claims, the membership, direct-grant and publishing-token queries.
- [integration.rs](./src/integration.rs) — reads and writes the one GitHub integration row per user or organization; the migration defines the generated parent columns and the cascade.
- [github_installation.rs](./src/github_installation.rs), [github_repository.rs](./src/github_repository.rs), [github_refs.rs](./src/github_refs.rs), [github_check.rs](./src/github_check.rs), [github_identity.rs](./src/github_identity.rs) and [github_delivery.rs](./src/github_delivery.rs) — the installation and repository bindings, branch and pull request observations, check identities, hashed OAuth flows and the leased delivery queue; [github_rows/](./src/github_rows/) holds their row mappings.
- [GitHub identity tests](./tests/github_identity_tests.rs) check against Postgres that each save of a GitHub identity replaces its display name, and that a save with no name clears it.
- [billing_customer.rs](./src/billing_customer.rs), [billing_checkout.rs](./src/billing_checkout.rs), [billing_subscription.rs](./src/billing_subscription.rs), [billing_seat_command.rs](./src/billing_seat_command.rs) and [billing_delivery.rs](./src/billing_delivery.rs) — customer upserts, Checkout reservation and completion, subscription and seat-item upserts, leased seat commands and the Stripe delivery queue with lease fencing; [billing_rows/](./src/billing_rows/) holds their row mappings.
- [agent_usage/](./src/agent_usage/) — workspace and trial credit locks, Stripe pool and sandbox interval lookups, usage ledger inserts and period totals, saved limits, and overage outbox writes.
- [agent_overage_delivery.rs](./src/agent_overage_delivery.rs) — due report claims and outcome updates that require the same lease.
- [publication.rs](./src/publication.rs), [retention_candidates.sql](./src/retention_candidates.sql) and [garbage_candidates.sql](./src/garbage_candidates.sql) — the conditional lifecycle transitions; `expire_publication`, the historical transition that also deletes the publication's grants and screen selections and that no scheduled cleanup calls; `delete_failed_publication`; and the bounded reads of unfinished and failed attempts and collectible blobs, whose predicates match their partial indexes.
- [github_retention.rs](./src/github_retention.rs), [github_oauth_retention.sql](./src/github_oauth_retention.sql) and [github_delivery_retention.sql](./src/github_delivery_retention.sql) — the bounded `GitHubRetention` deletes of expired OAuth flows and terminal webhook deliveries.
- [publication_event.rs](./src/publication_event.rs) and [pending_publication_events.sql](./src/sql/pending_publication_events.sql) — the check-delivery outbox: due events with the optional project scope, version-fenced retries and requeues, the dead-letter count and the one-use grant queries.
- [blob.rs](./src/blob.rs) and [blob_reservation.rs](./src/blob_reservation.rs) — blob reservation, whose batch calls send at most 1,000 rows per statement in canonical order, the project-scoped and exact lookups, the durability marker confirmation that keeps its first timestamp, and the fenced collection queries.
- [blob_locks.rs](./src/blob_locks.rs) — the canonical pre-lock queries: publication release, failed build upload pruning, and project and organization deletion lock every referenced blob in ascending project and hash order before their cascades run.
- [build queries](./src/build/mod.rs), [log queries](./src/build_log/mod.rs) and [build_check.rs](./src/build_check.rs) — the build scheduling, claim, start, lease, supersession and outcome statements, the log appends with their locked per-build sequence allocator, and the build check state bumps, live claims and retry-fenced delivery outcomes.
- [build schema tests](./src/_tests_/build_pg/schema_tests.rs) — check lifecycle constraints and undo dependent failure-cause migrations before checking the original build defaults.
- [publication_screens.rs](./src/publication_screens.rs) — inserts grouped screen views in batches of up to 1,000 rows. The sharing query compares `sha256(convert_to(screen_path, 'UTF8'))` with the trigger-filled `screen_hash` and checks the full path.
- [viewer/branches.rs](./src/viewer/branches.rs) and [branches.sql](./src/viewer/branches.sql) — the `listBranches` union of the bound repository's `github_branches` observations with the project's publication branches, default first then bytewise name, with each branch's newest attempt and latest ready publication in the same statement.
- [viewer/pull_requests.rs](./src/viewer/pull_requests.rs) and [pull_requests.sql](./src/viewer/pull_requests.sql) — the `listPullRequests` rows from the bound repository's `github_pull_requests`, open first then newest observation, with the same newest-attempt and latest-ready columns.
- [viewer/newest_publication.rs](./src/viewer/newest_publication.rs) — the nullable newest-attempt columns that both reference lists fill through one lateral one-row probe per reference; [viewer/newest_build.rs](./src/viewer/newest_build.rs) holds the matching newest-build columns.
- [viewer/publications.rs](./src/viewer/publications.rs) and [publication.sql](./src/viewer/publication.sql) — history pages and exact publication reads through one optional-ID statement that joins the admitted PR number to its `github_pull_requests` observation; an exact ID excludes expired rows.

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
