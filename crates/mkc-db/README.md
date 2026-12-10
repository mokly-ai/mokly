# mkc-db

The platform database schema and migration runner of Mokly Cloud. The crate
embeds the Diesel migrations, applies them, reports migration readiness and
holds the generated schema that `mkc-store-pg` queries through. Depend on it
from a composition root that must migrate before it serves (`mkc-api`,
`mkc-catalogue-server`), from a Postgres adapter, or from an integration test
that migrates its own scratch schema. It owns no queries and performs no
product authorization.

## Responsibilities

Own the immutable migration pairs, their checksums in the migration lock, the
generated schema and migration execution.

## What This Crate Does

`MigrationRunner::migrate` applies the pending embedded migrations under a
Postgres advisory lock, so concurrent process starts serialize and each
migration applies once. `MigrationStatus::is_current` reports whether
migrations are pending without applying them; `PooledMigrationStatusFactory`
gives it a one-connection pool separate from the product-query pool, and the
API's `/v1/health` reads it. `schema` is the Diesel schema generated from a
migrated database and split into table groups, so that every generated file
stays below the line cap.

Migrations are append-only. Each migration is a `<YYYYMMDDHHMM>_<description>`
directory with an `up.sql` and a `down.sql` that reverses it, and
`migration-lock.txt` records the checksum of every SQL file.
`cargo xtask migration-immutability` fails when a file listed in the lock on
`origin/main` changes, so a merged migration is frozen: change a schema with
a new migration, never by editing SQL that has merged. There are no seed
migrations; scripts and fixtures create data through the API after migrating.
When you edit an unmerged migration that a local database has already
applied, use a fresh disposable database.

