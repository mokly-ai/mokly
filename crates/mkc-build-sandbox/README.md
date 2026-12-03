# mkc-build-sandbox

Run one cloud build through the provider-neutral sandbox interface. Depend on
this crate at the composition root to construct a `dyn BuildRunner`.

## Responsibilities

- Create or recover one bounded sandbox and protect it after launch intent.
- Check out the exact head, install tracked dependencies, and run the public CLI.
- Deliver redacted output without waiting for the log sink on the reading task.
- Resume supervised publish in its existing sandbox and detach for hand-off.

## What This Crate Does

`SandboxBuildRunner` implements `mkc-build-interface::runner::BuildRunner`.
It accepts `BuildSandboxCapabilities` and `Arc<dyn BuildClock>`. The
capabilities are the `SandboxLifecycle`, `SandboxFiles`, and
`SandboxProcesses` trait objects, usually clones of one backend. It selects the
`build` profile with public egress and a one-shot lifetime. The caller uses
`policy::denied_destinations` to configure that profile before constructing
the runner. The helper adds ranges the pinned adapter omits, including IPv6
multicast, and canonicalizes at most 32 extra IP or CIDR rules.

Every process uses direct argv, a working directory, and an environment map.
Command display quotes only empty values or values with characters outside
`A-Za-z0-9@%+=:,./_-`, and escapes apostrophes inside single quotes.
Git reads its installation token from a workload-owned 0600 file. The publish
launcher, supervisor, and CLI receive the upload token in their environment.
The runner follows the contract's fetch
ladder and lockfile order. An installed CLI must report a SemVer at or above
`MIN_MOKLY_VERSION` (0.25.0). Without a local CLI it runs the newest npm release,
`@mokly/mokly@latest`, through `npm exec`. The receiver accepts upload envelope
3, ownership marker 3 and catalogue index 10.
The runner creates no worktree files before install. Its credential file stays
under `/home/user`. The configuration path ends in `.json`, such as
`mokly.config.json`. The CLI builds in a private directory outside the
worktree. The consumer must ignore install and build output.
Dirty files fail publish with `git-uncommitted`.

