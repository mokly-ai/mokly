# mkc-branch-sandbox

Run the provider steps of the sandbox of one agent branch through the
provider-neutral sandbox interface. The worker of the API depends on this crate
through `dyn BranchSandboxProvider`. The composition root constructs
`SandboxBranchProvider` over one backend.

## Responsibilities

- Create the sandbox of a sandbox record, or adopt the sandbox that an earlier
  attempt of the same create operation made.
- Clone the branch into the work tree with a token file that the step always
  deletes, and make the agent branch.
- Start `mokly connect` detached with a filtered environment, after the step
  stops the connect of an earlier attempt.
- Install the dependencies in the lockfile order of the cloud builds.
- Resume, pause, inspect, destroy and find a sandbox, and list the sandboxes of
  the branch deployment.

## What This Crate Does

`SandboxBranchProvider` implements `provider::BranchSandboxProvider`. It takes
`BranchSandboxCapabilities`, which holds the `SandboxLifecycle`,
`SandboxResumableLifecycle`, `SandboxFiles` and `SandboxProcesses` trait
objects, usually clones of one backend. It also takes the deployment ID of the
branch sandboxes: 1 to 63 lowercase letters, digits or `-`.

`create` sends the record ID as the provider sandbox ID, the create operation
ID, the project as the platform owner, the idle auto-pause lifetime, the
`branch` profile and an open network policy, with no snapshot and no size. The
caller's `branch` profile adds the template, its size and its egress deny list.
The call searches with `recover_sandbox_create` first, and creates only when the
search finds nothing. An unavailable or late create answer leads to one more
search. `find` runs the same search alone.

`check_out` writes `/home/user/.mokly-clone-credentials` in Git's
credential-store form. A backend writes a new file with mode 0600 for the
workload user. Bytes of the token outside the URL's unreserved set are
percent-encoded. Each Git command that reaches GitHub runs with
`-c credential.helper=` and then
`-c credential.helper=store --file=/home/user/.mokly-clone-credentials`, so no
helper reaches the clone's own configuration. Every check out process gets
`GIT_TERMINAL_PROMPT=0`. `git ls-remote --exit-code --heads` finds a branch, and
its exit 2 means that GitHub does not have it. A first start removes an earlier
`/workspace/repo`, clones the start branch with `--no-tags --single-branch`, and
runs `git switch --create` for the agent branch. A start after a loss
fetches a pushed agent branch into `FETCH_HEAD` from a single-branch clone of
the start branch. It then creates the local agent branch at that commit.
When GitHub no longer has the start branch, the checkout clones a pushed agent
branch directly. Git's merge-base setting names the branch that the checkout
cloned. The step deletes the token file with `rm -f` before it returns,
also after a failure. A failed delete fails the check out. The token reaches no
argument, environment variable, log line or error.

`start_connect` runs a short launcher with `/usr/local/bin/node --eval`, from
`/home/user`. A backend refuses `PATH`, `HOME` and each `LD_` and `DYLD_` name in
the variables of a process, and a process inherits the template's environment,
so the launcher builds the environment of connect. It stops the process group
that `/home/user/.mokly/connect.pid` names, with SIGTERM and then SIGKILL after 5
seconds. It starts `/usr/local/bin/mokly connect --name {record ID} --config
/workspace/repo/{config path}` in a new session from `/home/user`, appends its
output to `/home/user/.mokly/connect.log`, and writes the new PID file. Connect
gets the launcher's environment without each `LD_` and `DYLD_` variable, with
`HOME=/home/user` and `PATH=/usr/local/bin:/usr/bin:/bin`. The code and the
exchange URL reach the launcher only as `MOKLY_CONNECT_CODE` and
`MOKLY_ENDPOINT`, never as an argument.

`install` probes the tracked lockfiles with `git ls-files -z` from the
configuration's folder up to the repository root. The nearest folder with a
tracked lockfile wins: pnpm, then Yarn, then npm, with the commands of the cloud
builds. A Bun lockfile, or no lockfile, installs nothing. Every install process
gets `CI=1`, `NO_COLOR=1`, `FORCE_COLOR=0`, `GIT_TERMINAL_PROMPT=0` and
`COREPACK_ENABLE_DOWNLOAD_PROMPT=0`, and the processes share the caller's time
limit. The install runs code of the branch and gets no credential.

`resume` reports a running sandbox, or a gone one: not found, destroying,
destroyed or failed. On a running sandbox it starts the provider timeout again.
`pause` and `destroy` count a gone sandbox as done. `inspect` reports running,
paused or gone. `inventory` lists the sandboxes of the deployment ID with the
record ID and the create operation ID from the provider's metadata.

