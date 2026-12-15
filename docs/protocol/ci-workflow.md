# CI Workflow Graph

## Workflow Boundary

`.github/workflows/ci.yml` runs on pull requests, pushes to `main`, and manual
`workflow_dispatch` for any branch. A manual run uses the selected branch's
workflow file, which must include that trigger. The workflow has read-only
repository contents permission and cancels superseded runs. A later push
never cancels the push run of a Release Please merge, which is release evidence.
The runtime profile job is every verification job's only prerequisite, so the
repository job's audit-first suite runs in parallel with the others. The suite
receives `--dependency-audit "$DEPENDENCY_AUDIT"`, and the
[baseline audit contract](./dependency-audit-baseline.md#xtask-and-ci-selection)
selects that mode for each event.

`.github/workflows/dependency-audit.yml` runs a daily off-hour strict audit on
`main` and supports manual dispatch. Its write permissions, JSON report, token,
branch, and create, refresh, and close behavior follow the
[dependency update pull request contract](./dependency-audit-update-pr.md).
It also runs the Rust advisory audit, even when the npm audit or its update
automation fails. That audit reports Rust findings without changing a branch.

The repository job's full-history checkout uses `fetch-depth: 0`. It must fetch
release tags for the public-package-export ratchet, plus `origin/main` and
enough history for merge-base ratchets and the baseline dependency audit. The
baseline audit reads the root manifest, lockfile, and exception file from that
comparison commit. The pull request build of the catalogue preview resolves
`origin/main` as its comparison base. The viewer, browser, and native jobs
check out full history but never read remote-tracking references, under the
[repository input contract](./ci-test-repository-inputs.md). Every CI and
preview job that installs dependencies checks out full history with
`fetch-depth: 0`.

Each downstream job starts from a fresh checkout and owns its writable build,
report, and trace output. No job receives a live checkout or writable build
directory from another job.

## Runtime Profiles

For ordinary pull requests, pushes to `main`, and manual dispatch, the workflow fans out to:

- four repository shards on Node 24;
- five viewer shards, nine browser shards, and one static-delivery job per delivery mode on Node 22.15.0; and
- five native shards on macOS and eight on Windows at Node 22.15.0.

The [cloud jobs](./ci-workflow-cloud-frontends.md#cloud-jobs) run beside them on Linux. The [shard totals](./ci-suite-evidence.md#shard-totals) set the shard counts.

In the release profile, every viewer shard also runs on Node 24; browser and
static delivery stay on Node 22.15.0. A same-repository pull request selects it
when its head ref starts with `release-please--` or it has an `autorelease:`
label, so a fork cannot opt in. A push to `main` selects it when its commit
message starts with the Release Please title `chore(main): release `. Decision:
Node 24 repeats only the viewer Node tests. Rejected: 16 more browser and delivery jobs.

The runtime profile job resolves floating Node 24 once per run and publishes
that exact version, the selected matrix, and the report-runtime identities as
job outputs. The repository job, `Required CI`, and every viewer job selected
for Node 24 install that exact version. Matrix labels and report runtime
identities stay `node-24`; reports record the exact installed version. The
aggregate rejects mixed versions within a group. A profile names the Node
version that runs the tests. The pinned Bun of the viewer jobs adds no profile
and changes no label or runtime identity.

Node 22.15 is the ordinary functional runtime because it is the package's
declared minimum. The Node 24 repository job runs on every event. A
Node 24-only regression can therefore reach unreleased `main`, but the Release
Please gate must catch it before versions, tags, or npm artifacts can be
published. Release Please normally updates its pull request after a releasable
merge, so that feedback stays close to the originating change.

The [package contract](./mokly-package.md#node-support) defines supported Node
versions and exclusions. CI runtime representatives do not change that range.

Local verification uses the supported floor at 22.15.0 and Node 24.21.0. These
are tested representatives rather than the bounds of the supported range. The
repository's `.nvmrc` and the catalogue preview jobs are pinned to 24.21.0. CI
resolves the latest Node 24 patch once per run, while publishing resolves its
own latest patch. The shim's supported range and its tested-version list must
agree with the package engines, the lockfile, the README, `.nvmrc`, and the
event-selected runtime profiles.

## Job Execution

Matrix jobs use `fail-fast: false`, so one failing shard does not erase evidence
from its peers. Chromium is installed only in the browser and static-delivery
jobs and in the cloud jobs that run browser tests. In this workflow, only the
viewer jobs set up Bun. Each viewer job sets it up before the viewer suite
with the official `oven-sh/setup-bun` action. The action reads the version
from `.bun-version`, so the workflow holds no second copy of the pin. The
[cache rules](./ci-verification-security.md#dependency-cache-and-security)
keep its workflow cache off. Every job that runs
the binary builds it for its host from `rust-toolchain.toml`; Rust formatting,
Clippy, and the complete Rust tests run in the repository shards. The native
shards run them for the `mokly-*` crates and `xtask` only. Repository and
native shard 1 run the checks, and each later shard runs one partition of the
Rust tests, under the
[shard rule](./ci-verification-repository.md#suite-shards). Native jobs build
the checked-out `@mokly/mokly` sidecar package after `npm ci`, so Rust
integration tests use matching sidecar sources. Every cargo-running CI and
release job runs `rustup toolchain install` before cargo. rustup installs the `rust-toolchain.toml` pin, Rust 1.98.1 with
rustfmt and Clippy, and that file selects the toolchain for every cargo command
in the checkout. No CI job installs Rust a second way, such as with a
toolchain action.

Every npm-running CI job installs npm 11.21.0, the exact `packageManager`
version in `package.json`, and runs `npm ci`. Each repository shard runs it inside
its suite, the checks shard after the lockfile-only audit, and not a second time before. The scheduled audit installs no
dependencies before its strict lockfile-only audit; updates use
`npm ci --ignore-scripts` and `npm update <package> --ignore-scripts`. CI
caches npm downloads and Rust dependency builds. Every cached CI job keys npm's
download cache from the checked-out `package-lock.json`. Every CI job sets up
Node.js with the same `actions/setup-node` release and without its built-in
package cache. Only the repository audit reads a comparison-commit lockfile,
for baseline evaluation rather than a cache key. The
[deterministic repository-input rule](./ci-verification.md#deterministic-test-repository-inputs)
and [cache and security semantics](./ci-verification-security.md#dependency-cache-and-security)
own these boundaries.

Every CI job that does not run Electron sets
`ELECTRON_SKIP_BINARY_DOWNLOAD=1`. Its install does not download Electron.
The cloud desktop partition clears that setting and caches the binary.

Make every lockfile change with the pinned npm. The pin must stay at npm 11.11.0
or newer: older versions drop the lockfile's `libc` fields, which select the
glibc or musl build of a native package
([npm/cli#9025](https://github.com/npm/cli/pull/9025)), and the
`@mokly/native-<target>` packages depend on that selection. Every workflow npm
pin equals `packageManager`. CI and release jobs set up that npm before
`npm ci`.

Every job of every workflow runs on a GitHub-hosted standard runner, except
the job of the [Testbox workflow](#testbox-workflow-target). GitHub-hosted
standard runners are free for this public repository. Blacksmith runners were
rejected for all other jobs, because Blacksmith bills each minute.
Linux x64 jobs use `ubuntu-24.04`. Linux ARM64 jobs use `ubuntu-24.04-arm`.
macOS ARM64 jobs use `macos-26`. Windows jobs use `windows-2025`.
Every job on a GitHub-hosted runner checks out with `actions/checkout`.
The release `publish` job, and every other job that publishes to npm with
trusted publishing, runs on GitHub-hosted `ubuntu-24.04`, because npm creates
provenance only on GitHub-hosted runners and rejects a publish from a
self-hosted runner such as Blacksmith.
Only the `darwin-x64` row of the release, release-check, and native bootstrap
build matrices runs on Intel macOS, on GitHub-hosted `macos-26-intel`. This
row keeps native Intel build and execution coverage. It has no npm publishing
permission.

In the CI workflow, each repository shard has a 75-minute timeout and each
viewer shard has a 40-minute timeout. Browser shards, static-delivery jobs, and
native shards have a 60-minute timeout. `Required CI` has a 150-minute timeout,
because it waits for the private CI run of its commit. Job timeouts are hang
guards, not speed requirements. Each limit must allow at least three times the
job's typical duration, including setup and builds. The longer limits preserve
the browser shards without reducing test coverage.

Action revisions are immutable 40-character lowercase commit hashes with
reviewed version comments, in every workflow and composite action. Runtime
versions are explicit, and fork pull requests receive no release secrets or
write permissions. No `run:` step in `ci.yml` interpolates an untrusted pull
request field. The `run:` steps of the Dependency Audit and native bootstrap
workflows contain no `${{` expression.

## Required CI

The stable `Required CI` branch-rule status uses `if: always()` and fails closed
unless every prerequisite result is exactly `success`. It validates the report
aggregate against the runtime profile job's selection: one report per viewer
and browser shard on each runtime that the profile selects for its suite.
Every cloud partition of this workflow is also required.

Until the cut, `Required CI` of the shared repository, ID `1305675953`, also
waits for the newest private `cloud-ci.yml` run that tested its own checkout
for its event, as the run name gives them. It fails unless the job `Required
cloud CI` of that run succeeded, or when no such run appears within ten
minutes. Any other repository passes at once. Decision: the one check waits,
so that the branch rule and the release evidence keep reading `Required CI`.
Rejected: a second required check, which needs a settings change.

Static delivery is also required. It builds the example with Changes disabled
and checks its portable journeys through static HTTP and `file://`.
Both modes require every assigned test to pass once. Empty discovery, skips,
duplicate results, missing results, and reporter errors fail the job.
Its reports stay separate from the viewer and browser suite aggregate.

Required CI is a report aggregator. It checks out the validator and installs
Node. It needs no npm dependencies or Rust build, and it has `actions: read`.

A failed, skipped, cancelled, absent, duplicated, wrong-runtime, wrong-shard,
wrong-commit, unsupported-profile, missing, or extra report fails the aggregate.
The aggregate never infers success from a matrix job's presence alone.

Stable report artifact names allow a failed-job rerun to replace its own report
while keeping successful sibling reports from an earlier attempt. A complete
workflow rerun replaces all report artifacts. Browser failure artifacts are
attempt-specific and include `.context/playwright-results/`.

The [CI verification contract](./ci-verification.md) defines suite ownership,
report completeness, caching, and failure semantics. The
[release verification evidence contract](./npm-release-evidence.md) defines when
the dual-runtime aggregate can prove an immutable release tree.

## CI Timing Report

The `CI timing` job reports job run times against budgets, the critical path,
and the slowest tests in every run. It runs after every other job and is not a
prerequisite of `Required CI`. [CI duration budgets](./ci-duration-budgets.md)
defines its budgets, its warnings, and its failing mode.

## Cloud Jobs And Workflows

The [cloud CI contract](./ci-workflow-cloud-frontends.md) defines the cloud jobs
of this workflow, the cloud workflows, their fork rule, and Release Please.

## Design Attribution Matrix

`.github/workflows/design-attribution.yml` runs the design attribution matrix on
`ubuntu-24.04` nightly, on manual `workflow_dispatch`, and on each pull request
that changes the matrix test, an input of the matrix, or this workflow. A push
cancels the older run of its pull request. It has a 120-minute job timeout and
a 90-minute test-process hang guard with a 30-second termination grace period.
Both guards must allow at least three times typical duration. Each run saves
its source tree ID and timed test log as an artifact. `Required CI` does not
depend on this optional workflow.

## Testbox Workflow Target

`.github/workflows/blacksmith-testbox.yml` prepares the Testboxes of the
[remote verification contract](./remote-verification.md). The
[Testbox workflow contract](./remote-verification-testbox.md#workflow) defines
its triggers, job, runner, step order, and action revisions. Its job runs on a
Blacksmith runner, because Testboxes exist only on Blacksmith. The job checks
out with Blacksmith's checkout action, which keeps a Git mirror between runs.
It installs the tools of the public suites only. Its default Node.js version
equals the version of the CI native jobs. Cloud commands use their separate
pinned Node installation. Its npm and Rust setup equals the setup of the CI
repository job. Its workflow `env` equals the workflow `env` of the CI
workflow. It restores the Rust build cache with the options of the CI viewer,
browser, and static-delivery jobs and never saves it. CI saves its cache on
GitHub-hosted runners, so no job refreshes that cache. `Required CI` does not
depend on this workflow. The hosted CI graph and its release profile keep
their required jobs.

## Related Docs

- [Protocol index](./README.md)
- [CI verification](./ci-verification.md)
- [CI workflow: cloud frontend jobs](./ci-workflow-cloud-frontends.md) and CI workflow: cloud jobs (`docs/protocol/ci-workflow-cloud.md`)
- [Repository layout](./repository-layout.md)
- [Remote verification](./remote-verification.md)
- [CI and npm release](./npm-release.md)
- [Release verification evidence](./npm-release-evidence.md)
