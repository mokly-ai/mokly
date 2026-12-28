# mokly-publish

`mokly-publish` prepares immutable static output for Mokly Cloud and implements
the public upload exchange. Callers use its traits for the exchange, Git
checks, file reads, HTTP, timing, cancellation, and reporting. The CLI
owns publication orchestration and the static output adapter.

## Responsibilities

- Reuse finalized upload metadata, ownership records, and file hashes.
- Enforce upload file-count and file-size limits.
- Send Plan, missing content blobs, and Complete through one origin.
- Apply bounded retries, one re-plan, cancellation, and digest accounting.
- Check committed HEAD and the complete checkout before and after the build.

## What This Crate Does

`mokly_model::output` owns the shared upload and ownership formats. The CLI
build adapter constructs `Prepared` from the installed artifact and its
`BlobSource`, then returns `Arc<Prepared>` to the command. `Prepared` holds the
typed metadata, finalized hashes, and compressed Plan body for all upload
rounds. Preparation rebuilds the manifest and marker from finalized data and
reads the index through the source. The Plan archive carries those three files,
so a receiver reads Changes from the index without another request.
Preparation releases the raw marker bytes after archive creation. Progress
uses the raw sizes of the archived files.
The installed index and every generation file enter the same upload inventory.
Disabled or unavailable Changes has no generation and null comparison metadata.
The index still records unavailable Changes and its selected base ref.

`Client` implements `Exchange`. It consumes `dyn Http`, `dyn Clock`, and
`dyn Reporter`. The HTTP adapter uses reqwest with rustls and AWS-LC.
Before an exchange, the CLI can use the same HTTP adapter to look up a
project by repository and config path. The lookup selects one same-origin
Plan URL for the supplied credential.
The adapter takes its client for each URL from `HttpClients` of `mokly-login`. A
request to a loopback receiver bypasses proxies and pins `localhost` to loopback.
TLS trusts both the operating system certificate store and bundled Mozilla
roots. An empty operating system store does not prevent public HTTPS uploads.
Redirects and implicit retries are disabled. The exchange owns five attempts
and one re-plan. A caller can use that re-plan to refresh its credential
after an authorization refusal. A failed Blob drops the other active
requests. The reporter resets the phase label at every Plan, including an empty re-plan.
Progress counts a digest once even when `missing` overlaps a Plan-archive digest.
Each Blob locates its file by digest in the ownership entries. The source reads
and checks the installed file when the Blob starts. All attempts of the Blob
reuse the prepared body. A Blob request for the manifest digest uses the
rebuilt manifest.
When a Plan lists gzip, each Blob uses gzip only when the compressed body is
smaller than the file. Otherwise it sends the exact file bytes. Progress size
counts decoded file bytes.

`Secret` holds every credential value as supplied, valid or not, and its
`Debug` output is redacted. Redaction matches each byte literally or as a
`%HH` escape in either hex case. A `%` in the text matches a literal `%` and
also starts an escape, and the longer match wins. The viewer URL check also
matches the parsed host without regard to ASCII case. Transport failures and
receiver rejections keep their fixed safe messages.

`mokly-git` supplies bounded process execution and cancellation. `GitCheckout`
checks committed HEAD and complete fixed-argv status. It excludes only pinned
owned paths, and reservation namespaces whose regular `.owner` contains the
exact ownership signature. It also excludes the `.owner` of a private directory
that becomes a namespace, because a stopped build can leave one. When such a
file is gone after the status, a build moved the directory into place, so
`GitCheckout` asks Git once more. The CLI owns static build orchestration and
private-directory allocation. Neither the static crate nor this crate depends
on the other; both use `mokly-model` output shapes.

The TLS provider compiles bundled C and assembly with a target C compiler and
archiver. Linux normally uses the cc builder; CMake is a fallback. Rustls
enables prebuilt NASM objects for Windows x64. The workspace forces
`AWS_LC_SYS_USE_SYSTEM=0` to disable automatic host libcrypto discovery. See
[the native TLS requirements](../../docs/protocol/developer-test-commands.md#native-tls-build-tools).

## Quick Start

```bash
cargo test -p mokly-publish
cargo run -p mokly-cli --bin mokly -- publish --help
```

For a client integration, construct `Client` at the composition root. Pass it
as `&dyn Exchange`. Create the `Prepared` upload from a finalized artifact
and a `BlobSource`. Call the exchange with the prepared upload, validated
`Settings`, and `&dyn Cancellation`. The receipt contains the upload counts,
publication outcome, and an optional normalized viewer URL.

## Development

```bash
cargo clippy -p mokly-publish --all-targets -- -D warnings
```

Unit tests use unimock and fake timing. Integration tests run a local fake
exchange and verify the public protocol fixtures. CLI process tests also compare
received bytes with the installed artifact, including both comparison sides,
imported CSS assets, removed entries, and unavailable Changes. The `mock` feature exposes
trait mocks to downstream tests.

### Key Code

- [`src/exchange.rs`](./src/exchange.rs) defines `Exchange` and `Client`,
  which send Plan, the missing Blobs, and Complete with bounded retries.
  `publish_with_refresh` accepts a caller-owned credential refresh.
- [`src/snapshot.rs`](./src/snapshot.rs) defines `BlobSource`, the checked read
  boundary, and `Prepared`, which holds the Plan archive and the ownership
  entries indexed by digest.
- [`src/settings.rs`](./src/settings.rs) defines `Settings`, the validated
  endpoint, credential, and concurrency, and `Token`, which wraps a `Secret`
  after the bearer-token grammar check. `Settings::new` takes a `Secret`.
- [`src/http.rs`](./src/http.rs) defines `Http` and `ReqwestHttp`, the
  one-attempt HTTP boundary and its rustls adapter.
- [`src/targets.rs`](./src/targets.rs) looks up the receiver's publish targets,
  selects one project, and validates its Plan URL.
- [`src/blob_body.rs`](./src/blob_body.rs) prepares one request body per Blob
  and uses gzip when it makes the body smaller.
- [`src/runtime.rs`](./src/runtime.rs) defines the injected `Clock`,
  `Cancellation`, and `Reporter` traits.
- [`src/checkout.rs`](./src/checkout.rs) defines `Checkout` and `GitCheckout`,
  which check committed `HEAD` and a clean checkout.
  [`src/status.rs`](./src/status.rs) reads the status records of Git.
- [`src/accounting.rs`](./src/accounting.rs) defines `Receipt` and
  `Progress`, the digest-based upload accounting.
- [`src/redaction.rs`](./src/redaction.rs) defines `Secret`, which holds a
  credential with redacted `Debug` output, and `SecretMatcher`, which finds
  every literal and percent-encoded occurrence of a credential in text and
  URLs. `SecretMatcher::occurrences` returns the byte range of each
  occurrence that reads input, overlapping ones included, so that the CLI
  redactor can hide them. An occurrence can leave out text that a line does
  not print. `Jump` in [`src/jumps.rs`](./src/jumps.rs) names each such text.
- [`../mokly-cli/src/publication/mod.rs`](../mokly-cli/src/publication/mod.rs)
  holds the CLI orchestration that calls this crate.

### Related Docs

- [Upload metadata and CLI](../../docs/protocol/mokly-upload.md).
- [Upload exchange](../../docs/protocol/mokly-upload-exchange.md).
- [Validation and limits](../../docs/protocol/mokly-upload-validation.md).
- [Static ownership](../../docs/protocol/mokly-export-ownership.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