Each lifecycle and file call has a limit of 120 seconds, each short process 120
seconds, and the clone 10 minutes. An unavailable or late provider answer
returns `Error::Unavailable`, and every operation is safe to call again. No
error holds provider text, because that text can hold a credential.

## Quick Start

```rust
use std::sync::Arc;
use std::time::Duration;

use mkc_branch_sandbox::error::Result;
use mkc_branch_sandbox::outcome::CheckoutOutcome;
use mkc_branch_sandbox::provider::BranchSandboxProvider;
use mkc_branch_sandbox::request::{CheckoutRequest, InstallRequest, SandboxRecord};
use mkc_branch_sandbox::sandbox::{BranchSandboxCapabilities, SandboxBranchProvider};
use sandbox_interface::{
    SandboxFiles, SandboxLifecycle, SandboxProcesses, SandboxResumableLifecycle,
};

fn provider<B>(backend: Arc<B>) -> Result<Arc<dyn BranchSandboxProvider>>
where
    B: SandboxLifecycle + SandboxResumableLifecycle + SandboxFiles + SandboxProcesses + 'static,
{
    let capabilities = BranchSandboxCapabilities {
        lifecycle: backend.clone(),
        resumable: backend.clone(),
        files: backend.clone(),
        processes: backend,
    };
    Ok(Arc::new(SandboxBranchProvider::new(capabilities, "production-branches".into())?))
}

async fn start(
    provider: &dyn BranchSandboxProvider,
    record: SandboxRecord,
    checkout: CheckoutRequest,
) -> Result<()> {
    let sandbox = provider.create(record).await?;
    if let CheckoutOutcome::CheckedOut { .. } = provider.check_out(sandbox.clone(), checkout).await? {
        let install = InstallRequest {
            config_path: "mokly.config.json".into(),
            time_limit: Duration::from_secs(600),
        };
        provider.install(sandbox, install).await?;
    }
    Ok(())
}
```

Configure the backend's `branch` profile with the branch template and a deny
list. `mkc-api` owns the E2B composition.

## Development

```sh
cargo nextest run -p mkc-branch-sandbox
cargo clippy -p mkc-branch-sandbox --all-targets -- -D warnings
cargo nextest run -p mkc-branch-sandbox --test connect_launcher_tests
```

The unit tests use `SandboxLifecycleMock`, `SandboxResumableLifecycleMock`,
`SandboxFilesMock` and `SandboxProcessesMock`, and one `Unimock` value serves
all four capabilities. They check the exact create requests, the argument
vector, folder, environment and time limit of each process, the write and the
delete of the token file, and each outcome. The POSIX integration tests run the
launcher with the `node` of `PATH`. They check the environment and the session
of the child, the PID file, the log, and the stop of an earlier connect. No
test sends a provider request.

### Key Code

- [Trait](./src/provider.rs): `BranchSandboxProvider`, which the worker calls,
  and its mock `BranchSandboxProviderMock`.
- [Provider](./src/sandbox.rs): `SandboxBranchProvider` and
  `BranchSandboxCapabilities`.
- [Requests](./src/request.rs), [outcomes](./src/outcome.rs) and
  [errors](./src/error.rs).
- [Lifecycle](./src/lifecycle.rs): the create request and its recovery, resume,
  pause, inspection, destruction and the inventory.
- [Check out](./src/checkout.rs) clones or restores the agent branch and sets its merge base.
- [Connect start](./src/connect.rs) with its [launcher](./src/connect_launcher.mjs),
  and [install](./src/install.rs) prepare the checkout to run.
- [Process runner](./src/process.rs) and the
  [fixed sandbox paths](./src/paths.rs).
- [Unit tests](./src/_tests_/sandbox/) and
  [launcher tests](./tests/connect_launcher_tests.rs).

`mkc-build-sandbox` runs one-shot build sandboxes over the same interface. Only
`mkc-api` depends on `sandbox-e2b` and constructs its backend.

### Related Docs

- [Agent sessions: branch sandboxes](../../docs/protocol/cloud/agent-sessions-sandbox.md).
- [Connected machines: codes](../../docs/protocol/cloud/connected-machines.md#codes).
- [mokly connect: secrets](../../docs/protocol/mokly-connect.md#secrets).
- [Cloud build runner: steps](../../docs/protocol/cloud/cloud-build-runner.md#steps),
  for the lockfile order.
- [Architecture: branch sandboxes](../../docs/architecture/cloud-branch-sandboxes.md).
