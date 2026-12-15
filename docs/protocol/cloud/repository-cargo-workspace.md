# Repository Cargo Workspace

This page holds the Rust workspace rules that the public crates meet: the
Cargo workspace, crate naming, what each public crate owns, and the pinned
public dependencies. It is a sub-contract of
[Repository directories](./repository-directories.md).

## Cargo Workspace

- One Cargo workspace at the root with `resolver = "3"`, edition 2024, and
  `version`, `license`, and `authors` at the Cargo workspace level.
- Every internal crate is listed under `[workspace.dependencies]` as
  `name = { path = "crates/name" }` and consumed with
  `name = { workspace = true }`.
- Crate names use the `mkc-` prefix. Suffixes carry meaning:
  - `-interface`: traits, DTOs, and error contracts shared across crates.
  - No suffix: a service, client, or domain crate.

## Crates

The crates and what each owns:

- `mkc-api-contract`: the public API contract: the operation contracts and
  the OpenAPI document root.
- `mkc-domain`: typed ids, value types, validation, permissions, the
  plan, catalogue and seat kinds, and the portable entry-path grammar
  with the cloud selection bound.
- `mkc-mokly-contract`: bounded gzip/tar decoding and the typed upload,
  ownership and review artifacts, returned as immutable validated bytes
  without HTTP, database or filesystem extraction; see
  Publication upload (`docs/protocol/cloud/publication-upload.md`).
- `mkc-live-interface` defines the live channel messages and relay
  contract. See [Live channel](./live-channel.md).
- `mkc-upload-memory-interface` and `mkc-upload-memory`: the shared
  nonblocking upload memory budget and its process-wide implementation.
  The seam sits below both `mkc-mokly-contract` and `mkc-publications`
  so that plan validation and blob handling share one budget without a
  dependency cycle.
- `mkc-email-templates`: the generated sign-in and invitation template files
  that `cargo xtask email-templates` regenerates from the mockup email
  definitions. The [email tooling guide](../../../apps/mockups/README.md)
  describes the generator. See [Email](./email.md) and
  Postmark sync (`docs/protocol/cloud/email-postmark-sync.md`).

## Dependencies

- `internal-error` and `rpc-error` are public Git dependencies pinned by
  `rev` in `[workspace.dependencies]`, so CI needs no credentials to fetch
  them.
- Rust source files are capped at 300 lines by the file-length lint. Tests
  live under `_tests_` directories beside the code they test.
