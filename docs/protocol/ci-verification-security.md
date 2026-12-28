# CI Verification: Dependency Cache And Security

Continuation of [CI Verification](./ci-verification.md).

## Dependency Cache And Security

CI caches npm's download cache and Rust dependency builds. `npm ci` always
runs, including after a cache hit, and every platform's optional native
package remains available. A cache miss is an ordinary cold install or build
and never permits a skipped command.

The Actions cache of the repository holds at most 10 GB. Above that limit
GitHub evicts the least recently used entries, so every cache that CI saves
must fit beside the others. Only workflow runs on `main` save a cache. Pull
requests, including fork pull requests, restore the `main` copy and never
save. A pull request entry would push `main` entries out, and an evicted
`main` entry makes every later run build cold.

### npm Download Cache

Every CI job that installs dependencies restores npm's download cache before
`npm ci`. The key covers the runner platform, the architecture, and the
checked-out `package-lock.json`, and only an exact key matches. A partial
match was rejected, because each save would then keep the old packages and
the entry would grow with every lockfile change. On `main`, one Linux job and
each native job save the entry after `npm ci` when their key missed. The
other jobs only restore it.

Workflows other than CI use no npm cache. Their deploy, preview, and nightly
jobs run uncached installs, so they add no entry and restore nothing into a
job that holds credentials.

The desktop partition restores the Electron download and installs Electron
before its tests. Only a run on `main` saves it, after the tests.

Every CI job that installs Chromium restores the system package downloads of
its Chromium install: the Mokly browser and static-delivery jobs, the cloud
partitions that run a browser, and Site Lighthouse. The key covers the runner
platform, the image's Ubuntu release, and the Playwright version. The install
adds only the packages that the image lacks and upgrades no package of the
image, so the downloads are one set of about 21 MB on every image. After a
miss, only browser shard 1 on Node 22.15.0 of a run on `main` saves the entry;
every other job only restores it, so the cache holds one such entry. Decision:
keep this cache, although it saves nothing on a fast mirror, because a slow
regional mirror took up to 3.4 minutes for these downloads and set the run's
wall clock. The cloud jobs took 23 to 25 seconds for their install on a fast
mirror and up to 142 seconds on a slow one.

The Mokly browser and static-delivery jobs start the Chromium install in the
background after `npm ci` and build the workspace while it runs. A step after
the build waits for the install to end and fails when the install failed or
stopped. Only then do the tests start. Decision: install in the background,
because the install, about 25 seconds, always ended within the build, and the
install, build, and test steps of these jobs took 28 seconds less on average.

The Bun setup of the CI viewer jobs and of release preparation sets
`no-cache: true`, so it neither restores nor saves a workflow cache. It can
still reuse a matching Bun that the runner already holds. The Bun setup
therefore adds no cache to CI. Release preparation stays uncached.

