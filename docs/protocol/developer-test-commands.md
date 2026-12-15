# Developer Test Commands

## Public Commands And Preparation

- `npm test -- [<file> ...] [<pattern> ...]` builds first with `npm run build`,
  then calls the developer Node test runner. With no arguments, it runs the
  complete discovered Node test inventory under the developer skip policy and
  writes the evidence report. The inventory is the tooling tests under `tests/`,
  the viewer tests under `packages/viewer/tests/`, the UI package tests under
  `packages/ui/tests/`, the model package tests under `packages/model/tests/`,
  and the frame package tests under `packages/frame/tests/`.
- `cargo nextest run -p <crate>` runs one crate's Rust tests with the
  [Rust test runner](./ci-verification-repository.md#rust-test-runner) and
  `.config/nextest.toml`, every test binary at the same time. The private cloud
  Rust suite adds its own tool file, which a focused `mkc-api` run also needs,
  as the private task runner guide (`crates/mkc-xtask/README.md`) says.
  `cargo test --doc -p <crate>` runs the doc tests, `cargo test -p <crate>`
  runs both, one test binary at a time, and `cargo test --workspace` runs the
  default targets. The Repository suite runs `mokly-*` and `xtask`,
  `cloud-crates` the public `mkc-` crates, and the private cloud Rust suite
  the others; a selected crate is partial verification. Sidecar integration
  tests require the package builds of `npm run build` before a raw Cargo run.
- Run the on-demand design matrix with `cargo test -p mokly-cli --features design-matrix --test design_attribution_tests`; the default workspace tests and the gate do not run it. The repository suite compiles and lints it with `cargo clippy --locked -p mokly-cli --features design-matrix --all-targets -- -D warnings`.
- `npm run test:browser -- [<spec> ...] [-g "<name>"]` builds first, then
  forwards its arguments to Playwright. Without filters, it runs every browser
  spec against `mokly serve` of the example catalogue.

`npm test` and `npm run test:browser` always build first, so they test the
current sources, including after a change to the viewer, the shim, the sidecar,
or a crate. The build runs before the developer runner starts; argument
rejection still happens before any test process starts.

`npm run build` builds only what changed. It skips a package build when the
content of its inputs, and of the outputs of earlier package builds that it
reads, equals that of its last successful build, and its outputs still hold the
bytes that this build wrote. Any other change to an input or an output runs the
package build again. Cargo decides itself what the native build needs. Package
builds that do not read each other's outputs, and the native build, run at the
same time. A failed build starts no build that reads its outputs.

Decision: the skip compares SHA-256 content hashes, not modification times.
Rejected: modification times, because a checkout, a copy, or a cache restore
can keep an old time on a changed file, and the build would then skip it.

The raw commands `node --import tsx --test <file>` and
`npx playwright test <spec>` skip the build and test the last build. After a
source change, run `npm run build` before using either raw command. One build
can serve repeated raw runs while the sources stay unchanged. No test
command prepares a baseline, a compiled example snapshot, or a packed archive.

The `test:prepared`, `test:viewer:prepared`, and `test:browser:prepared`
commands keep the [strict runner contract](./ci-verification.md#gate-ownership).
They are not public developer selection commands.

## Developer Test Arguments

The runner accepts zero or more file paths and zero or more name patterns. File
and pattern arguments can appear together in any order. The usage text is:

```text
usage: npm test -- [<file> ...] [<pattern> ...]
pattern: --test-name-pattern=<regex> | --test-name-pattern <regex>
```

Put every argument after `--` in npm commands. npm can consume flags before
that separator and omit them from the script arguments. Before any other work,
the developer parser rejects a non-empty `npm_config_test_name_pattern` value.
Its error says that npm consumed the flag and shows the separator form
`npm test -- --test-name-pattern=<regex>`. Empty values and unrelated npm
configuration do not trigger this guard.

Before starting a test process, the developer runner follows this order:

1. Parse and validate the arguments, including flag forms, pattern values, file
   existence, and path normalization.
2. Validate the [shared file concurrency](./ci-suite-evidence.md#test-concurrency).
3. Discover the Node test inventory and validate file membership against it.
4. Check that the build under test exists.
5. Run tests.

The [strict discovery rules](./ci-verification.md#gate-ownership) define the
inventory roots and file extensions. Empty discovery fails before execution.
Both complete and selected developer runs use this same discovered inventory.

A complete run, under the developer or the strict policy, removes its old
report before discovery and the build check. A failed discovery or a missing
build therefore cannot leave stale complete evidence.

### File Paths

Resolve relative paths against the repository root, even when the runner starts
in a different directory. Accept `./` prefixes, redundant separators, `..`
segments that stay inside the repository, platform path separators, and
absolute paths inside the repository. Normalize every accepted path to its
repository-relative POSIX form before comparing it with the inventory. Paths
that normalize to the same file execute that file only once. Resolve the root
and linked parent folders, leaving each file name unchanged.

A directory, missing file, path outside the repository, or file absent from the
discovered inventory fails. Each error names the original argument. A
`.spec.ts` argument fails and also names `npm run test:browser -- <path>` so the
caller can use the browser command. These errors must precede test execution.

### Name Patterns And Rejected Flags

Accept both `--test-name-pattern=<regex>` and `--test-name-pattern <regex>`.
Each occurrence requires a non-empty value. A missing or empty value reports
`--test-name-pattern needs a non-empty value`, followed by usage. Each value
must follow Node CLI regex syntax, including `/pattern/flags` values. An invalid
regex reports `invalid --test-name-pattern value "<value>": <SyntaxError message>`,
followed by usage. Show the pattern exactly as typed inside double quotes; do
not apply JSON escaping. Validation happens before inventory discovery, the
build check, or test execution. Forward every pattern unchanged and in argument
order to Node; Node applies repeated patterns as alternatives.

Reject `--shard` with or without a value, including the equals form: developer
runs take files and patterns. Its error names `cargo xtask check --suite viewer --shard` and `--suite browser --shard` for Mokly shards. Cloud mockup and site shards use `cargo xtask check --suite cloud-mockups --shard`, with `cloud-site` in place of `cloud-mockups`. The private app browser shards use `cargo mkc-xtask check --suite cloud-app-browser --shard`. Every other flag fails with the usage text, preceded by
`unknown option <flag>`.

### Developer Failure Reports

Argument and inventory-membership errors are expected failures. An expected
failure prints its complete message to stderr and exits with code 1, without a
stack or Node version footer. A missing build, empty discovery, concurrency
errors, and other internal faults keep Node's default error report. The strict entrypoint and the complete report
schema do not change with selection.

## Selected Runs

At least one file or pattern argument makes the invocation a selected run. File
arguments select their normalized, de-duplicated files. A pattern without file
arguments selects the complete discovered inventory. It still uses the
selected-run policy and writes no evidence report.

Execute only the selected files, with the
[shared file concurrency](./ci-suite-evidence.md#test-concurrency) and the
verification reporter. Before Node starts, print
`unit test files active at once: <count>` with the value used for this run. Pass
name patterns to Node before its file arguments. Allow skipped and todo tests,
including intentional Windows skips, under the developer policy. Print their
combined count. Zero matching tests in a selected file is not a failure; the
reporter must still observe that file and complete normally.

The [selected-run result contract](./developer-test-results.md) defines exact
counts, warnings, classified failure reports, and interrupted-process messages.
Selected runs recognize top-level file passes without summaries as zero-test
files. Complete and strict runs still require per-file summaries.

Selected runs never create, remove, or change any file under
`.context/verification-reports`. They ignore `MOKLY_VERIFICATION_REPORT`, even
when it points outside that directory. An existing complete report must stay
unchanged. Store reporter events in a separate temporary directory and remove
that temporary output after the run, including on failure or cancellation.

An invocation without file or pattern arguments is the complete developer run.
It keeps the skip and todo policy, the printed count, and the evidence report
behavior, including the `MOKLY_VERIFICATION_REPORT` override. Report validation
for that complete inventory follows
[CI verification](./ci-verification.md#inventory-and-report-evidence), with
the developer allowance for skips and todos.

## Browser Selection

The [browser command contract](./developer-browser-commands.md#browser-selection)
defines selected browser runs and the required static-delivery check.

## Type Checks

The [type check contract](./developer-type-checks.md) defines the type check
commands, their shared project inventory, and the Bun provisioning rules.

## Cloud Crates And Projects

`cargo test -p <crate>` also runs the tests of one `mkc-` crate, and
`cargo test --workspace` runs them for every `mkc-` crate. The public `mkc-`
crates need no database and no `libpq`. Until the cut, the workspace run
also builds the private `mkc-` crates, whose prerequisites Cloud suites
(`docs/protocol/cloud/repository-verification.md#cloud-suites`) gives. On
every platform, the Native suite builds and tests only the `mokly-*` crates
and `xtask`; `cloud-crates` and the private `cloud-rust` cover the cloud crates.

Each cloud project under `apps/`, and `packages/app/`, `packages/desktop/`, and
`packages/tokens/`, runs its own tests with
`npm run <script> --workspace <package>`, as its README says. Such a run, like
a selected crate test, is partial verification. The
[cloud suites](./ci-verification.md#cloud-suites) run every cloud check in the
complete gate. Run one with `cargo xtask check --suite cloud-app`, or one
private suite with `cargo mkc-xtask check --suite cloud-rust`. `--shard`
selects one [mockup or site shard](./cloud/repository-checks.md#mockup-and-site-shards),
or one private app browser or infrastructure shard
(`docs/protocol/cloud/repository-verification.md#app-shards`). Every cloud
suite rejects missing tools and reported skips. Each private suite with a
database gets a disposable one; the Postgres role needs `CREATEDB` permission.

`cargo xtask mokly-fixtures` builds Mokly from the workspace, then regenerates
the cloud contract fixtures. `--check` compares without changing them.
`cargo xtask openapi` regenerates the API document and app client;
`--check` compares their bytes. `cargo xtask email-templates --check` checks
template drift and runs the email mutation tests.

## Partial Verification

Any selected Node test run, selected crate test, filtered Playwright run, or
single `cargo xtask check --suite` run is partial verification. A complete
developer `npm test` or public browser run alone also does not prove the
complete gate. Only the complete `cargo xtask check`, with the private
`cargo mkc-xtask check` until the cut, or the validated CI aggregate defined in
[CI verification](./ci-verification.md#verification-boundary), provides complete verification.

Release preparation accepts only applicable CI evidence for the exact tagged
tree under the [release evidence contract](./npm-release-evidence.md).
It never runs the complete gate on the release runner. If evidence is absent,
re-run CI on the release commit and retry the release after CI passes.

## Locked Cargo Dependencies

`cargo xtask check` uses the locked dependency graph: the exact Rust
dependency versions that `Cargo.lock` records. This holds for the complete
gate and for each `--suite` run, in local, remote, and CI runs. The gate never
changes `Cargo.lock`.

A stale `Cargo.lock` no longer matches the `Cargo.toml` manifests of the
workspace. It fails the run with Cargo's own error, before any suite starts.
Every other `cargo xtask` command fails in the same way. `npm run build` also
fails, so the test commands that build first fail too.

Decision: `cargo xtask` and each gate Cargo command that resolves dependencies
use Cargo's `--locked` flag. Rejected: implicit lock updates. With them, a
stale `Cargo.lock` would pass the gate and CI and fail only the
[locked release build](./npm-release.md#release-build-matrix-and-publication-order).

To refresh a stale `Cargo.lock`, run one Cargo command without `--locked`,
such as `cargo check --workspace`. Then commit the updated `Cargo.lock`.

## Packed Consumer Smoke

`npm run package:smoke` checks the installed archives in a scratch consumer.
See [Packed Consumer Smoke](./packed-consumer-smoke.md) for its commands,
coverage, process cleanup, and native browser requirements.

## Native TLS Build Tools

The workspace forces `AWS_LC_SYS_USE_SYSTEM=0` in `.cargo/config.toml`, so a
build never uses a host AWS-LC library. Release checks inspect all five
binaries for unintended crypto shared-library dependencies. The
[publish crate guide](../../crates/mokly-publish/README.md#what-this-crate-does)
names the C toolchain that the bundled TLS provider needs. A cross build also
needs the target's headers, libraries, linker, and Rust target. The
[AWS-LC requirements](https://aws.github.io/aws-lc-rs/requirements/index.html)
list the supported native toolchains.
