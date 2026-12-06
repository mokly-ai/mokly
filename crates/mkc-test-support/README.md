# mkc-test-support

`mkc-test-support` provides pure fixture builders and the shared server start
allowance for Mokly Cloud tests. Use it as a dev-dependency when tests need
deterministic input data, or when a test starts a cloud server process,
directly or through a script.

## Responsibilities

- Build predictable fixtures without filesystem, clock, or network access.
- Hold the shared start allowance for a cloud server start, and pass it to a
  child process.
- Keep shared test inputs separate from application dependencies.

## What This Crate Does

`text::numbered_lines` creates a requested number of newline-terminated,
nonempty lines. A test of a line limit can use it to build input at the limit
and past it. No code outside this crate calls it yet.

`server_start::SERVER_START_ALLOWANCE` is the start allowance that
[CI test timing](../../docs/protocol/ci-test-timing.md#assertion-rule)
requires. It is the longest time that a test waits for the API or the
catalogue server to report its address. A test that starts the process itself
waits up to it. `server_start::pass_server_start_allowance` sets
`MKC_TEST_START_ALLOWANCE_SECONDS` on a child command. The `Api` helper of the
smoke scripts under `scripts/cloud` reads that variable, so each server start of
a script waits up to the same allowance.

This crate contains no application data or production behavior. Runtime trait
boundaries are mocked with unimock in the crate that owns the behavior;
integration fixtures with real IO live beside their integration tests.

## Quick Start

Add `mkc-test-support = { workspace = true }` under `[dev-dependencies]`:

```rust
use mkc_test_support::text::numbered_lines;

let oversized = numbered_lines(301);
assert_eq!(oversized.lines().count(), 301);
```

Pass the start allowance to a smoke script that starts the API:

```rust
use std::path::Path;
use std::process::Command;

use mkc_test_support::server_start::pass_server_start_allowance;

let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../scripts/cloud/smoke_api.py");
let mut command = Command::new("python3");
command.arg(script).arg(env!("CARGO_BIN_EXE_mkc-api"));
let output = pass_server_start_allowance(&mut command).output().unwrap();
assert!(output.status.success());
```

## Development

```sh
cargo test -p mkc-test-support
cargo clippy -p mkc-test-support --all-targets -- -D warnings
```

### Key Code

- [text.rs](./src/text.rs) — `numbered_lines`, which produces exactly the requested number of newline-terminated nonempty lines.
- [text_tests.rs](./src/_tests_/text_tests.rs) — the boundary test for zero, one, 300 and 301 lines.
- [server_start.rs](./src/server_start.rs) — `SERVER_START_ALLOWANCE`, the start allowance of a cloud server process; `SERVER_START_ALLOWANCE_ENV`, the name of the variable that carries it to a child process; and `pass_server_start_allowance`, which sets that variable on a child command.

### Related Docs

- [CI test timing](../../docs/protocol/ci-test-timing.md) — the start allowance that `server_start` holds.
- [Cloud smoke scripts](../../scripts/cloud/README.md) — the scripts that read the allowance.
- [Repository layout](../../docs/protocol/cloud/repository-layout.md)
- [Repository get started guide](../../docs/development/cloud.md)
- [Architecture](../../docs/architecture/cloud.md) — the components, their boundaries, and the data flows this crate takes part in.
