# Persistence Transactions, Migrations And Retention

This sub-contract of [Persistence boundaries](./persistence-boundaries.md)
defines atomic work, the migration lifecycle and the retention of
authentication and GitHub records. The parent defines table ownership, and
[publication storage](./persistence-publication-storage.md) the publication
transaction boundary, the lock orders and the object prefixes.

## Atomic Work

A write that must be atomic runs as one serializable transaction, except the
writes of the runner store below. The callback holds queries and typed policy
decisions only: it sends no mail, starts no task and performs no external
call, and it may run more than once. A value that the callback makes, such as
an identifier, a secret, a nonce or an event time, does not leave the database
before the write commits: no provider call, response, mail or log names it
until then. So a retry may make a new value. Decision: a value may change on a
retry, rather than stay fixed from before the first attempt, because no one
outside the database sees a value of an attempt that does not commit. Mail is
sent only after commit. A serialization or uniqueness conflict retries the
whole transaction, at most eight times, so the policy checks observe the
committed duplicate and return the documented domain error. A policy rollback
does not retry. Exhausted conflicts are internal failures and return 500
`internal-error` with the source chain in diagnostics.

The runner store keeps the checkpoints and receipts of each runner in an
agent branch sandbox. Each of its writes, a checkpoint, a receipt or a command
delete, runs as one READ COMMITTED transaction under a lock on the runner's
state row, so two writers of one runner wait for each other rather than fail.
Decision: READ COMMITTED under a row lock on the API's shared pool, rather
than serializable writes, because a serializable write fails after the lock
wait on its older snapshot, and Postgres session locks on a pool of their own
break the [connection budget](../../ops/environment.md#workload-settings) of
at most eight connections for each API pod. The runner store paragraph of the
[Postgres store guide](../../../crates/mkc-store-pg/README.md#what-this-crate-does)
gives the fence rule for the serializable writes that read these rows.

Build lease ownership uses the shared injected clock guard instead of a
captured event time. Claims, renewal and upload-grant consumption read it
after all required locks, on every transaction attempt. Claims recheck their
candidate under the workspace and build locks. Renewal locks its build
before it checks expiry and derives the new expiry. Grant consumption locks
its project, build, grant and completion publications before it checks the
[times that consumption needs](./cloud-builds.md#publications-and-checks).
Equality means expired.
Attempt starts take fresh time under the claim locks. IDs and secrets remain
stable across retries. See [Cloud builds](./cloud-builds.md#claims-leases-and-retries).

An effect that needs rows only the transaction can read, such as the
invitation email that names its workspace and inviter, is recorded as data
inside the callback and executed by the service after the transaction
returns: once per committed attempt and never for a rolled-back one.

Permission reads and writes share the transaction. This protects last-owner
checks, parent scoping, stale-version checks, invitation acceptance, link
consumption and session issue, rotation and rate-limit admission under
concurrency. Authentication reads are read-only. A stale session activity
touch is one independently atomic statement outside a transaction.

## Migration Lifecycle

There are no seed migrations. A merged migration and its lock entry are
immutable: a schema change is a new forward migration with a new lock entry,
and the `cloud-migrations` suite verifies the hashes and the history under
[Repository Rust workspace](./repository-rust-workspace.md). Concurrent API
starts apply pending migrations once, without a race.
Tests create data through services and query fixtures; no production seeds or
fake user-facing values exist.

## Authentication Retention

`mkc-api prune` needs only the database URL and retention configuration. It
captures one time and derives every authentication cutoff from it. It deletes
these authentication records:

- Magic links with `expires_at <= now - MKC_AUTH_LINK_RETENTION_SECONDS`
  (default 604800, seven days), including consumed-link digests.
- OAuth codes with the same expiry cutoff as magic links, including used
  codes, and OAuth logins whose end is at or before that cutoff, as
  [OAuth server](./oauth-server.md#pruning) requires. A login ends at its
  revoke time, at its 12-month end, or at its idle deadline, whichever
  comes first. The idle deadline is the code's expiry before the first
  exchange. After an exchange or refresh, it is 30 days after that use.
- Sessions whose absolute expiry or seven-day idle expiry is at or before
  `now - MKC_AUTH_SESSION_RETENTION_SECONDS` (default 86400, one day).
- Counters with `resets_at <= now - MKC_AUTH_RATE_RETENTION_SECONDS`
  (default 86400, one day), including email, GitHub, preview sign-in and
  OAuth admission keys.

Each delete statement removes at most 1,000 rows of one of these kinds and
commits in its own serializable transaction. Batches continue until no
eligible row remains or 480 seconds pass after the authentication cleanup
starts. No batch, and no retry of a batch, starts after that budget. Each
authentication delete receives a statement timeout of at most five seconds,
reduced to the remaining budget before each attempt. When the budget ends, the
cleanup stops without an error, counts only committed rows and leaves the
remaining rows for the next run. A statement timeout or another query error
fails the command, and the batches committed before it stay deleted.
Decision: authentication cleanup commits bounded batches within a time budget,
not one transaction and not a longer CronJob deadline, because one unbounded
transaction after a large backlog can hold locks on the authentication tables
past the deadline.

After the authentication cleanup, one more transaction deletes at most 1,000
finished cloud builds with `finished_at <= now - MKC_BUILD_RETENTION_SECONDS`
(default 2592000, thirty days), oldest first, cascading their grants, log
chunks and check outboxes, with the failed publication attempts that name
them.

After the build cleanup, `mkc-api prune` runs a separate connect step for the
records of [connected machines](./connected-machines-limits.md#retention). The step
reads the clock once when it starts. Its cutoff is that time minus
`MKC_AUTH_LINK_RETENTION_SECONDS`, the window of magic links and OAuth
codes. The step deletes connect codes that expired at or before the cutoff,
used codes included. It deletes link records that were replaced, or whose
sandbox record ended, at or before the cutoff. It deletes the heartbeat
records of replicas whose last heartbeat is at or before the cutoff and that
no link record names. Its deletes follow the batch rules of the
authentication cleanup above, but the budget is 30 seconds after the connect
step starts. Decision: connect records have their own step, as builds have.
Their deletion in the authentication cleanup was rejected, because it leaves
the heartbeat records of replicas and the links of lost sandboxes without a
rule. A foreign-key cascade from the sandbox record was rejected, because a
cascade runs when the record is deleted, not when it ends. The 30-second
budget keeps 90 seconds of the ten-minute deadline for the build step and the
shutdown, after 480 seconds of authentication cleanup.

Each setting is an integer 0–31536000 seconds; zero removes records at their
expiry boundary. Invalid settings fail before touching the database. Active
credentials and windows are never deleted. A pruned credential receives the
same response as an unknown one. The command reports row counts, exits
nonzero on failure and is safe to retry. The Helm CronJob runs hourly with
overlap forbidden and a ten-minute deadline. No mail, GitHub or blob
credentials are loaded. See [maintenance](../../ops/maintenance.md).

`mkc-api prune-github` independently removes GitHub records in bounded batches:

- OAuth state/verifier hashes whose `expires_at` is at or before one day ago.
- Raw webhook deliveries received at or before 30 days ago only when their
  state is terminal (`done`, `ignored` or `failed`).

Pending and processing deliveries are never eligible, regardless of age. Each
window is configurable from zero through one year; invalid values fail before
database access. The command captures one time, commits each bounded batch,
reports both counts, exits nonzero on failure and is safe to retry. Its daily
Helm CronJob runs in every environment and needs only Postgres. It loads no
GitHub App, OAuth or webhook credential. Delivery records can contain user-authored
content and remain access-restricted until deletion. See
[maintenance](../../ops/maintenance.md).
