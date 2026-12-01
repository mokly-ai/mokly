# Cloud Build Records And Leases

Status: The build record has no sandbox reference or publish offsets, and the workspace limit counts only live leases, until [Milestone 4: Store](../../../plans/build-takeover-on-worker-stop.md#milestone-4-store). No worker hands off, detaches from or takes over an attempt until [Milestone 6: Worker and shutdown](../../../plans/build-takeover-on-worker-stop.md#milestone-6-worker-and-shutdown).

This sub-contract of [Cloud builds](./cloud-builds.md) defines build records,
worker claims, attempt leases, retries, outcome mapping and the takeover of an
attempt whose worker stops. The parent defines availability, triggers,
cancellation, supersession, publications and retention.

## Build Record

`builds` columns: `id` (UUID v7), `project_id` (cascade), `repository_id`
(the bound `github_repositories` row), `trigger`, `branch`, `head_sha` (40 or
64 lowercase hex), nullable `pull_request`, nullable `base_ref` (null means
current-only), `config_path`, `state`, nullable `step` (the running step, or
the step a failure stopped in), `attempt` (attempts started),
`next_attempt_at`, nullable `attempt_operation_id`, `lease_token`,
`lease_expires_at` and `deadline_at`, nullable `sandbox_provider_ref` (the
provider reference of the attempt's sandbox), `publish_stdout_offset` and
`publish_stderr_offset` (the [publish offsets](#claims-leases-and-retries)),
nullable `failure_cause` and
`exit_code`, nullable `publication_id` (set null on delete), nullable
`superseded_by` (set null on delete), `log_bytes`, `log_head_sequence`,
`log_sequence` (last allocated sequence, never reset),
`log_elided_bytes`, `log_complete`, `created_at`, nullable `started_at` and
`finished_at`. SQL constraints require both lease fields only in `running`, require its
operation ID, deadline, positive attempt and start time, tie
`finished_at` to terminal states, a failure cause to `failed` and `timed-out`,
allow a nullable `exit_code` for every failure cause only in `failed`,
and require `publication_id` for `published`. Upload rejections and plan
refusals keep the CLI's exit code when one is available. The last operation ID and
deadline remain after an attempt ends, so its final log writes stay fenced.
SQL also validates triggers, steps, streams, head hashes, positive PR numbers,
32-byte unique grant digests, nonnegative counters and offsets, chunk sizes
and the log cap. A partial unique index allows
one active build per `(project_id, head_sha)`. Claim, live-lease, reference,
publication, repository, supersession, outbox and retention indexes bound the
queue and cleanup reads.

`build_upload_grants` columns: `id` (UUID v7), `build_id` (cascade),
`attempt`, `token_digest` (32-byte SHA-256, unique), `expires_at` (the
attempt's deadline), nullable `consumed_at`, nullable `outcome` and
`created_at`, unique per `(build_id, attempt)`. `outcome` is `accepted`,
`rejected`, `plan-required` or `unavailable`, recorded and ranked as
[Publication ingest](./publication-ingest.md#build-uploads) defines.

| State        | Meaning                                                | Next states                                                             |
| ------------ | ------------------------------------------------------ | ----------------------------------------------------------------------- |
| `queued`     | Waiting for a worker until `next_attempt_at`           | `running`, `superseded`, `cancelled`, `failed`                          |
| `running`    | One attempt holds the lease                            | `queued`, `published`, `failed`, `timed-out`, `superseded`, `cancelled` |
| `published`  | Its attempt's upload committed or replayed a ready one | None                                                                    |
| `failed`     | A consumer failure, a plan refusal or Mokly's failure  | None                                                                    |
| `timed-out`  | A step exceeded its absolute or idle budget            | None                                                                    |
| `superseded` | A newer head on the same reference replaced it         | None                                                                    |
| `cancelled`  | A project member cancelled it                          | None                                                                    |

Failure causes are typed. `exit`, `upload-rejected`, `unsupported-lockfile`,
`unsupported-mokly-version` and `output-limit` end `failed` and are the
consumer's to fix; `deadline` and `idle` end `timed-out`; `plan-required` ends
`failed` and is the workspace's plan; `infrastructure` and
`repository-unavailable` end `failed` and are Mokly's. `uncommitted-changes`
ends `failed` and is the consumer's to fix. No `stale-generated-output` cause
exists, because the CLI has no `build-stale` code. A
failure's `step` is `checkout`, `install` or `publish`, or null when no step
was running.

## Claims, Leases And Retries

The worker loop runs in every API process when builds are configured.
Build-enabled deployments run at least two API replicas. The chart rejects
a lower `scaling.minReplicas` when builds are enabled. Each replica runs claims, checks and sandbox
reconciliation. Database fences coordinate all replicas. It polls
every two seconds, claims again at once after a claim, and runs at most
`MKC_BUILDS_PER_PROCESS` attempts (default 4). Each claim is one serializable
transaction selecting the first row by `(next_attempt_at, created_at, id)`
that is either `queued` and due, or `running` with an expired lease. A queued
row is claimable only while its workspace has fewer than two `running`
builds. A running build counts also while its lease is expired, so a
[takeover](#worker-stop-and-takeover) never passes this limit. The persistence
query locks the workspace row before recounting running builds, then locks its
first eligible build with `FOR UPDATE SKIP LOCKED`. The caller starts, rejects,
takes over or recovers that build before this transaction commits. This
serializes starts within each workspace under READ COMMITTED too. Each expired
lease has one owner, which recovers or takes over its attempt.
Every build start rechecks the limit under the same workspace lock. A concurrent
claim can find no unlocked candidate and return idle; the next poll retries.

Recovery, takeovers and attempt starts follow the
[build and publication lock order](./persistence-publication-storage.md#build-and-publication-lock-order).

Claims, renewals and upload-grant consumption use current time to decide
ownership. A lock wait or transaction retry cannot make an expired lease or
grant valid. An attempt's start time, lease expiry and deadline use the time of
the successful ownership decision. Starting an attempt rechecks eligibility
and workspace capacity.

A claim takes over an expired running row at its
[takeover point](#worker-stop-and-takeover). Recovering any other expired
running row ends that attempt: `published` when it has a
`publication_id`, otherwise an infrastructure failure (below); either way its
log is complete and its sandbox is left to reconciliation. Starting an
attempt first rechecks that the project can build, otherwise the build ends
`failed` with `repository-unavailable`, and then `publishingAllowed`,
otherwise it ends `failed` with `plan-required`. It then increments `attempt`, sets a
fresh `attempt_operation_id`, a unique lease token, `lease_expires_at` two
minutes ahead, `deadline_at` thirty minutes ahead and `started_at`, deletes
earlier attempts' log chunks and resets the attempt log counters and `log_complete` (never `log_sequence`),
inserts the attempt's upload grant, and bumps the check outbox. It also
clears `sandbox_provider_ref` and sets both publish offsets to zero. The upload
token is generated before the transaction; only its digest is stored.

Decision: each attempt has thirty minutes (the user's choice, 2026-11-28).
Rejected: sixty minutes. A main-branch build of a large catalogue took eight to
eleven minutes on the candidate build templates. One pull-request build of it
took fifty-six minutes locally on four vCPU, so a large pull-request build can
still reach the deadline.

After a claim that starts an attempt commits, the worker mints the attempt's
Contents-read installation token. A GitHub 403 or 404 there means the installation no
longer reaches the repository and ends the build `failed` with
`repository-unavailable`; any other failure is an infrastructure failure.
Every later write of the attempt is conditional on the build ID, its lease
token and `running`. The worker renews the lease every thirty seconds.
Renewal extends only a live lease: its stored `lease_expires_at` must be later
than the renewal time, read after its build lock on the same clock that claims
use. Its new expiry is two minutes after that reading. Equality
means expired. An expired lease never becomes live again. A lease becomes
live only through an attempt start under the workspace lock and capacity
check, or through a takeover of a build that the limit already counts. So the
workspace's limit of two holds.

When renewal updates nothing, the worker has lost the lease. It treats an
expired lease as lost. It writes nothing more, and this includes log chunks.
It then reads the build. The worker
[detaches](./cloud-build-takeover.md#stop-without-a-kill) its run when the
build is still `running` with the same `attempt_operation_id` and at its
takeover point. Another worker can then take the attempt over. In every other
case, it drops its run, which ends the process and destroys the sandbox.
A renewal that fails with an error is a missed renewal, and the worker tries
again at the next interval. When the lease expires first, the worker acts as
above. When it cannot read the build, it detaches a run at its takeover point
and drops every other run. When the attempt's sandbox exists, the worker records it in
`sandbox_provider_ref` before `checkout` starts. As each step starts it
records `step` and bumps the outbox.
Log chunks are fenced by `attempt_operation_id`, not by the lease. So the late
output of an earlier attempt is discarded. The last lines of an attempt that
another worker, a cancellation or a supersession ended still land. Each
append of publish output also sets the offset of its stream,
`publish_stdout_offset` or `publish_stderr_offset`, in the same transaction.
The offset is the position in the
[output file](./cloud-build-takeover.md#supervisor) up to which the log holds
that output. Output that redaction or a chunk cut still holds back does not
count. Finalization records the outcome and sets `log_complete`:

| Runner outcome                        | Result                                        |
| ------------------------------------- | --------------------------------------------- |
| Any outcome with `publication_id` set | `published`                                   |
| Completed without a publication       | Infrastructure failure                        |
| Step failed at checkout               | Infrastructure failure                        |
| Step failed at install                | `failed`, `exit`, with the exit code          |
| Step failed at publish                | By the grant's recorded upload outcome, below |
| Unsupported lockfile                  | `failed`, `unsupported-lockfile`              |
| Unsupported Mokly version             | `failed`, `unsupported-mokly-version`         |
| Output overflow                       | `failed`, `output-limit`                      |
| Deadline or idle budget exceeded      | `timed-out`, `deadline` or `idle`             |
| Infrastructure                        | Infrastructure failure                        |

The runner outcomes are the [runner's](./cloud-build-runner.md#request-and-outcomes).
A failed publish step whose grant recorded a rejected upload ends `failed`
with `upload-rejected`; one whose grant recorded a plan refusal ends `failed`
with `plan-required`; one whose grant recorded an unavailable upload is an
infrastructure failure. When the grant recorded no outcome, the worker applies
the runner's [typed CLI-code mapping](./cloud-build-runner.md#cli-failure-codes).
Consumer and plan failures keep the CLI exit code when available.
Infrastructure outcomes retain no exit code. An infrastructure failure
returns the build to `queued` with
`next_attempt_at` 60, 120, 240 and 480 seconds ahead after attempts one to
four, clearing the lease; after the fifth attempt the build ends `failed`
with `infrastructure`. Every transition bumps the check outbox.
After each committed infrastructure retry or exhaustion, including one from
lease recovery, the worker logs one warning. The warning holds the build ID,
the attempt number, whether the build ended, and a safe reason. The reason
holds only fixed failure text, rejected field names, exit codes, HTTP status
codes, step names and recorded upload outcomes. It never holds a credential, a request value or
provider response text.

Finalization, including infrastructure requeue, follows the
[build and publication lock order](./persistence-publication-storage.md#build-and-publication-lock-order).

## Worker Stop And Takeover

An attempt is at its takeover point when its row records the `publish` step
and `sandbox_provider_ref`. In that step the publish command runs under a
[supervisor](./cloud-build-takeover.md#supervisor) in the sandbox. So the
command outlives its worker, and another worker can continue the attempt.

**Hand-off.** When an API process receives `SIGINT` or `SIGTERM`, it stops
claiming builds. It hands off each of its attempts at the takeover point:

1. It [detaches](./cloud-build-takeover.md#stop-without-a-kill) the run. The
   sandbox and the publish command keep running.
2. It finishes the log writes that it already started.
3. It sets `lease_expires_at` to the current time.

It drops the run of each other attempt, which ends the process and starts the
sandbox cleanup. The lease of that attempt expires, and lease recovery ends
the attempt. Then the API process exits. The hand-off fits in the 30-second
termination grace period of the API. When the lease update fails, the lease
expires within two minutes, and the takeover follows then.

**Takeover.** A claim that locks an expired `running` build at its takeover
point takes the attempt over. It sets a fresh lease token and
`lease_expires_at` two minutes after the ownership decision. The attempt
number, `attempt_operation_id`, `started_at`, `deadline_at`, the upload grant
and the log stay. A takeover needs no capacity check, because the limit
already counts the build. Like recovery, it rechecks neither the repository
nor `publishingAllowed`. It mints no installation token, so the worker that
takes over knows neither token value.

After the claim commits, the worker
[resumes](./cloud-build-takeover.md#resume) the publish step in the recorded
sandbox. It reads each output file on from its recorded offset. So the log
neither repeats nor drops publish output across a takeover. Finalization maps
the outcome of the resumed run as above. So a takeover whose sandbox or
supervisor is gone ends as an infrastructure failure. The deadline stays
absolute. A takeover with no time left ends the attempt `timed-out` with
`deadline`, unless the build has a `publication_id`.

[Build uploads](./publication-ingest-lifecycle.md#build-uploads) need no live
lease, so the publish command keeps uploading between the hand-off and the
takeover.

Decision: when a worker stops, another worker takes over its publish step in
the same attempt (the user's choice, 2026-12-01). Rejected: a drain, in which a
stopping worker first finishes its builds. A drain covers only deploys and
scale-down, keeps old pods for up to 35 minutes, and node upgrades cut its
grace period to 10 minutes. Rejected: a separate build-worker Deployment,
because each push still replaces its image. Rejected: holding deploys while
builds run, which blocks deploys for hours, and caching partial work, which
cannot save the render time.

Decision: a takeover continues only the publish step (the user's choice,
2026-12-01). An attempt that loses its worker before its takeover point is
recovered and retried, and it counts as one of the five attempts. Rejected:
checkpoints for the steps before `publish`, a second run of checkout and
install in the same sandbox, and one sandbox driver for all steps. The publish
step holds most of an attempt's time, and each of these takes days of work.
