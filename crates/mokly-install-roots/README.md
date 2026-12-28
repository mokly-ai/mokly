# mokly-install-roots

`mokly-install-roots` gives the package roots of a Mokly configuration and the
folders that an install of its locked dependencies considers. Mokly selects
its base install roots with it. Mokly Cloud selects the folders of its build
and branch sandbox installs with it, so both install the same folders for one
configuration. `mokly connect` searches the package roots for the CLI of the
checkout. Keep `serde` and `serde_json` as its only dependencies, because
Mokly Cloud links this crate.

## Responsibilities

- Give the configuration folder and its ancestors in Node lookup order.
- Add the configured package roots to those folders.
- Give the install folder candidates of the package roots.
- Read `moduleResolution.packageRoots` from the bytes of a JSON
  configuration as repository paths.

## What This Crate Does

`folders::package_roots` lists the configuration folder and its ancestors,
nearest first, then each configured root that the list does not hold yet.
`folders::install_directories` lists the repository root, then each package
root and its ancestors, without repeats. A candidate that tracks a lockfile
is one install root. `configuration::configured_package_roots` joins each
configured value to the configuration folder lexically. It drops a value
that leaves the repository and every value of bytes that are not a JSON
configuration, because Mokly rejects such a configuration when it loads it.
A repeated key keeps its last value, as in Mokly's own load.
The [base dependencies contract](../../docs/protocol/mokly-base-dependencies.md)
and the [cloud build runner](../../docs/protocol/cloud/cloud-build-runner.md#steps)
use this rule.

## Quick Start

```rust
use mokly_install_roots::configuration::{configuration_directory, configured_package_roots};
use mokly_install_roots::folders::{install_directories, package_roots};

let path = "mokly.config.json";
let bytes = br#"{"moduleResolution":{"packageRoots":["ts"]}}"#;
let configured = configured_package_roots(path, bytes);
let roots = package_roots(configuration_directory(path), configured);
assert_eq!(roots, ["", "ts"]);
assert_eq!(install_directories(&roots), ["", "ts"]);
```

## Development

```bash
cargo nextest run -p mokly-install-roots
cargo test --doc -p mokly-install-roots
cargo clippy -p mokly-install-roots --all-targets -- -D warnings
```

### Key Code

- [`src/folders.rs`](./src/folders.rs) orders the package roots and the
  install folder candidates.
- [`src/configuration.rs`](./src/configuration.rs) reads the configured
  package roots.

### Related Docs

- [Base dependencies](../../docs/protocol/mokly-base-dependencies.md).
- [Cloud build runner](../../docs/protocol/cloud/cloud-build-runner.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
