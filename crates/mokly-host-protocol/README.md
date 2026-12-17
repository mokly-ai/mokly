# mokly-host-protocol

`mokly-host-protocol` defines the JSON lines and the requests of version 1 of
`mokly host`, the hidden command that hosts one checkout for a program on the
same computer. The [`mokly-cli`](../mokly-cli/README.md) host command writes
these lines. `cargo xtask generate-types` generates TypeScript declarations
from the same types.

Depend on this crate from Rust code that writes or reads the host lines. The
desktop shell is TypeScript. It uses the generated declarations in
[`packages/desktop/src/generated/host/`](../../packages/desktop/src/generated/host/),
not this crate.

## Responsibilities

- Define the serialized shapes of the host lines, the serve states, the
  request errors, and the requests that a program writes.
- Give the two request errors, `invalid` and `unknown`.
- Give the root types to the TypeScript generator.

## What This Crate Does

The crate holds only the serialized shapes and the two error constructors. It
does no I/O. The
[local host protocol](../../docs/protocol/mokly-local-host.md#protocol) gives
the JSON format.

`mokly-cli` owns the rest of the protocol:

- the request parser, `Request::parse`, and the answer to a request of an
  unknown type,
- the waiting rule of each line kind,
- the writers of standard output and standard error.

The crate has no internal dependency, only `serde` and `ts-rs`. So `xtask`
builds it without the CLI, on every platform.

## Quick Start

```rust
use mokly_host_protocol::{HostLine, RequestError};

fn unknown_request_answer(id: &str) -> serde_json::Result<String> {
    serde_json::to_string(&HostLine::Answer {
        id,
        result: None,
        error: Some(RequestError::unknown()),
    })
}
```

After a change to a type, regenerate the TypeScript declarations from the
workspace root:

```bash
cargo xtask generate-types
```

## Development

```bash
cargo nextest run --locked -p mokly-host-protocol
cargo xtask check-generated-types
```

### Key Code

- [`src/lib.rs`](./src/lib.rs) defines `HostLine`, `ServeState`,
  `RequestError`, `RequestErrorCode`, and `HostRequest`.
  `visit_typescript_types` visits the root types for the generator.
- [`src/_tests_/wire_tests.rs`](./src/_tests_/wire_tests.rs) checks the exact
  JSON of each host line.

### Related Docs

- [Mokly local host](../../docs/protocol/mokly-local-host.md)
- [Rust core architecture](../../docs/architecture/rust-core.md)
