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
the entry would grow with every lockfile change. On `main`, one Linux job
and one native job per host save after `npm ci` on a cache miss. Other
jobs only restore the entry.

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
covers the runner platform, the pinned toolchain, the Cargo environment, the
lockfile, and the workspace manifests. The Repository checks key also covers
the audit tool lockfile and installer.

Before each restore, every CI job and both Stripe catalogue jobs remove the
runner image's channel toolchains, such as `stable`. The exact release pin
stays installed.
Decision: keep only the pin, because the cache action hashes every installed
toolchain, and the runner image's own toolchain changes with each image
release. Jobs on two image releases saved each entry under two keys, and the
cache passed the 10 GB limit. Turning off the environment hash of the action
was rejected, because it also drops the lockfile hash from the key, so an
entry would never refresh after a lockfile change.

These jobs own a cache entry and save it: the Repository checks shard, the
first Repository test shard, the cloud Rust partition, the first app shard,
the first test shard of each native host, and the two Stripe catalogue jobs
of the deploy workflow. Of the Repository and native test shards, only the
first saves, under the
[test unit rule](./ci-verification-repository.md#test-units), because a
smaller shard would save an entry that lacks dependencies of the others.
Every app shard builds the same crates, so only the first app shard saves the
app entry. Both Stripe catalogue jobs build the same crates and share one
entry. A Clippy build entry for each native host was rejected, because it
would take the space that a set of replacement entries needs.

A reader restores the entry of an owner that holds some or all of its
dependency builds, and never saves. Every other Linux CI job that builds only `xtask` and
the native binary restores the Repository test entry, the cloud mockup, site,
and Workspace checks (infrastructure) partitions included. The desktop
partition, the image jobs, and app shards 2 to 7 restore the app entry. Their
entries hold all the dependency builds they need. The Workspace checks
(contracts) partition restores the cloud Rust entry. That entry lacks some
dependency builds. The native lint shard restores its host's test entry,
so Clippy reuses its build scripts and procedural macros. Only the owner
saves its entry: a cache key cannot change after its first save, so an entry
that a reader saved first would lack the builds of the owner until the key
changes. A separate saved entry for a reader was rejected, because it would
take the space that a set of replacement entries needs. One entry for the app
shards and the cloud Rust partition was
rejected, because they resolve different features of shared dependencies.
Most of their dependency builds differ. One entry for the Repository checks
and test shards was rejected,
because the checks shard adds Clippy dependency metadata and the audit tool,
and the test shards add full test builds, so neither entry holds the builds of
the other. Both entries also hold the builds of `xtask`, which every
Repository shard runs.

The entries that `main` saves stay below the cache budget of the
[CI timing report](./ci-duration-budgets.md#actions-cache), which keeps
headroom under the 10 GB limit.

An owner in CI on `main` builds from an empty target folder when its restore
is not an exact match. The entry that it saves then holds only the dependency
builds of its own commit. Each such owner builds cold on every `main` run
whose restore has no exact match. This occurs after a key change until a run
saves the new entry, and after an eviction. A cancelled or failed run saves
nothing. Decision: build from empty, because a
save after a partial restore keeps the older builds beside the new ones for
up to a week. Such saved entries were 1.7 to 1.8 times a fresh build, for
example 823 MB against about 461 MB for the Repository test entry.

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
