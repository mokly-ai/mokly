# mkc-agent-sandboxes

The lifecycle worker of the branch sandboxes of agent branches. Each API
process runs one worker. The worker takes the provider work of the sandbox
records out of the API's request transactions: it starts, resumes, pauses and
destroys the provider sandboxes, pauses idle sandboxes, finds lost ones,
renews the provider timeout, charges the sandbox time, and removes provider
sandboxes that no record holds. `mkc-api` composes it and runs it beside its
other workers.

## Responsibilities

- Claim the due provider jobs of the sandbox records, up to the cap of the
  process, and run each in its own task with a renewed claim.
- Run the create job from the record's setup step: the provider sandbox, the
  repository access rule, the clone, `mokly connect`, the install, and the
  wait for the link.
- Run the resume, pause and destroy jobs.
- End a record with its cause, and write the `sandbox` event to every
  session of its branch.
- Each minute, pause idle sandboxes, settle sandboxes whose link stays
  offline, renew the provider timeout, and charge the sandbox time.
- Every five minutes, reconcile the provider inventory with the records.

## What This Crate Does

A sandbox record holds at most one job: `create`, `resume`, `pause` or
`destroy`, with a job ID. The job loop claims due jobs with a lease of 60
seconds, which the job renews every 20 seconds. Each write of a job is guarded
by its job ID, and a job stops at once when a write finds another job. When
the loop stops, it stops its jobs and releases their claims, so that another
replica takes them at once. A claim counts as an attempt, and the release of a
stopping loop gives that attempt back. A create or resume
job that fails with a provider error is left to the next claim; after three
attempts it ends the record with `start-failed` or `lost`. A pause or destroy
job gives up after three attempts and clears itself; the provider's own
timeout and the reconciler then pause or destroy the sandbox.

The create job is re-entrant. Without a provider reference it creates the
sandbox, or adopts the one of the record's create operation, and stores the
reference. It resumes the sandbox before each claim's work. At `cloning` it
applies the repository access rule of `mkc-publications` in its own
transaction, mints a Contents read token with `Tokens::repository_read`, and
checks out the branch. At `starting-screens` it issues a connect code through
`ConnectCodeIssuer` and starts `mokly connect` with the exchange URL of the API
origin. At `installing` it installs the dependencies with a 10-minute limit;
only a gone sandbox stops the start there. At `done` it waits at most three
minutes for the record's link to be online, then makes the record run. The
create and resume jobs record a renewal of the provider timeout after the
claim's resume and after each setup step, at the time before the provider
call, so that no recorded timeout end is later than the provider's own pause.

A pause, an end or a charge of the minute passes locks the workspace row and
the records again and checks its condition first, in the
[lock order](../mkc-store-interface/src/agent_sandboxes.rs) of the sandbox
transactions. The meter charges each interval with
`Entitlements::charge_sandbox_time` from its charge mark: whole seconds up to
the earlier of the current time and its timeout end while it is open, and up
to its end once it is closed. It pauses every unpaused record of a workspace
whose sandbox time is spent. The renewal pass and the reconciler read one
record by its ID: the renewal pass resumes only a running record, and the
reconciler pauses a running provider sandbox only when its record is paused
with no pending job. A renewal after the timeout end closes the record's
interval at that end and opens a new one, because the provider paused the
sandbox in between.

Log lines carry the record ID and the end cause. No log line carries a token,
a code, or a provider's answer text.

## Quick Start

```rust
use std::sync::Arc;

use mkc_agent_sandboxes::clock::TokioClock;
use mkc_agent_sandboxes::codes::ConnectCodeIssuer;
use mkc_agent_sandboxes::worker::{SandboxWorker, WorkerParts};
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::Entitlements;
use mkc_branch_sandbox::provider::BranchSandboxProvider;
use mkc_github_interface::credentials::Tokens;
use mkc_store_interface::store::Store;
use tokio::sync::oneshot;

async fn run(
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    provider: Arc<dyn BranchSandboxProvider>,
    tokens: Arc<dyn Tokens>,
    codes: Arc<dyn ConnectCodeIssuer>,
    entitlements: Arc<dyn Entitlements>,
    shutdown: oneshot::Receiver<()>,
) {
    let worker = WorkerParts {
        store,
        runtime,
        clock: Arc::new(TokioClock),
        provider,
        tokens,
        codes,
        turns: None,
        entitlements,
        per_process: 4,
        api_origin: "https://api.mokly.dev".into(),
    }
    .compose();
    worker
        .run(Box::pin(async move {
            let _ = shutdown.await;
        }))
        .await;
}
```

The API implements `ConnectCodeIssuer` over its connect service, because this
crate does not depend on `mkc-api`.

## Development

```sh
MKC_TEST_DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  cargo nextest run -p mkc-agent-sandboxes
cargo clippy -p mkc-agent-sandboxes --all-targets -- -D warnings
```

The integration tests in `tests/sandboxes` run the jobs, the passes and the
reconciler against a migrated scratch schema of `mkc-test-pg`, with the real
store of `mkc-store-pg` and the real `DatabaseEntitlements`. The provider, the
connect codes and the GitHub tokens are `unimock` mocks. Each test runs on
Tokio's paused clock, and the runtime's time follows that clock, so the waits
of the worker run at their production values without real waiting. A mocked
provider call can also move the runtime's time forward, to give a step its
duration. The unit test of the worker's loops uses mocks only.

### Key Code

- [Worker](./src/worker.rs): `SandboxWorker`, `WorkerLoops` and
  `WorkerParts::compose`, the entry point of the composition.
- [Job loop](./src/jobs/service.rs): `SandboxJobs`, `JobRunner` and
  `JobParts`; [claims](./src/jobs/claims.rs) and
  [one job's task](./src/jobs/task.rs).
- [Sandbox turn hooks](./src/turns.rs) signal dispatch after a sandbox starts running. They also settle turns in the transactions that pause records for spent minutes or end a record.
- [Create job](./src/jobs/create.rs) with its [clone step](./src/jobs/clone.rs);
  [resume job](./src/jobs/resume.rs);
  [pause and destroy jobs](./src/jobs/stop.rs);
  [guarded writes and the link wait](./src/jobs/run.rs).
- [Minute passes](./src/passes/service.rs): `SandboxPasses` and
  `MinutePasses`, with the [idle](./src/passes/idle.rs),
  [lost](./src/passes/lost.rs), [renewal](./src/passes/renewal.rs) and
  [meter](./src/passes/meter.rs) passes.
- [Idle pass tests](./tests/sandboxes/idle_tests.rs) exercise the pause rule with a stored turn bound to its sandbox.
- [Reconciler](./src/reconciler.rs): `SandboxReconciler` and
  `InventoryReconciler`.
- [Record writes in the lock order](./src/records.rs) and the
  [times of the lifecycle](./src/timing.rs).
- [Connect codes](./src/codes.rs): `ConnectCodeIssuer`, which the API
  implements.

`mkc-branch-sandbox` runs the provider steps of one sandbox, and
`mkc-store-interface` holds the record, job and interval queries. `mkc-api`
owns the routes that insert, resume and read the records.

### Related Docs

- [Agent sessions: branch sandboxes](../../docs/protocol/cloud/agent-sessions-sandbox.md).
- [Agent usage: the meter](../../docs/protocol/cloud/agent-usage.md#the-meter).
- [Connected machines](../../docs/protocol/cloud/connected-machines.md).
- [Architecture: branch sandboxes](../../docs/architecture/cloud-branch-sandboxes.md).
