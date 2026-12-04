# mkc-build-interface

Contracts for one cloud build attempt. Depend on this crate when a worker runs
a build or stores its redacted output. It owns no database or sandbox adapter.

## Responsibilities

- Define `BuildRunner`, `BuildLogSink`, and their unimock APIs.
- Keep request arguments typed and credentials out of diagnostics.
- Define steps, output streams, budgets, and the complete outcome set.

## What This Crate Does

`BuildRunner::run_detachable` accepts a `BuildRequest`, an `Arc<dyn BuildLogSink>`,
and a `BuildRunControl`. It returns a boxed future that callers can await or drop.
`BuildRunner::resume` takes a `BuildResumeRequest` with the attempt ID, the
original deadline, an opaque sandbox reference, and two raw file offsets.
The resume request carries no credentials. Both runner paths apply the
supervisor's publish result under the same
[deadline and record rules](../../docs/protocol/cloud/cloud-build-takeover.md#poll-loop).

The controlled futures return `BuildRunResult::Finished` with a normal
outcome or `BuildRunResult::Detached` after hand-off. The control requests
detach during supervised publish. `publish_launch_intended` commits launch
intent under the live lease before dispatch. Before this write, a first run
cleans up on drop unless the control takes ownership of the recorded sandbox.
From the write onward, both an outcome and a drop keep the sandbox.
Await `Detached` before releasing the lease. Call `destroy_retained_sandbox`
after a committed requeue, a committed finalization, or a read that confirms
the build no longer runs that attempt.

The sink receives the sandbox provider reference before checkout and each
step start before its first process. Chunks carry the attempt operation ID,
step, stream, and at most 64 KiB of redacted bytes. The sandbox runner redacts
both credential values and matches upload and installation token formats.
A chunk from a supervised publish output file also carries a half-open
range of the original file bytes that it represents. A publish offset
conflict passes the stream and stored offset to the control. It can request
detach or read from that offset. Runs without control read on. Other sink
failures end the attempt as infrastructure failure.

`Repository`, `HeadSha`, `Branch`, `ConfigPath`, and `UploadEndpoint` validate
arguments before use. `ConfigPath` requires a repository-relative path that
ends in `.json`, such as `mokly.config.json`. It refuses `.ts` paths and
leading option prefixes. The endpoint identifies one project's upload exchange.
`Secret` has no serialization and prints `[redacted]` in `Debug`.
`BuildRequest` diagnostics show only identity, deadline, and redacted tokens.

`mkc-build-sandbox` implements this interface. The publication worker owns
retry, persistence, and publication state policy. `Completed` means the
processes succeeded; the caller must still confirm the upload committed.

`BuildOutcome::StepFailed.cli_error` is an optional `cli_code::MoklyCliCode`.
The sandbox polls the publish supervisor files and parses the last plain
error from the complete stderr. The typed
codes are `UploadFailed`, `GitUncommitted` and `Unrecognized`.
The publication worker owns their failure and retry policy.

## Quick Start

```sh
cargo check -p mkc-build-interface
cargo test -p mkc-build-interface
```

Construct the typed request inputs with their `new` methods. Wrap each token
in `secret::Secret`. Supply the request and your sink to a `dyn BuildRunner`.

## Development

Tests validate argument safety, endpoint ownership, and secret diagnostics.
Both traits expose unimock APIs for callers' unit tests.

### Key Code

- [Runner](./src/runner.rs) and [log sink](./src/log.rs).
- [Request](./src/request.rs), [typed inputs](./src/input.rs), and [secret](./src/secret.rs).
- [Outcomes](./src/outcome.rs), [CLI codes](./src/cli_code.rs) and [errors](./src/error.rs).

### Related Docs

- [Cloud build runner](../../docs/protocol/cloud/cloud-build-runner.md).
- [Publish resume and detach](../../docs/protocol/cloud/cloud-build-takeover.md#resume).
- [Cloud build lifecycle](../../docs/protocol/cloud/cloud-builds.md).
- [Repository layout](../../docs/protocol/cloud/repository-layout.md).
