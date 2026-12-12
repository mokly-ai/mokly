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
Before a migration copies rows from a table that a live release writes, it
locks that table in `ACCESS EXCLUSIVE` mode.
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
sandbox record, model, effort and optional stop cause. Its `start_order` is a
`bigint` identity that Postgres sets at each insert, and the index
`agent_turns_newest` orders each session's turns by it, newest first.
The nullable `end_runner_id` and `end_receipt_id` identify the runner receipt
whose end the session log published. A check keeps the two columns set
together. The receipt lookup uses `agent_runner_receipts_position`.
Deleting the session or the sandbox record deletes its turns. Messages hold
their selected model and effort, an optional turn ID and an optional drop time. Turn events hold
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
expiry after the start. A pool hold also records the Team period that it
takes, with the pool's credits and the overage limit that it counted, and a
trial hold records none of these. The workspace and the turn have no foreign
key, so a delete of the project or of the workspace keeps the holds, and a
late answer still finds its payer and its credits.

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
cargo install diesel_cli --version 2.3.13 --locked --no-default-features --features postgres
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
DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  diesel print-schema --config-file /dev/null --with-docs \
  --only-tables oauth_codes oauth_logins oauth_token_pairs \
  | sed '1s@^// @//! @' > crates/mkc-db/src/schema/oauth.rs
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
- [API key migration](./migrations/202612111530_api_keys/) — locks the old table and copies project tokens into `api_keys` with `publish` and no expiry. A write-through view supports the previous API during rollout and rollback. It shows finite keys and keys without `publish` as revoked. The SQL rollback restores the project token table from the view.
- [API key schema](./src/schema/api_keys.rs) — the independent `api_keys` group, with one owner per key, scopes and an optional personal project list.
- The OAuth schema holds user logins and the digests of their codes and token pairs. Every login has an idle deadline. Deleting a login removes its digests. The rollback drops the three tables. [OAuth migration](./migrations/202612111800_oauth_logins/) · [OAuth schema](./src/schema/oauth.rs)
- [Desktop grants table](./migrations/202611061200_desktop_grants/) — supports desktop sign-in and pruning in the previous API release during rollout and rollback.
- Creates and drops the shared `mkc_live_notice` function. [Live notice migration](./migrations/202612031200_live_notice/)
- Adds the build and build-log notice triggers and their rollback. [Build notices migration](./migrations/202612031201_build_live_notices/)
- Adds `connect_links.notice_sequence`, the link notice triggers and their rollback. [Link notices migration](./migrations/202612041300_connect_link_notices/)
- Adds the nullable `connect_replicas.address`, the address of the internal screen route of each replica, and its rollback. [Replica addresses migration](./migrations/202612041400_connect_replica_addresses/)
- [connect schema](./src/schema/connect.rs) — the independent `connect_codes`, `connect_links` and `connect_replicas` group, generated with its separate `diesel print-schema` command above.
- [build schema](./src/schema/build.rs) and [build output schema](./src/schema/build_output.rs) define `builds`, attempt-fenced publish launch intent, and the `build_upload_grants`, `build_log_chunks` and `build_checks` rows that cascade with their build.
- [publication schema](./src/schema/publication.rs), [publication event schema](./src/schema/publication_events.rs) and [screen selection schema](./src/schema/publication_screens.rs) — `publications`, `publication_files`, `blobs`, `publication_events`, `catalogue_grants`, `publication_branch_aliases` and `publication_screen_views`; expiry keeps the publication row and `publication_events` and deletes the files, grants and screen views that reference the publication.
- [slug schema](./src/schema/slug.rs) — the workspace and project slug claim registries.

See [mkc-db migrations](./migrations.md) for the entry of each migration.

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