The [Rust build cache](#rust-build-cache) section gives the rules for Rust.

The live lockfile-only workspace audit runs first in the CI repository checks shard and
does not depend on cache state. Complete local and release commands keep
audit-first ordering. The
[baseline audit contract](./dependency-audit-baseline.md#xtask-and-ci-selection)
selects baseline or strict mode for each command and event. Only active
reviewed workspace exceptions cover strict findings, under the exact-path, UTC
expiry, and 31-day rules in
[Dependency Security](./dependency-security.md#reviewed-workspace-exceptions).
The [update pull request workflow](./dependency-audit-update-pr.md) handles
scheduled findings and exception issues. Operational failures still fail the
run. Updates disable lifecycle scripts and omit API tokens from child processes.
The release workflow's clean-consumer smoke keeps the separate strict
production audit of the freshly resolved packed CLI consumer, which is outside
the workspace lockfile, overrides, and audit exceptions.
Intentionally isolated clean-cache consumer tests keep private empty
npm caches. Release publishing retains its uncached, OIDC-scoped boundary and
exact-artifact checks.

Fixture ownership, test concurrency, failure cleanup, and browser shard
balance follow the separate [suite evidence contract](./ci-suite-evidence.md).

### Download Retries

A short failure of a download source does not fail a job. Only the download
gets another attempt, never a build, a test, or a job.

- **npm:** Each workflow step that installs npm or the workspace packages runs
  its npm command once more when the command fails. The `npm ci` of the
  Repository suite and the npm commands of the dependency update job do the
  same. The retry of npm itself covers a request that fails, but not a response
  that stops halfway. npm ends a connection that is silent for 60 seconds. A failure that is not a download
  failure, such as a lockfile that does not match, fails both attempts within
  seconds. npm itself is downloaded before it is installed, because an install
  of npm that stops halfway removes the npm that runs it.
- **Electron and cargo-audit:** The step that installs Electron for the desktop
  tests, and the download of the `cargo-audit` source, each get one more attempt.
- **Cargo:** Cargo retries each download up to five times. It fetches Git
  dependencies with the `git` command. Rejected: the Git client that Cargo
  contains, because it fails on the `103 Early Hints` responses that github.com
  can send. In a workflow, Git ends a transfer that stays below 1,000 bytes a
  second for 60 seconds.
- **Node.js:** `actions/setup-node` downloads Node.js only when the runner image
  does not hold the version. Each step that asks for an exact version ends after
  two minutes, and a second step with the same inputs runs when it fails. The
  second step has no such limit, so a slow download can still pass. A step that
  asks only for a major version needs no second step, because each runner image
  holds one. Rejected: a version that every runner image holds, because the
  images hold different versions and change them without notice. Rejected: a
  download command in place of the action, because it repeats the work of the
  action for each platform.
- **Rust:** Each workflow step that installs a toolchain or a target runs its
  `rustup` command once more, 60 seconds after the command fails. The pause
  covers a refused connection, which fails at once, and a short failure of the
  name lookup. The retry of rustup itself does not cover the release manifest.
  rustup ends a connection that is silent for 180 seconds. Rejected: a shorter
  limit for a complete workflow, because the variable that sets it is part of
  each Rust build cache key.
- **Zig:** The Linux release tools step downloads Zig with `curl`, which tries a
  failed download up to five more times, also after a refused connection. It
  ends a transfer that stays below 1,000 bytes a second for 60 seconds. Each
  archive must match its pinned checksum. The step has no limit for the complete
  download, because the download can take minutes and still pass.

Decision: the steps repeat the command or the action inline. Rejected: one
shared script or local action, because the site build of a pull request and the
release jobs check out commits that can be older than the workflow file and then
lack it.

### Rust Build Cache

Every CI job that runs cargo restores a Rust build cache after it installs the
toolchain and before cargo runs. The cache holds the Cargo registry and the
builds of crates.io dependencies. It holds no build of a workspace crate. The
cache of the Repository checks shard also holds the installed Rust audit tool. Each key
covers the runner platform, the toolchain, the Cargo environment, the
lockfile, and the workspace manifests. The Repository checks key also covers
the audit tool lockfile and installer.

These jobs own a cache entry and save it: the Repository checks shard, the
Repository test shards, the Workspace checks (contracts) partition, and the
test shards of each native host. Jobs that build the same artifacts share one
entry. Of the Repository and native test shards, only the first saves,
under the [test unit rule](./ci-verification-repository.md#test-units),
because a smaller shard would save an entry that lacks dependencies of the
others. A Clippy build entry for each native host was rejected, because it
would add one more entry for each host to a total near the 10 GB limit.

A reader restores the entry of an owner that holds some or all of its
dependency builds, and never saves. Every other Linux CI job builds only
`xtask` and the native binary and restores the Repository test entry, the
cloud desktop, app, mockup, and site partitions included. These readers need
no dependency build that their entry lacks. The Workspace checks (contracts)
partition owns an entry, because it builds the public `mkc-` crates, whose
dependency builds no other entry of this workflow holds. The native lint shard
of each host restores the test entry of its host, so Clippy reuses its build
scripts and procedural macros. Only the owner
saves its entry: a cache key cannot change after its first save, so an entry
that a reader saved first would lack the builds of the owner until the key
changes. A separate saved entry for a reader was rejected, because it adds its
builds to a total near the 10 GB limit. One entry for the Repository checks and test shards was rejected,
because the checks shard adds Clippy dependency metadata and the audit tool,
and the test shards add full test builds, so neither entry holds the builds of
the other. Both entries also hold the builds of `xtask`, which every
Repository shard runs.

The entries that `main` saves stay below the cache budget of the
[CI timing report](./ci-duration-budgets.md#actions-cache), which keeps
headroom under the 10 GB limit.

The Rust build cache follows the `main`-only save rule above. The cache
scopes each entry to its branch, so no pull request can change what `main` or
another pull request restores. A restored cache is the job's private copy.
Cargo rebuilds every artifact whose inputs differ, so cache state never changes
a check result. The release, release-check, release-prepare, and native
bootstrap workflows use no build cache, so no published binary holds cached
build output.

CI builds Rust without debug info and without incremental compilation.
Without debug info, the test build takes about a third less time and each
cache is about half the size. Panic messages keep their file and line.

CI caches dependency builds instead of compiler output through sccache.
sccache alone saves about the same time, but it needs storage secrets, fork
pull requests build without it, and every holder of a write key could change
what CI reads. Its GitHub Actions store also exceeds GitHub's cache upload
rate limit on a cold run.

## Testbox Key And Secret Boundary

The [remote verification contract](./remote-verification.md) defines the
remote execution. This section owns its key and secret boundary.
Explicit and automatic modes use the same key handling.

Xtask reads the org key only from `BLACKSMITH_ORG_TOKEN`.
It sends the key to `blacksmith auth login --api-token -` on standard input.
Login saves the key in `~/.blacksmith/credentials`.
It replaces any saved login for the same organization.
The key must never appear in arguments, logs, remote commands or reports.

Key login uses standard input, never a child environment variable.
Explicit remote mode can use the current CLI login when the variable is unset
or empty. Automatic mode selects local execution in that case.
The cloud snapshot supplies tools but must not contain
`~/.blacksmith/credentials`. Never copy saved CLI credentials to a box.

The Testbox workflow uses no secrets and has only `contents: read` permission.
Its full-history checkout sets `persist-credentials: false`.
The repository is public. Boxes fetch pushed commits without a token.
Send source files and verification inputs, not the local org key or credential
files. Write only the job `PATH`, `PLAYWRIGHT_CHANNEL=chromium`, the cloud Node
binary directory `MOKLY_CLOUD_NODE_BIN`, and the
workflow `env` entries for Testbox sessions in `/etc/environment`. Do not
forward the caller's environment.

GitHub Actions always uses local execution for the complete gate.
An explicit remote request there fails. This boundary also applies to release
publishing, even if an org key is present.

### Child Environment

Xtask removes two lists of variables from the environment of every child
process. The secret list holds only `BLACKSMITH_ORG_TOKEN`. The Git list holds
the 15 repository-local names that `git rev-parse --local-env-vars` prints in
Git 2.50.1. This covers every local runner and remote process request,
including helpers such as `kill` and the Git requests of Rust tests. Git in
each child then finds its repository from the child's own working directory.

Git can export the repository-local variables to hooks, `git rebase -x`
commands and `!` aliases in linked worktrees. They select which repository,
work tree and index Git uses. Inherited repository selection could redirect
snapshot commands to the checkout's index or make test Git commands alter its
config. Settings carried by `GIT_CONFIG_PARAMETERS` or `GIT_CONFIG_COUNT`,
including `git -c` settings, are removed with the Git list. Other variables,
such as `GIT_ASKPASS` and `GIT_SSH_COMMAND`, stay.