`mkc_live_notice(project, kind, id, sequence)` lets a trigger send a live
notice in its write transaction. Postgres delivers the notice after commit.
Build triggers call it on build and log chunk inserts. A build update calls
it when a field of the build view or the stored log completion flag changes.
See [Build notices](../../docs/protocol/cloud/cloud-build-api.md#live-notices).
Agent branch, session and event triggers call it for the writes listed in
[Agent session notices](../../docs/protocol/cloud/agent-sessions-notices.md).
A sandbox record trigger sends the `agent-branch` notice of the record's branch
on each insert and on each update that changes its state or its setup step.
GitHub branch and pull request triggers send an `agent-branch` notice for
each agent branch whose read a stored branch tip or pull request changes.
Link triggers call `mkc_live_notice` on each link insert and on each update
that raises `connect_links.notice_sequence`. They own that sequence: an insert
sets 0, an update that changes a
[link notice](../../docs/protocol/cloud/connected-machines.md#notices) value
adds one, and a direct write has no effect.

The agent branch table holds each project's unique branch names, start
branches and creators. Session rows reference their project and agent branch,
and hold a nullable title. The nullable `title_claimed_until` column holds the
end of a title worker's claim on a session with no title. The partial index
`agent_sessions_untitled` orders the sessions with no title by `created_at`
and `id`, for the claim of the oldest one. The session notice trigger compares
no claim column, so a claim sends no notice. Message and stop events retain
actor IDs and names from the time of each action. The runner tables hold a
checkpoint for each runner, which names the sandbox record of the runner, and
a receipt for each event in its stream. Deleting a sandbox record deletes its
checkpoints and their receipts. Project deletion removes the branches,
sessions, sandbox records and runner records.

The agent login table holds one encrypted credential of each agent for
each user or organization. Subscriptions belong to users. Deleting a
user or organization deletes its logins. Each refusal record has both
a time and a reason. Logins start without a refusal.

The branch sandbox table holds one record for each sandbox of an agent branch.
Its ID is also the connect `sandbox_id` and the provider's sandbox ID. A record
is `starting`, `running`, `paused` or `ended`, with a setup step of `cloning`,
`starting-screens`, `installing` or `done`, and an ended record keeps its end
time and cause. Checks keep the start time present exactly while the record is
`starting` or `running`, the reader time only beside it, a `running` record's
setup at `done`, the job kind and job ID together, and a claim only on a job.
The partial unique index `agent_branch_sandboxes_current` keeps at most one
record that has not ended for each branch. Partial indexes serve the job claim
and the unpaused records. A record references its branch and its trigger
session, and deleting either deletes it. The interval table holds one row for
each unpaused period of a record, with its charge mark. A partial unique index
keeps one open interval for each record, and a partial index serves the due
intervals. Session events allow the kind `sandbox`, which has no actor and
exactly one end cause. The rollback of this migration deletes the `sandbox`
events before it restores the actor columns.

The runner command table holds the sealed runner commands that wait for the
runner of a sandbox record, in the order of an identity ID: the record, the
command ID, which is unique for the record, the turn ID, the ID of the sealing
key, the sealed bytes and the queue time. None of the three texts is empty. An
index serves the commands of one turn of a record, and deleting a record
deletes its commands. An insert trigger sends the record ID on the Postgres
channel `mkc_runner_command`. Postgres delivers it after the commit, so a
rolled-back insert sends nothing. The migration deletes every runner
checkpoint before it binds the checkpoints to sandbox records and drops the
sessions' `runner_id`, and its rollback deletes them again before it restores
that column.

The agent turn table holds one row for each turn of a session. A row holds
the login ID and the digest of the turn token, the start and the expiry.
Nullable times record the token's revocation and the turn's end. The expiry
follows the start, and neither the login ID nor the digest is empty. The
digest is unique. The nullable `github_grant_id` names the starter's GitHub
grant, and it becomes null when the grant goes. Each turn also holds its
sandbox record, model, effort and optional stop cause. Deleting the session
or the sandbox record deletes its turns. Messages hold their selected model
and effort, an optional turn ID and an optional drop time. Turn events hold
typed payloads in the session event table's JSONB column.

The turn GitHub token table holds each scoped GitHub token of a turn, sealed
with the key ring of `MKC_SECRET_KEYS`, with the digest of the user token that
made it, GitHub's optional expiry and its creation time. A retirement time
marks a token that its turn no longer keeps, so the revoke loop revokes it.
The revoke loop's failed attempts and its next due time follow. A unique
partial index keeps at most one token that is not retired for each turn, and
an index orders the rows by creation for the revoke loop. The turn ID has no
foreign key, because the seal binds it and a row must outlive its turn. So a
deletion of the turn, its session, its project or its workspace leaves the
row. The revoke loop deletes each row when it settles its token, so the table
holds only the tokens that the loop has not settled.

The credit hold table holds one hold of Mokly credits for each running model
request, keyed by the gateway's request ID: the workspace, the payer, the turn,
whether the hold takes the trial credit, a positive amount, the start and an
expiry after the start. Deleting the workspace deletes its holds. A project
delete keeps them, because the hold names no turn row, so a late answer still
finds its payer.

The hidden tab table holds one row for each reader and session whose tab the
reader hid, with the time of the hide. Deleting the session or the user
deletes the row.

The GitHub grant table holds at most one sealed grant for each user: the
user token, its refresh token and its expiry, sealed with the key ring of
`MKC_SECRET_KEYS`, with the time of the newest tokens. It references the
user's GitHub identity, so deleting the identity or the user deletes the
grant. A refusal time marks a grant that GitHub refused to refresh. The
rotation lease is a holder ID and an end time, set together or both null. A
partial index on the time of the newest tokens serves the renewal list of the
unmarked grants. The GitHub identity keeps the account's optional display
name beside its login.

The agent branch migration clears development session and runner records in
both directions. Its rollback restores the session schema. These records
have no production data.

## Quick Start

```rust
use mkc_db::migration::{
    DieselMigrations, MigrationRunner, MigrationStatusFactory, PooledMigrationStatusFactory,
    Result,
};

/// Apply pending migrations, then read readiness on a separate one-connection pool.
fn migrate(database_url: &str) -> Result<bool> {
    DieselMigrations.migrate(database_url)?;
    PooledMigrationStatusFactory
        .connect(database_url)?
        .is_current()
}
```

The API binary wraps the same runner, and the schema is regenerated from a
migrated database:

```sh
cargo run -p mkc-api -- migrate
cargo install diesel_cli --version '~2.3' --no-default-features --features postgres
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test scripts/cloud/db-schema.sh
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs --only-tables agent_branches agent_sessions agent_session_events agent_session_messages \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/agent_sessions.rs
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs --only-tables agent_turns \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/agent_turns.rs
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs --only-tables agent_pool_periods agent_trial_credits agent_usage_entries \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/agent_usage.rs
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs --only-tables agent_overage_reports \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/agent_overage.rs
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs --only-tables agent_credit_holds \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/agent_credit_holds.rs
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs --only-tables desktop_grants \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/desktop_grant.rs
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs --only-tables agent_logins \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/agent_logins.rs
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs --only-tables agent_hidden_tabs \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/agent_hidden_tabs.rs
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs --only-tables agent_turn_github_tokens \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/agent_turn_github_tokens.rs
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs \
  --only-tables agent_branch_sandboxes agent_sandbox_intervals \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/agent_sandboxes.rs
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs --only-tables agent_runner_commands \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/agent_runner_commands.rs
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs --only-tables agent_runner_child_threads agent_runner_cursors \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/agent_runner_projection.rs
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs \
  --only-tables connect_codes connect_links connect_replicas \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/connect.rs
cargo xtask migration-immutability
```

## Development

```sh
cargo test -p mkc-db
cargo clippy -p mkc-db --all-targets -- -D warnings
```

The migration tests need Postgres 16 with the UTF8 server encoding, because the
slug migration calls `normalize`. With a native Postgres, use a cluster with
that encoding, for example one created with `initdb -E UTF8 --locale=C.UTF-8`.
The tests read `MKC_TEST_DATABASE_URL`
(default `postgres://postgres:postgres@localhost/mkc_test`); each one creates
and drops its own schema. The optional `unimock` feature exposes the
`MigrateMock` and `CurrentMock` APIs for downstream unit tests; keep it in
dev-dependencies, because production readiness uses the real Diesel
implementation.

`RENAME COLUMN` does not rewrite PL/pgSQL function text. A migration that
renames a column a trigger function reads therefore replaces the function
body in both `up.sql` and `down.sql`, as `202610081500_screen_paths` does for
`publication_screen_immutable()`: `up.sql` reads `NEW.screen_path` and
`down.sql` restores `NEW.screen_id`, while the digest column, its index and
the existing rows are preserved.

### Key Code

- [migrations/](./migrations/) — one `<YYYYMMDDHHMM>_<description>` directory per migration with `up.sql` and `down.sql`; [migration-lock.txt](./migration-lock.txt) records their hashes.
- [migration.rs](./src/migration.rs) — `MigrationRunner`, which applies the embedded migrations under a Postgres advisory lock so concurrent starts serialize, and `MigrationStatus`, the readiness reader on its own one-connection pool.
- [schema/mod.rs](./src/schema/mod.rs) — the generated Diesel schema and the column reference for every table; `scripts/cloud/db-schema.sh` regenerates it with `diesel print-schema` into the groups of the root `diesel.toml`. The separate commands above split the session and turn schemas and generate the remaining groups.
- [desktop grant schema](./src/schema/desktop_grant.rs) — the independent `desktop_grants` group, generated with the separate `diesel print-schema` command above.
- [Agent branch migration](./migrations/202612041420_agent_branches/) and [schema](./src/schema/agent_sessions.rs) define agent branches, their sessions, message and stop events, and the index for branch session pages.
- [Agent login migration](./migrations/202612041523_agent_logins/) and [schema](./src/schema/agent_logins.rs) define encrypted credentials and owner deletion.
- The [agent login refusal migration](./migrations/202612042313_agent_login_refusals/) adds the refusal time and reason, which must be set together.
- The [agent turn migration](./migrations/202612061539_agent_turns/) adds the `agent_turns` rows of the model gateway and their session index. Their schema is in the [agent turn schema](./src/schema/agent_turns.rs) group.
- The [turn runs migration](./migrations/202612092200_agent_turn_runs/) binds each turn to its sandbox, stores the composer choice and adds the turn event payload column. It marks existing messages as dropped at their event time, or at migration time for a message with no event. It adds the session activity notice triggers for stop causes, waiting message drops and returned messages.
- The [credit hold migration](./migrations/202612082140_agent_credit_holds/) adds the `agent_credit_holds` rows with their workspace index and the partial index of trial holds by payer; its rollback drops the table. Their schema is in the [credit hold schema](./src/schema/agent_credit_holds.rs) group.
- The [held credits migration](./migrations/202612090500_agent_held_credits/) drops the workspace foreign key of `agent_credit_holds`, so that a hold outlives a delete of its workspace, deletes the pool holds that record no period, adds the nullable Team period, pool credits and overage limit of a pool hold, which a check sets on each pool hold and on no trial hold, and replaces the partial payer index with one on every hold by payer; its rollback restores the partial index, drops the columns, deletes the holds of deleted workspaces and restores the foreign key.
- [Agent usage migration](./migrations/202612081200_agent_usage/) adds the workspace limit, the subscription period start and the metered Checkout and subscription identities. The [usage schema](./src/schema/agent_usage.rs) holds the ledger with sandbox interval IDs, the pool periods with their Stripe origin and the trial credits. The [overage outbox schema](./src/schema/agent_overage.rs) holds queued reports and their delivery state.
- The [GitHub grant migration](./migrations/202612081300_github_user_tokens/) adds the `github_user_tokens` grants with their lease pair constraint, identity index and renewal index, and the nullable display `name` of `github_user_identities`; its rollback drops both. Their schema is in the [GitHub identity schema](./src/schema/github_identity.rs) group.
- The [session title migration](./migrations/202612081900_agent_session_titles/) adds the `title_claimed_until` claim column and the `agent_sessions_untitled` partial index; its rollback drops both. Their schema is in the [agent session schema](./src/schema/agent_sessions.rs) group.
- The [turn GitHub token migration](./migrations/202612082200_agent_turn_github_tokens/) adds `agent_turns.github_grant_id` with its partial index, the unique index on the turn token digest, and the `agent_turn_github_tokens` table, whose turn ID has no foreign key, with its indexes; its rollback drops them. The table's schema is in the [turn GitHub token schema](./src/schema/agent_turn_github_tokens.rs) group, generated with the separate `diesel print-schema` command above.
- [Hidden tab migration](./migrations/202612081342_agent_hidden_tabs/) and [schema](./src/schema/agent_hidden_tabs.rs) define the tabs that each reader hid, keyed by reader and session, with the session index for deletion.
- [Branch sandbox migration](./migrations/202612091200_agent_branch_sandboxes/) and [schema](./src/schema/agent_sandboxes.rs) define the sandbox records of agent branches with their checks and indexes, their unpaused intervals, the record notice trigger, and the `sandbox` session event kind with its `sandbox_cause` column; the schema of the event columns is in the [agent session schema](./src/schema/agent_sessions.rs) group. The independent sandbox group is generated with its separate `diesel print-schema` command above.
- [Runner receipt migration](./migrations/202612041411_agent_runner_receipts/) and [schema](./src/schema/agent_runner.rs) define the runner checkpoints and receipts.
- The [receipt projection migration](./migrations/202612092300_agent_turn_receipts/) numbers receipts and sets each cursor past the receipts already stored. It adds the branch commit count and child thread ownership. The child thread table stores IDs as bytes and keys each row by the SHA-256 digest of its length-prefixed runner, stream and thread IDs. [Projection schema](./src/schema/agent_runner_projection.rs)
- The [agent read index migration](./migrations/202612101200_agent_read_indexes/) adds `agent_branches_newest`, which orders each project's agent branches newest first for the branch list, and replaces the index of `agent_turns` on the session alone with `agent_turns_newest`, which orders each session's turns by start, newest first; its rollback restores the session index.
- The [runner command migration](./migrations/202612091300_agent_runner_commands/) binds each runner checkpoint to its sandbox record in place of the session's `runner_id`, and adds the `agent_runner_commands` queue with its turn index and its `mkc_runner_command` insert trigger; its rollback reverses each step. The queue's schema is in the [runner command schema](./src/schema/agent_runner_commands.rs) group, generated with the separate `diesel print-schema` command above.
- [migrations/202611061200_desktop_grants](./migrations/202611061200_desktop_grants/) — desktop sign-in digests, verifier challenges, destinations, inherited session deadlines and retained consumption times, with expiry and user indexes and a reversing table drop.
- Creates and drops the shared `mkc_live_notice` function. [Live notice migration](./migrations/202612031200_live_notice/)
- Adds the build and build-log notice triggers and their rollback. [Build notices migration](./migrations/202612031201_build_live_notices/)
- Adds the agent branch, session and event notice triggers and their rollback. [Agent live notices migration](./migrations/202612051130_agent_live_notices/)
- Adds the GitHub branch and pull request triggers of the `agent-branch` notices, the index on pull requests by repository and head ref, and their rollback. [Agent branch GitHub notices migration](./migrations/202612081530_agent_branch_github_notices/)
- Adds `connect_links.notice_sequence`, the link notice triggers and their rollback. [Link notices migration](./migrations/202612041300_connect_link_notices/)
- Adds the nullable `connect_replicas.address`, the address of the internal screen route of each replica, and its rollback. [Replica addresses migration](./migrations/202612041400_connect_replica_addresses/)
- [connect schema](./src/schema/connect.rs) — the independent `connect_codes`, `connect_links` and `connect_replicas` group, generated with its separate `diesel print-schema` command above.
- [migrations/202612041200_connect_links](./migrations/202612041200_connect_links/) — `connect_codes`, the SHA-256 digest of each one-use connect code with its opaque sandbox ID, project, branch, expiry and use time; `connect_links`, one row for each successful exchange with its token digest, machine description, replacement time and online state columns, and a partial unique index that keeps one current link for each sandbox; and `connect_replicas`, one heartbeat row for each API replica. Codes and links cascade with their project. `connect_codes_expiry_idx` and the partial `connect_links_retention_idx` serve the connect step of `mkc-api prune`. The link listener in `mkc-api` updates the online state, serve state, checkout branch, goodbye time and end time of links and upserts replica heartbeats. After the retention window, `mkc-api prune` deletes expired codes, replaced or ended links, and stale replica rows that no link references.
- [build schema](./src/schema/build.rs) and [build output schema](./src/schema/build_output.rs) define `builds`, attempt-fenced publish launch intent, and the `build_upload_grants`, `build_log_chunks` and `build_checks` rows that cascade with their build.
- The [screen grant migration](./migrations/202612101000_screen_grants/) adds an expiring table of one-use grant digests and the API-owned `consume_screen_grant` function. The catalogue role can call the function to consume one grant. Its fixed search path and qualified table name bind the delete to `public.screen_grants`. The rollback drops the function and table. The schema script generates the [table declarations](./src/schema/screen_grants.rs).
- [publication schema](./src/schema/publication.rs), [publication event schema](./src/schema/publication_events.rs) and [screen selection schema](./src/schema/publication_screens.rs) — `publications`, `publication_files`, `blobs`, `publication_events`, `catalogue_grants`, `publication_branch_aliases` and `publication_screen_views`; expiry keeps the publication row and `publication_events` and deletes the files, grants and screen views that reference the publication.
- [slug schema](./src/schema/slug.rs) — the workspace and project slug claim registries.
- [migrations/202609171200_retention_indexes](./migrations/202609171200_retention_indexes/) — the partial indexes behind the bounded retention and collection candidate reads: attempt deadlines, retained ages, collectible blobs by grace and by tombstone, and undelivered dead letters.
- [migrations/202611041200_failed_publication_retention](./migrations/202611041200_failed_publication_retention/) — replaces the ready-and-failed age index with a failed-only age index, so failed-attempt pruning never scans retained ready publications.
- [migrations/202611041201_github_retention](./migrations/202611041201_github_retention/) — the terminal-delivery partial index by receipt time behind bounded 30-day webhook payload cleanup; the existing OAuth expiry index serves the one-day flow cleanup.
- [migrations/202609271200_project_owned_blobs](./migrations/202609271200_project_owned_blobs/) — the `(project_id, hash)` blob identity, the `(hash, incarnation)` unique maintenance lookup and the `publication_file_reference` trigger that keeps `blobs.ref_count` and `unreferenced_at` current on every file insert, delete and parent cascade.
- [migrations/202609162130_viewer_pr_author](./migrations/202609162130_viewer_pr_author/) — adds the nullable `github_pull_requests.author` login that provider reconciliation fills, and the project history and ready-PR indexes.
- [migrations/202610081500_screen_paths](./migrations/202610081500_screen_paths/) — renames `publication_screen_views.screen_id` to `screen_path` and replaces the `publication_screen_immutable()` trigger body in both directions so that its SHA-256 digest reads the active column.
- [migrations/202610100900_cloud_builds](./migrations/202610100900_cloud_builds/) — adds the durable builds with their failure causes, the per-attempt upload digests, the redacted log chunks with a permanent sequence counter that retry cleanup never resets, and the versioned check outbox whose delivery claim expires independently of its state version; `projects.automatic_builds` starts off for every existing project, a publication can name a build and reserves its cleanup event ID, deleting the build clears that link while ready and expired publications keep their history, and only a failed build may keep an exit code, including upload and plan refusals.
- [migrations/202610100901_github_pull_repository_ids](./migrations/202610100901_github_pull_repository_ids/) — adds the nullable head and base GitHub repository IDs of `github_pull_requests`; older observations stay null until reconciliation, so builds skip them safely.

- [migrations/202610291200_workspace_installations](./migrations/202610291200_workspace_installations/) — replaces the installation's workspace uniqueness constraint with an ordinary index; [workspace_installations_migration_tests.rs](./tests/workspace_installations_migration_tests.rs) verifies two bindings and the reversing constraint.
- [migrations/202611011910_build_failure_causes](./migrations/202611011910_build_failure_causes/) — narrows build failure causes to the 0.18.0 runner. It changes legacy failures to `exit` before validating the constraint. `legacy_build_failures` keeps only their build IDs for rollback and cascades on build deletion. Rollback restores those causes, leaves ordinary `exit` rows unchanged and removes the ID table. Both directions preserve exit codes and other build fields.
- [migrations/202611021200_publication_base_comparison](./migrations/202611021200_publication_base_comparison/) — uses `base_sha` for the paired base, Changes observation and validating screen-selection rules. Existing 0.14.0 rows remain valid. The unused `comparison_path` column stays immutable for deploy rollback. Schema rollback restores the old constraints and trigger when rows satisfy them. Otherwise, its guard tells the operator to reset the environment.

### Related Docs

- [Persistence boundaries](../../docs/protocol/cloud/persistence-boundaries.md)
- [Persistence transactions, migrations and retention](../../docs/protocol/cloud/persistence-transactions.md)
- [Repository Rust workspace](../../docs/protocol/cloud/repository-rust-workspace.md#dependencies-and-migrations) — the migration lock.
- [Platform model](../../docs/protocol/cloud/platform-model.md)
- [Authentication](../../docs/protocol/cloud/auth-sessions.md)
- [Agent sessions](../../docs/protocol/cloud/agent-sessions.md)
- [Connected machines](../../docs/protocol/cloud/connected-machines.md) — the connect codes, the links and the replica heartbeats that the connect tables hold.
- [Changes check](../../docs/protocol/cloud/changes-check.md)
- [Retention](../../docs/protocol/cloud/retention.md)
- [Architecture](../../docs/architecture/cloud.md) — the components, their boundaries, and the data flows this crate takes part in.
