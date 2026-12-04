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

The desktop partition restores the Electron download that its tests start.
Only a run on `main` saves it, after the tests.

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

### Rust Build Cache

Every CI job that runs cargo restores a Rust build cache after it installs the
toolchain and before cargo runs. The cache holds the Cargo registry and the
builds of crates.io dependencies. It holds no build of a workspace crate. The
cache of the Repository checks shard also holds the installed Rust audit tool. Each key
covers the runner platform, the toolchain, the Cargo environment, the
lockfile, and the workspace manifests. The Repository checks key also covers
the audit tool lockfile and installer.

These jobs own a cache entry and save it: the Repository checks shard, the
Repository test shards, the cloud Rust partition, the app shards, the test
shards of each native host, and the two Stripe catalogue jobs of the deploy
workflow. Jobs that build the same artifacts, such as the app shards, share
one entry. Of the Repository and native test shards, only the first saves,
under the [test unit rule](./ci-verification-repository.md#test-units),
because a smaller shard would save an entry that lacks dependencies of the
others. A Clippy build entry for each native host was rejected, because it
would add one more entry for each host to a total near the 10 GB limit.

A reader restores the entry of an owner that holds some or all of its
dependency builds, and never saves. Every other Linux CI job that builds only `xtask` and
the native binary restores the Repository test entry, the cloud mockup, site,
and Workspace checks (infrastructure) partitions included. The desktop
partition and the image job restore the app entry. These readers need no
dependency build that their entry lacks. The Workspace checks (contracts)
partition restores the cloud Rust entry, which lacks some of its dependency
builds. The native lint shard of each host restores the test entry of its
host, so Clippy reuses its build scripts and procedural macros. Only the owner
saves its entry: a cache key cannot change after its first save, so an entry
that a reader saved first would lack the builds of the owner until the key
changes. A separate saved entry for a reader was rejected, because it adds its
builds to a total near the 10 GB limit. One entry for the app
shards and the cloud Rust partition was rejected, because they resolve
different features of shared dependencies, so most of their dependency builds
differ. One entry for the Repository checks and test shards was rejected,
because the checks shard adds Clippy dependency metadata and the audit tool,
and the test shards add full test builds, so neither entry holds the builds of
the other. Both entries also hold the builds of `xtask`, which every
Repository shard runs.

The entries that `main` saves stay below the cache budget of the
[CI timing report](./ci-duration-budgets.md#actions-cache), which keeps
headroom under the 10 GB limit.

The Rust build cache follows the `main`-only save rule above. Testboxes restore with
the cache options of the CI viewer, browser, and static-delivery jobs and never
save, because they run unreviewed local trees, even when their workflow runs on
`main`. CI saves on GitHub-hosted runners, so no job refreshes the cache that
Testboxes read. The cache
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

### Windows Local Disk

The hosted Windows runner has two disks. The system disk is a network-attached
disk. The local disk is a directly attached NVMe disk, and it holds the
checkout. Each native job on Windows keeps the Cargo home, npm's download
cache, and npm's global install folder on the local disk. The Cargo home holds
the Cargo registry that the Rust build cache restores. The job installs the
pinned npm into the global install folder.

The Cargo home and npm's download cache stay at their usual paths. The
[Rust build cache](#rust-build-cache) and the
[npm download cache](#npm-download-cache) therefore keep their paths and keys,
and no extra cache entry appears. The global npm packages of the runner image
stay at their usual path on the system disk. The temporary folder that `TEMP`
names also stays on the system disk. When the job cannot place a folder on the
local disk, it warns and keeps that folder on the system disk. When the runner
has no separate local disk, the job keeps all three folders on the system disk.

Decision: keep these folders on the local disk, because the system disk writes
small files three to five times slower: 20,000 small files took 13 to 19
seconds there and 4 seconds on the local disk. The move takes about 2 seconds
and saves 11 to 14 seconds in the install of the pinned npm, about 6 seconds in
the Rust build cache restore, and about 5 seconds in each of the three Cargo
phases that unpack crate sources.

Rejected: a Dev Drive, a ReFS developer volume in a virtual disk on the local
disk, for the checkout and the same folders. It made `npm ci` 33 to 79 seconds
slower on all four shards that tried it, and its creation took 8 to 16
seconds. Rejected: Microsoft Defender exclusions, because the runner image
already turns real-time scanning off and excludes both disks. Rejected: a
temporary folder on the local disk, because it showed no measurable gain. The
Windows tests also keep their coverage of a temporary folder on a different
volume from the checkout, with an 8.3 short name, such as `RUNNER~1`, in its
path.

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