The runner reports the sandbox provider reference to the sink before checkout.
A short Node launcher passes the remaining attempt budget to the publish
supervisor after the worker commits launch intent. The supervisor runs the CLI
in its own process group with the original arguments, cwd, and environment.
The publish environment sets `MOKLY_PROGRESS=redraw`.
At the end of the budget it stops the group. It writes both output files,
a heartbeat, and an atomic exit or timeout record outside the worktree.
After an ambiguous launcher reply, the runner polls for the heartbeat or
terminal record. It dispatches once. The
[poll loop](../../docs/protocol/cloud/cloud-build-takeover.md#poll-loop)
allows a 30-second grace for the record and final log delivery. The
heartbeat and final file-read progress limits are 60 seconds.

`resume` polls the same files from the stored stdout and stderr offsets. Its
heartbeat window starts when resume begins. It keeps the original deadline.
It starts no process, writes no command line, and parses the entire stderr
file for a failed exit even when only the tail reaches the sink. It uses
the same bounded terminal record reader as the first worker.

Each stream has a 64 MiB cap. Redaction matches the two credential values,
the `mkb_` upload token format, and the `ghs_` GitHub installation token
format. It holds only trailing bytes that may continue a token in the next
read. A forced stop discards incomplete token candidates.
Chunks end at newlines or the 64 KiB limit. A limit cut moves back at most
three bytes for a valid UTF-8 prefix that can be completed. Invalid bytes
stay unchanged, each cut makes progress, and finished streams drain in full.
The one-second timer also emits line-free output below the size limit. A
timer cut keeps an incomplete UTF-8 prefix for the next event. A publish
chunk carries the range of original file bytes that it represents. Bytes
still held by redaction or chunk cutting do not advance that range. The
last plain code in the complete publish stderr becomes a typed `MoklyCliCode`.
Unknown codes become `Unrecognized`. A separate task delivers chunks. On a
publish offset conflict, it discards queued chunks. The caller can detach or
restart reads at the stored offset and the other stream's last acknowledged
position. Other sink failures and stalled delivery end the run as
infrastructure failure. Provider and sink error text is excluded from the
outcome's source chain, since it may contain credentials.

The runner requires a Tokio runtime with time enabled. Await the future from
`BuildRunner::run_detachable` to execute a new build. A drop before the intent
write stops the stream and starts bounded cleanup. On clean stop, the control
can retain a recorded sandbox for cleanup after the worker requeues.
A dropped create uses recovery only. From the intent write onward, an
outcome or a drop keeps the sandbox. The worker calls
`destroy_retained_sandbox` after finalization, requeue, or a lease-loss read
that confirms the attempt ended. The provider lifetime is the cleanup backstop.
`run_detachable` observes a detach request after the supervisor launches.
`resume` accepts the same control. On detach, the runner stops file polling
and waits for the in-flight sink write before returning `Detached`. The
sandbox and its supervisor stay available for takeover.
Failed or timed-out destruction preserves the build outcome. The warning
contains only the build ID, attempt operation ID and safe failure fact.
Reconciliation and the one-shot lifetime remove the sandbox.

## Quick Start

```rust
use std::sync::Arc;
use mkc_build_interface::runner::BuildRunner;
use mkc_build_sandbox::clock::{BuildClock, SystemBuildClock};
use mkc_build_sandbox::runner::{BuildSandboxCapabilities, SandboxBuildRunner};
use sandbox_interface::{SandboxFiles, SandboxLifecycle, SandboxProcesses};

fn runner<B>(backend: Arc<B>) -> mkc_build_interface::error::Result<Arc<dyn BuildRunner>>
where
    B: SandboxLifecycle + SandboxFiles + SandboxProcesses + 'static,
{
    let sandbox = BuildSandboxCapabilities {
        lifecycle: backend.clone(),
        files: backend.clone(),
        processes: backend,
    };
    let clock: Arc<dyn BuildClock> = Arc::new(SystemBuildClock);
    Ok(Arc::new(SandboxBuildRunner::new(
        sandbox, clock, "production-builds".into(),
    )?))
}
```

Supply the backend's `build` profile, the log sink, and a `BuildRunControl`.
Call `run_detachable(request, sink, control).await`. `mkc-api` owns E2B composition.

## Development

```sh
cargo test -p mkc-build-sandbox
cargo check -p mkc-build-sandbox
cargo xtask toolchain-pins
cargo nextest run -p mkc-build-sandbox --test publish_supervisor_tests
```

Tests use `SandboxLifecycleMock`, `SandboxFilesMock`, `SandboxProcessesMock`,
`BuildClockMock`, and `BuildLogSinkMock`. One `Unimock` value serves all three
capabilities.
They cover exact requests, failure classes, output bounds, resume offsets,
offset conflicts, detach, and cancellation.
The POSIX integration tests use `node` from `PATH` to check terminal records
and process-group expiry. The tests make no E2B requests. The live template proof belongs to the
[build template runbook](../../docs/ops/build-template.md).

### Key Code

The [Cargo workspace manifest](../../Cargo.toml) pins `sandbox-interface` and
`sandbox-e2b` from the public [sandbox repository](https://github.com/futex-ai/sandbox)
to revision `5d856dbc03956a622a04d43e83198e519b390c84`.
That revision carries `cwd` and `envs` on streaming process requests. Its
one-shot create leaves `autoPauseMemory` out of the request body, because E2B
rejects `autoPauseMemory: false` when `autoPause` is `false`.
`mkc-build-sandbox` uses the interface for execution; `mkc-publications` uses
it for reconciliation. Only `mkc-api` depends on `sandbox-e2b` and constructs
its backend.

- [Runner](./src/runner.rs) opens a new attempt or resumes one. [Cleanup](./src/cleanup.rs) owns sandbox destruction.
- [Checkout](./src/checkout.rs), [install](./src/install.rs), and [publish](./src/publish.rs).
- [Process driver](./src/process.rs), [stream reader](./src/output.rs), and [shared log staging](./src/process_log.rs).
- [Supervisor asset](./src/publish_supervisor.mjs), [launcher](./src/supervisor.rs), and [poll loop](./src/publish_poll.rs).
- [Publish execution](./src/publish_run.rs) coordinates polling, sink conflicts, and detach.
- [Redaction](./src/redact.rs).
- [Chunk cutter and CLI parser](./src/buffer.rs).
- [Build deny rules](./src/policy.rs) and [CLI versions](./src/versions.rs).
- [Runner tests](./src/_tests_/runner/).
- [Supervisor integration tests](./tests/publish_supervisor_tests.rs).

### Related Docs

- [Cloud build runner](../../docs/protocol/cloud/cloud-build-runner.md).
- [Cloud build sandbox](../../docs/protocol/cloud/cloud-build-sandbox.md).
- [Supervised publish](../../docs/protocol/cloud/cloud-build-takeover.md#supervisor).
- [Upload exchange](../../docs/protocol/cloud/publication-upload-exchange.md).
