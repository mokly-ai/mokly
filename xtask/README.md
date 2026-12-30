# Mokly xtask

`xtask` owns the public verification of the repository: the Mokly suites and
the public cloud suites. It is an internal task runner and is not published to
npm or crates.io. Its library also serves the private task runner of Mokly
Cloud, `mkc-xtask`, which runs the private cloud suites; its guide is the
private task runner guide (`crates/mkc-xtask/README.md`). The
[boundary](../docs/protocol/repository-layout.md#boundary) of the repository
layout gives the paths that its code may use.

## Responsibilities

- Run the complete public gate, `cargo xtask check`, and each selected suite.
  The [CI verification contract](../docs/protocol/ci-verification.md) owns the
  suite boundaries and the report evidence.
- Export a small library for the private task runner: the command boundary,
  the suite steps, the shard type, the policy boundary and diagnostics, the
  shared readers, and the remote runner with a caller's plan and Testbox
  workflow. [Library](#library) lists it.
- Run the live dependency audit first. Baseline mode is the default and fails
  on new issues or audit errors. Strict mode serves release and dependency
  update checks.
- Build the `mokly` binary for the host target and write the TypeScript types
  that the catalogue, model, and sidecar crates generate. Compare their exact bytes with
  `check-generated-types`, also required by Repository and CI.
- Enforce the 300-line limit on every Rust file under `xtask/` and `crates/`.
- Enforce the limits on changed TypeScript and JavaScript files (300 lines)
  and changed protocol Markdown (250 lines, or the exact reviewed cap in
  `xtask/protocol-document-caps.json`) against the fetched `origin/main`.
- Ratchet JavaScript and TypeScript file length, protocol caps, and unused
  internal exports against the branch point. Ratchet public package exports
  against release tags.
- Keep local gate coverage equal to CI checks on the host platform. Every
  Native command has local coverage; `npm run build` covers the host build.
- Run explicit and automatic remote checks on one Testbox per command with
  complete shard evidence.
- Stop warmed boxes on success, failure, SIGINT, SIGTERM, and SIGHUP.

## What This Crate Does

### Commands

| Command                                               | Effect                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cargo xtask check`                                   | Runs the local suites in sequence, in one checkout. Native runs only when selected. `--suite <name>` runs one suite.                                                                                                                                                                                   |
| `cargo xtask executor`                                | Prints the executor that `check` selects, without warming boxes or running suites.                                                                                                                                                                                                                     |
| `cargo xtask build-native`                            | Builds the `mokly` binary for the host target. `--fixture-output DIRECTORY` builds the contract fixture binary, with the version `0.0.0`, into the Cargo target directory `placeholder-version` under that directory and installs nothing.                                                             |
| `cargo xtask rust-test-shard --partition INDEX/TOTAL` | Runs the Rust test units of one weighted test shard with nextest. `--no-fail-fast` reports every failure. `--native` leaves out the platform-neutral tests of the [native test scope](../docs/protocol/ci-verification-repository.md#native-test-scope). The repository and native test shards run it. |
| `cargo xtask generate-types`                          | Writes the TypeScript types that the catalogue, model, and sidecar crates generate.                                                                                                                                                                                                                    |
| `cargo xtask mokly-fixtures [--check]`                | Builds workspace Mokly and regenerates the cloud contract fixtures, or rejects fixture drift.                                                                                                                                                                                                          |
| `cargo xtask openapi [--check]`                       | Generates the Rust-owned OpenAPI document and app client, or rejects drift. [Generation](../docs/api/README.md#generation) names the writer.                                                                                                                                                           |
| `cargo xtask email-templates [--check]`               | Generates email templates, or checks drift and runs mutation tests.                                                                                                                                                                                                                                    |
| `cargo xtask boundary`                                | Checks that `xtask` and `mokly-*` crates use no `mkc-*` crate, and MIT manifests and imports under `packages/` use no AGPL source.                                                                                                                                                                     |
| `cargo xtask check-generated-types`                   | Checks exact generated bytes and rejects missing, changed, or extra generated files. It writes no files and runs in Repository and CI.                                                                                                                                                                 |
| `cargo xtask rust-file-length-lint`                   | Audits every Rust file under `xtask/` and `crates/` against the 300-line limit.                                                                                                                                                                                                                        |
| `cargo xtask source-file-length-lint`                 | Audits the changed TypeScript, JavaScript, and protocol Markdown files against their limits. `--all` audits every scoped file.                                                                                                                                                                         |

Every subprocess starts at the workspace root, even when xtask starts in a
subdirectory. `npm run build` builds the host target too, then the UI, model,
frame, and viewer packages, the shim, and the sidecar.
Remote program discovery uses the command runner's Node shim resolver. On
Windows it also finds native programs whose names omit the `.exe` suffix.
On Windows, both subprocess adapters select the `.cmd` shims for npm, npx,
Corepack, pnpm, and Yarn. Other executable names and explicit paths stay intact.
Arguments remain separate from the program name.

### Suites

| Suite      | Content                                                                                                                                                                                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository | Every check of the [repository gate list](../docs/protocol/ci-verification-repository.md#repository-boundary), in the listed order.                                                                                                                                         |
| Viewer     | The required Bun type check of every project, then every discovered Node test file under `tests/`, `packages/viewer/tests/`, `packages/ui/tests/`, `packages/model/tests/`, and `packages/frame/tests/`. `--shard` runs one whole-file partition; only shard 1 type checks. |
| Browser    | Every Playwright spec against one `mokly serve` of the example catalogue per worker, with zero retries. `--shard INDEX/TOTAL` runs one whole-file partition. Remote runs use the CI shard total; the local gate runs the suite unsharded.                                   |
| Native     | Build the `mokly` binary once, check Rust formatting and Clippy, and run the Rust tests of `mokly-*` and `xtask`. Hosted CI runs `--suite native` shards on macOS and Windows runners.                                                                                      |

A selected suite is partial verification. The unqualified command is the
complete gate. A local run stops at the first failed suite. A remote run
reports every failed suite. Rerun one failed suite with `--suite <name>`.
The complete local gate also runs `npm run test:delivery:prepared` after the
browser suite. It builds the example and checks portable design specs through
static HTTP and file URLs. Remote verification runs this command on a
separate Testbox after building the source. Hosted CI has a separate
required static-delivery job.
The local gate gets native build coverage from Viewer and Rust checks from
Repository. It does not repeat them in Native. Hosted native jobs repeat that
coverage on their own operating systems and are required by `Required CI`.

Viewer and Browser build the binary and viewer bundle first through
`npm run build`, then call only the strict runners, which skip the build and
fail when the build output is missing. Native builds the host binary through
`cargo xtask build-native`. Each browser worker's Serve renders the example catalogue from its
sources into the render cache, and the tests read nothing back from the
repository. Every suite rejects skips and todos.

`--shard INDEX/TOTAL` is valid with `repository`, `viewer`, `browser`,
`native`, `cloud-mockups`, and `cloud-site`. It uses one-based
integers with `INDEX <= TOTAL`. An unknown suite, a malformed shard, or a
shard with another suite fails before any subprocess starts. With two or more
repository or native shards, shard 1 runs the checks and each later shard runs
`cargo xtask rust-test-shard` for its share of the Rust test units, under the
[suite shard rule](../docs/protocol/ci-verification-repository.md#suite-shards).

The [cloud suite table](../docs/protocol/ci-verification.md#cloud-suites)
names the public cloud suites and their required checks. Each suite can run
with `--suite`. The mockup and site suites accept `--shard INDEX/TOTAL`, as
[Repository checks](../docs/protocol/cloud/repository-checks.md#mockup-and-site-shards)
define. Cloud suites fail when a tool is missing or a runner reports skipped,
ignored, pending, or todo tests. No public cloud suite needs Postgres.
`cloud-crates` checks the public `mkc-` crates of
[`PUBLIC_CLOUD_CRATES`](./src/check/cloud_crates.rs). A unit test holds the
list equal to the `mkc-` crate folders that hold at least one file that Git
matches with a glob of `scripts/split/public-paths.txt`.
Mockup and site browser checks need Playwright Chromium. The Linux desktop
check also needs Xvfb, D-Bus and GNOME Keyring.

Repository installs the root npm lockfile and runs shared whole-repository
checks once. Rust formatting and file length cover every crate. Repository
Clippy and Rust tests select only `mokly-*` and `xtask`. `cloud-crates`
covers the public `mkc-` crates, and the private `cloud-rust` the others.
The Native suite selects only Mokly crates and xtask on every host.
Repository, Native, and `cloud-crates` run their Rust tests with cargo-nextest,
then their doc tests with `cargo test --doc`, under the
[Rust test runner](../docs/protocol/ci-verification-repository.md#rust-test-runner)
contract. Each first runs `xtask/scripts/require-nextest.mjs`, which fails
with install commands when `cargo nextest` is missing or older than the
requirement. Install the version
that `.config/nextest.toml` requires, for example with
`cargo install cargo-nextest --locked --version 0.9.152`.
Three remote cloud workers cover the crates, the app, and the web suites. Each
worker attempts every assigned suite and reports each failure. The
[remote guide](remote/README.md#remote-runs) lists the groups.
Cloud workers select the Node installation in `MOKLY_CLOUD_NODE_BIN`.
The Testbox keeps the separate Mokly Node installation for report commands.

`toolchain-pins` reads the pin table of
[Repository toolchains](../docs/protocol/repository-toolchains.md) and compares
`rust-toolchain.toml`, `.nvmrc`, the root `package.json`, the Node ranges of
the root and `apps/site`, `.config/nextest.toml`, the `cargo-nextest@`
install of `ci.yml`, and the installed `rustc`,
`node`, `npm`, and `cargo nextest`. `openapi-lint` checks the API error reasons
of `docs/api/openapi.json` against the REST catalogue, and the reason mentions
of each page of `docs/protocol/cloud/` that `scripts/split/public-paths.txt`
names. The private task runner checks the other pages with the same
validators.
`whitespace` rejects trailing spaces, missing final newlines, and final blank
lines in Git-visible text. It reads `.gitattributes` in one batch. `-text`
preserves fixture bytes. The `whitespace` attribute can permit trailing
whitespace or final blank lines while the other checks still apply.

Hosted CI runs the Viewer and Browser suites on Node 22.15.0. A Release
Please pull request also runs the Viewer suite on Node 24, under the
[runtime profiles](../docs/protocol/ci-workflow.md#runtime-profiles).
`Required CI` validates the report aggregate under the
[report evidence rules](../docs/protocol/ci-verification.md#inventory-and-report-evidence).

### Concurrency

The [test concurrency contract](../docs/protocol/ci-suite-evidence.md#test-concurrency)
sets the limits. Node runs at most half of the available CPUs' worth of test
files at once, never fewer than two. Playwright uses one worker. Each
Playwright worker owns one example server on a free loopback port. The shim
uses `--base refs/mokly/browser-suite-no-base --no-watch --port 0 --sidecars 1`.
The shared example waits for unavailable Changes and one Git diagnostic. `MOKLY_UNIT_CONCURRENCY` replaces the
Node file limit and `MOKLY_PLAYWRIGHT_WORKERS` replaces the worker count. Each
accepts only a positive decimal integer.

### Length Audits And Ratchets

The Rust file-length auditor runs inside xtask with the same failure
semantics as the listed commands. It audits every Rust file under `xtask/`
and `crates/` on every run. There is no ratchet and no override.

The source and protocol auditor is an xtask-invoked Node command. It finds the
workspace root with Git and checks the files changed against the fetched
`origin/main`, plus working-tree and non-ignored untracked files. It covers
`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.mts`, and `.cts` anywhere in
the repository and `docs/protocol/**/*.md`. Git-ignored untracked files are
the only exclusion. During an uncommitted merge it compares the resolved tree
with `origin/main`, so main-only additions are not false violations. Fetch
`origin/main` before you run it.

The [repository ratchet contract](../docs/protocol/verification-ratchets.md)
owns the exact scopes and exceptions. Length, protocol-cap, and
unused-internal-export analysis compare with `git merge-base HEAD origin/main`.
Module analysis covers the `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.mjs`, and
`.cjs` modules under the source roots that the contract names for each ratchet:
[file length](../docs/protocol/verification-ratchets.md#javascript-and-typescript-file-length)
and
[unused internal exports](../docs/protocol/verification-ratchets.md#unused-internal-exports). The
internal-export baseline in `unused-internal-exports.txt` is sorted and
shrink-only across the branch. Protocol caps scan `docs/protocol/**`
recursively except `fixtures/`. The public-package-export ratchet compares
each released package with its newest matching release tag reachable from
`HEAD`. Full history and tags are required; when a release tag is unavailable,
fetch it with `git fetch --tags origin` and retry.

### Dependency Audit

`--dependency-audit <baseline|strict>` defaults to `baseline`. It is valid
for the complete gate and the repository suite. An explicit flag with another
suite returns a typed error before any subprocess starts. Baseline mode calls
`npm run dependencies:check -- --baseline`. It audits every dependency
category of the lockfile against the live registry, prints issues already
present at the comparison commit as inherited notices, and fails on new
issues or audit errors. Strict mode calls `npm run dependencies:check`, which
fails on every uncovered finding and invalid exception record. Ordinary pull
requests and every push use baseline mode. Release Please pull requests,
dependency update pull requests, release publishing, and the scheduled `main`
audit use strict mode. A remote complete gate passes the same mode to the
repository command on its Testbox. The
[baseline audit contract](../docs/protocol/dependency-audit-baseline.md)
defines the comparison. Reviewed exceptions have exact dev-only paths,
inclusive UTC end dates, and a maximum 31-day window under the
[dependency security contract](../docs/protocol/dependency-security.md#reviewed-workspace-exceptions).

`npm run dependencies:check:rust` follows the npm audit in both modes. It
builds pinned `cargo-audit` 0.22.2 with the reviewed tool lockfile and audits `Cargo.lock` against the live
RustSec database with `.cargo/audit.toml`. Unexcepted vulnerabilities and audit
errors stop the suite. The configuration records the single dated exception
and its review conditions. The daily
audit and read-only release preparation run the same command, including when release
verification reuses CI evidence. npm exceptions do not cover Rust findings.

### Executors

The [remote verification reference](./remote/README.md#executors) describes
executor selection and child environments.

### Remote Runs

The [remote verification reference](./remote/README.md#remote-runs) describes
snapshots, one-box-per-command execution, reports, and cleanup.

### Library

The library of `xtask` is the base of the private task runner. `mkc-xtask`
uses it through a Cargo git dependency at the pinned public commit. The
library holds no
private name, so a public change never needs the private crate. It exports:

| Module                                                       | Use                                                                                                                         |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| [`command`](./src/command/mod.rs)                            | `CommandSpec` with strict skips, environment changes, and a JSON plan for a wrapper; `CommandRunner` and its system adapter |
| [`check::steps`](./src/check/steps.rs)                       | `Step` (one command or concurrent lanes), `run_steps`, and `require_nextest`                                                |
| [`check::request::Shard`](./src/check/request.rs)            | The validated `INDEX/TOTAL` shard                                                                                           |
| [`check::cloud_crates`](./src/check/cloud_crates.rs)         | `PUBLIC_CLOUD_CRATES`, which the private Rust suite leaves out                                                              |
| [`policy::environment`](./src/policy/environment.rs)         | The policy boundary `Environment`, its system adapter, and `text`                                                           |
| [`policy::diagnostic`](./src/policy/diagnostic.rs)           | `Violation`, the diagnostics of every policy, the private ones included                                                     |
| [`policy::pins`](./src/policy/pins.rs)                       | `rows` of a Markdown pin table, `nextest_installs` of a workflow, and `compare`                                             |
| [`policy::openapi_reasons`](./src/policy/openapi_reasons.rs) | The REST reason `catalogue` and the `page` reason validator                                                                 |
| [`policy::split`](./src/policy/split.rs)                     | `public_files`: the files that a glob of the public path list matches                                                       |
| [`executor::Executor`](./src/executor.rs)                    | The `auto`, `local`, and `remote` modes                                                                                     |
| [`remote::gate::Gate`](./src/remote/gate.rs)                 | The executor choice of a complete check, with remote runs on a caller's Testbox workflow                                    |
| [`remote::plan::RunCommand`](./src/remote/plan.rs)           | One box command of a caller's plan, with shell-safe values                                                                  |
| [`error`](./src/error.rs)                                    | The error contract that the library returns                                                                                 |

With the `mock` feature, the `CommandRunner` and `Environment` traits also
export their `unimock` mock APIs for the private unit tests.

## Quick Start

```bash
cargo xtask check
cargo xtask check --dependency-audit strict
cargo xtask check --executor local
cargo xtask check --executor remote
cargo xtask executor
cargo xtask check --suite repository
cargo xtask check --suite viewer
cargo xtask check --suite native
cargo xtask check --suite native --shard 2/5
cargo xtask check --suite browser
cargo xtask check --suite viewer --shard 1/2
cargo xtask check --suite browser --shard 1/10
cargo xtask check --suite cloud-crates
cargo xtask check --suite cloud-mockups --shard 1/5
cargo xtask check --suite cloud-fixtures
cargo xtask mokly-fixtures
cargo xtask openapi --check
cargo xtask openapi-lint
cargo xtask toolchain-pins
cargo xtask build-native
cargo xtask generate-types
cargo xtask check-generated-types
cargo xtask rust-file-length-lint
cargo xtask source-file-length-lint
cargo xtask source-file-length-lint --all
```

Remote checks need `blacksmith`, `rsync`, and `ssh` on `PATH`, and a pushed
ancestor in the local origin refs. Set `BLACKSMITH_ORG_TOKEN` for org-key
login. A local complete gate and `--suite viewer` need the Bun version in
[`.bun-version`](../.bun-version) on `PATH`. Xtask never installs it. The
[development guide](../docs/development/README.md) shows the installation.
For targeted test runs during development, use the
[developer test commands](../docs/protocol/developer-test-commands.md).

## Development

`cargo xtask` builds its executable in `target/xtask/`. Inner workspace Cargo
commands use `target/`, and native artifact builds use `target/native/`.
These separate directories prevent workspace tests from replacing the running
xtask executable on Windows.

The CLI integration fixtures use the built workspace packages and host native
binary. After `npm ci`, prepare those outputs before standalone crate tests.
Repository and Native prepare these outputs before their Rust tests.

The Mokly contract fixture tests run the generator in private repositories.
Checks that edit the generated files use separate byte copies of the output.
The viewer corpus checks start from a copy of the checked-in fixtures and
regenerate after each edit. Independent generator calls run concurrently.

Run the crate tests directly when you change command orchestration:

```bash
npm run build
cargo test -p xtask
cargo fmt --all -- --check
cargo clippy -p xtask --all-targets -- -D warnings
```

The `*_adapter_tests.rs` files under `src/remote/_tests_/`,
`src/remote/clients/_tests_/`, and `src/remote/snapshot/_tests_/` test
operating-system boundaries with real shell children and temporary
directories. The base and snapshot adapter tests create real Git repositories
in temporary directories. They use readiness signals and expected-state
waits, and they never assert elapsed time, as the
[test timing contract](../docs/protocol/ci-test-timing.md) requires. Fixture
Git setup and inspection use
[`git_test_runner.rs`](./src/remote/_tests_/git_test_runner.rs) with an empty
global config file and system config disabled. Code under test uses
`SystemProcess` with its real config, and captured requests record only that
code.

### Key Code

- [`src/lib.rs`](./src/lib.rs) owns the internal library. The thin
  [`src/main.rs`](./src/main.rs) calls its CLI entry point.
- [`src/artifacts.rs`](./src/artifacts.rs) owns native package builds,
  generated TypeScript, and the standalone generated-byte check.
- [`src/cli.rs`](./src/cli.rs) parses and dispatches commands.
  Its `run_at` entry point supplies a workspace to isolated integration
  fixtures. The binary retains its build-time workspace root.
  [`src/remote/gate.rs`](./src/remote/gate.rs) selects the effective executor
  for `check` and `executor`. [`src/executor.rs`](./src/executor.rs) parses
  executor modes and flag precedence.
- [`src/check/request.rs`](./src/check/request.rs) validates suite, shard,
  and dependency audit selections before subprocesses start.
  [`src/check/commands.rs`](./src/check/commands.rs) defines the shared suite
  steps: single commands and groups of concurrent lanes. [`src/check/runner.rs`](./src/check/runner.rs)
  runs them through injected process and file auditors.
- [`src/check/rust_targets.rs`](./src/check/rust_targets.rs) reads the Rust
  test units from Cargo metadata, and
  [`src/check/rust_partition.rs`](./src/check/rust_partition.rs) assigns them
  to the test shards by the weights in
  [`rust-test-weights.json`](../scripts/verification/rust-test-weights.json).
  [`src/check/native_scope.rs`](./src/check/native_scope.rs) states the rule
  for the tests that the native suite leaves out and builds the filter.
  [`src/check/native_scope/neutral.rs`](./src/check/native_scope/neutral.rs)
  lists the platform-neutral tests, grouped by reason, and
  [`src/check/native_scope/stress.rs`](./src/check/native_scope/stress.rs)
  lists the stress tests.
- [`src/check/cloud_commands.rs`](./src/check/cloud_commands.rs) maps the
  public cloud suites to combined-workspace commands, and
  [`src/check/cloud_crates.rs`](./src/check/cloud_crates.rs) owns the public
  cloud crates. [`src/check/tasks.rs`](./src/check/tasks.rs) defines fixture
  and email generation.
- [`src/policy/runner.rs`](./src/policy/runner.rs) dispatches boundary,
  toolchain, whitespace, and OpenAPI checks through the injected repository IO.
  [`src/policy/split.rs`](./src/policy/split.rs) lists the files that a glob of
  the public path list matches.
  [`src/policy/boundary.rs`](./src/policy/boundary.rs) checks Cargo metadata.
  [`scripts/boundary-imports.mjs`](./scripts/boundary-imports.mjs) checks npm
  manifests and parses imports with TypeScript resolution.
- [`scripts/mokly-fixtures.mjs`](./scripts/mokly-fixtures.mjs) generates cloud
  fixtures from the workspace CLI and a frozen viewer client. Its runtime helper
  isolates Git identity, cache state, and loopback uploads.
  [`scripts/mokly-fixture-viewer.mjs`](./scripts/mokly-fixture-viewer.mjs)
  unpacks the frozen client for the export captures and refreshes it.
  [`scripts/mokly-fixture-cli.mjs`](./scripts/mokly-fixture-cli.mjs) builds
  the CLI of these captures with the placeholder version.
- [`scripts/strict-command.mjs`](./scripts/strict-command.mjs) streams cloud
  commands and rejects reported test skips. [`scripts/testbox-cloud.mjs`](./scripts/testbox-cloud.mjs)
  exports the cloud worker of a box: it validates the remote source
  fingerprint and attempts every assigned suite with one task runner. The
  public workers run it with `cargo xtask`.
- [`tests/cli/mod.rs`](./tests/cli/mod.rs) registers the CLI and public
  workflow integration tests. The tests of the private workflows live in the
  private task runner (`crates/mkc-xtask/tests/workflows/`).
- [`src/rust_file_length.rs`](./src/rust_file_length.rs) is the Rust
  file-length auditor. [`src/command/mod.rs`](./src/command/mod.rs) defines the
  injected command-runner boundary.
  [`src/command/concurrent.rs`](./src/command/concurrent.rs) runs concurrent
  lanes and prints each finished command's output as one block, and
  [`src/child_environment.rs`](./src/child_environment.rs) defines the secret
  and Git repository variable lists that every child drops.
- The [remote verification reference](./remote/README.md#key-code) lists the
  executor, snapshot, cleanup, and report entry points.
- [`../scripts/verification/source-file-length.mjs`](../scripts/verification/source-file-length.mjs)
  is the changed-file source and protocol length audit, and
  [`concurrency.mjs`](../scripts/verification/concurrency.mjs) owns the test
  concurrency limits.
- [`../scripts/verification/repository-ratchets.mjs`](../scripts/verification/repository-ratchets.mjs)
  dispatches the repository ratchets;
  [`ratchets/git.mjs`](../scripts/verification/ratchets/git.mjs) owns their
  merge-base workspace and reachable release-tag views; and
  [`typescript-length.mjs`](../scripts/verification/ratchets/typescript-length.mjs),
  [`protocol-caps.mjs`](../scripts/verification/ratchets/protocol-caps.mjs),
  [`internal-exports.mjs`](../scripts/verification/ratchets/internal-exports.mjs),
  and
  [`public-exports.mjs`](../scripts/verification/ratchets/public-exports.mjs)
  own the four ratchet policies.
  [`unused-internal-exports.txt`](./unused-internal-exports.txt) is the sorted
  shrink-only exception baseline, and
  [`protocol-document-caps.json`](./protocol-document-caps.json) holds the
  reviewed protocol document caps.
- [`../scripts/verification/dependency-audit.mjs`](../scripts/verification/dependency-audit.mjs)
  runs strict and baseline audits. The scheduled workflow uses
  [`dependency-audit-pr.mjs`](../scripts/verification/dependency-audit-pr.mjs)
  to maintain the update pull request and preserve human commits.

### Related Docs

- [Repository README](../README.md)
- [Rust core architecture](../docs/architecture/rust-core.md)
- [Repository toolchains](../docs/protocol/repository-toolchains.md)
- [CI verification](../docs/protocol/ci-verification.md)
- [Repository gate and length audits](../docs/protocol/ci-verification-repository.md)
- [CI suite evidence](../docs/protocol/ci-suite-evidence.md)
- [CI test timing](../docs/protocol/ci-test-timing.md)
- [Remote verification](../docs/protocol/remote-verification.md)
- [Base commit sync](../docs/protocol/remote-verification-base.md)
- [Testbox execution](../docs/protocol/remote-verification-testbox.md)
- [Cleanup and interrupts](../docs/protocol/remote-verification-cleanup.md)
- [Dependency security](../docs/protocol/dependency-security.md)
- [Baseline dependency audit](../docs/protocol/dependency-audit-baseline.md)
- [Dependency update pull request](../docs/protocol/dependency-audit-update-pr.md)
- [CI and npm release contract](../docs/protocol/npm-release.md)
