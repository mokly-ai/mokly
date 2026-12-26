# Cloud Build Runner

Status: The follow-up item Own Mokly check runs the unbuilt workspace CLI (`plans/follow-ups/own-mokly-check-runs-unbuilt-workspace-cli.md`) builds the fallback from a repository CLI that cannot start, with its build-log line. Until then, such a CLI fails the build with `unsupported-mokly-version`. Milestone 7 of the Bun package manager plan (`plans/bun-package-manager-support.md#milestone-7-one-install-rule-with-bun-private`) builds the Bun install and the Bun download. Milestone 8 of that plan (`plans/bun-package-manager-support.md#milestone-8-pin-move-and-cause-removal-private`) removes `unsupported-lockfile`. The follow-up item Fallback publish can run checkout Bun (`plans/follow-ups/fallback-publish-can-run-checkout-bun.md`) makes a publish through the fallback CLI run the Bun of the install. Until then, that publish runs `npm exec` in the checkout, so a `bun` that the project installs can run the base install of the publish.

The rules of a [cloud build](./cloud-builds.md) attempt that the Mokly CLI, a
consumer repository and the viewer meet: the CLI failure codes, the steps that
a consumer sees, and the budgets. The runner runs the published
`@mokly/mokly` CLI exactly as CI does and imports nothing from Mokly. Cloud
build runner processes (`docs/protocol/cloud/cloud-build-runner-processes.md`)
holds the request, the outcomes, the processes and the configuration of the
runner.

## CLI Failure Codes

The runner parses the published plain grammar
`[mokly/<code>] <message>` at the start of a stderr line, across stream events,
and keeps the last such line's code. Detail lines are not codes.

Only a failed publish step with no recorded upload outcome uses this table.
Each code gives this build result:

| CLI code          | Build result                    |
| ----------------- | ------------------------------- |
| `upload-failed`   | Infrastructure failure          |
| `git-uncommitted` | `failed`, `uncommitted-changes` |
| Any other code    | `failed`, `exit`                |
| No code           | `failed`, `exit`                |

The CLI has no `build-stale` code. The runner treats that code like any other
unknown code, so no build records a `stale-generated-output` cause.

The [CLI-code fixture](./mokly-fixture-regeneration.md#cli-failure-codes)
captures the two named codes from the workspace CLI. A contract test fails
if any mapped code is absent, and fixture drift catches a renamed code before
a package upgrade can silently change the result.

## Steps

The steps are `checkout`, `install` and `publish`. `R` is
`/workspace/repo` and `B` is the base branch.

**Install.** The runner reads the config file first. The package roots are
the config file's directory, each ancestor up to R, and then each root of its
`moduleResolution.packageRoots`, joined to the config file's directory. A
missing config file, a file over 4 MiB, bytes that are not a JSON
configuration, and a root outside R add no configured root, because the CLI
then reports the configuration itself. The candidate directories are R, then
each package root and each of its ancestors, nearest first, without repeats.
The public crate `mokly-install-roots` gives this rule to the runner and to
[Mokly's base installs](../mokly-base-dependencies.md#dependency-identity), so
both select the same folders. Each candidate with a tracked lockfile is an
install directory, and the runner installs each one in candidate order.
Within each one, a `packageManager` that names `bun` selects Bun when the
directory tracks `bun.lock` or `bun.lockb`. Otherwise the order is
`pnpm-lock.yaml`, then `yarn.lock`, then `package-lock.json` or
`npm-shrinkwrap.json`, then `bun.lock` or `bun.lockb`. Other `packageManager`
values do not change the order. With no lockfile in any candidate, no install
command runs. In each install directory `D` (as cwd): pnpm runs `corepack pnpm install --frozen-lockfile`;
Yarn runs `corepack yarn --version`, then `corepack yarn install
--frozen-lockfile --non-interactive` when the major version is 1 and
`corepack yarn install --immutable` otherwise; npm runs `npm ci --no-audit
--no-fund`; Bun runs `bun install --frozen-lockfile`. Lifecycle scripts run:
they are the consumer's build.
Decision: the cloud installs every folder that Mokly reads for the config.
Rejected: the nearest folder with a lockfile, because a build then misses the
packages of a configured root, such as `packageRoots: ["ts"]` in a config at
the repository root, and of an outer folder.
Decision: cloud builds install Bun repositories, and Mokly installs Bun bases
in tier two. Rejected: Mokly only, because cloud builds would still fail, and
cloud only, because comparisons would still fall back.
No install command omits optional dependencies. The CLI's native binary
is an optional dependency of `@mokly/mokly`, so an install that omits optional
dependencies leaves a local CLI without its binary. That CLI cannot start, so
the runner uses the fallback CLI of Publish.
A successful Yarn version probe with malformed SemVer is an infrastructure
failure; the runner does not guess an install generation.

**Bun version.** The build template holds one pinned Bun. When
`packageManager` is `bun@X.Y.Z`, with an optional `+` suffix that the runner
ignores, and the template's `bun --version` differs, the runner downloads Bun
release X.Y.Z before the install of that directory. It checks the download against the
release's checksum file, which Bun's release key signs. A range, a tag, or a
pre-release names no release, so the template's Bun runs. Every later process
of the build, publish included, runs the Bun that the last install ran. Branch
sandboxes install with the same rule. A failed download, or a downloaded Bun
that reports another version, writes one build-log line and fails the build at
`install` as an `exit` failure. X.Y.Z in the line is the version that
`packageManager` names:
`Unable to download Bun X.Y.Z, the version that packageManager names.`
The attempt deadline comes first. When no time remains before the runner starts
that line, it does not write the line, and the build ends as `timed-out` at `install`.
Decision: the template holds one pinned Bun, and a build downloads the Bun
release that `packageManager` names when it differs, as `rustup` does for Rust. Rejected: the template's Bun only,
because a lockfile newer than that Bun fails until the next template release.
Rejected: a download in every build, because it costs about 52 MB per build.

**Publish.** Candidates are the package roots of Install, in their order. The
first `node_modules/.bin/mokly` found is the repository's CLI. The runner first runs `<that path> --version`. When the
probe exits 0, output that is not a SemVer or a version below the CLI floor
fails the build with `unsupported-mokly-version`. Otherwise it runs
`<that path> publish --config <config_path> --repository
github.com/<owner>/<name> <mode>`.
The repository's CLI cannot start when its version probe does not exit 0. A
workspace CLI whose package is not built and a CLI without its native binary
are two examples. When no candidate has a CLI, or when the repository's CLI
cannot start, the runner uses the fallback CLI, the newest npm release:
`npm exec --yes --package=@mokly/mokly@latest -- mokly publish` with the same
arguments. Before it falls back from a CLI that cannot start, the runner
writes one line to the build log:
`Mokly in this repository could not start. This build uses the newest Mokly release.`
`--config` names the project's JSON configuration file.
`<mode>` is `--no-changes` or `--base origin/B`. The environment
adds `MOKLY_ENDPOINT` (the upload endpoint), `MOKLY_TOKEN` (the upload
token) and `MOKLY_PROGRESS=redraw`. The runner never runs bare `npx mokly`,
which can resolve the unregistered unscoped `mokly` name. A fixed release pin
and the workspace CLI were rejected for this fallback. It must use the newest
published release.
The CLI floor is 0.25.0. Releases 0.25.0, 0.25.1, 0.26.0, and 0.27.0 write index 10, which
the [receiver refuses](./mokly-artifact-compatibility.md#version-boundary).
Accepted risk: if npm publishes a release whose cloud deploy fails,
the fallback CLI can be newer than the running cloud until the next deploy.
The failure sentence names this floor, as
[Build toolchain checks](./repository-directories.md#build-toolchain-checks)
requires.
In CI mode a CLI release that reads `MOKLY_PROGRESS` prints progress lines
that redraw in place, as
[CLI progress](../mokly-terminal-progress.md#redraw-mode) defines.
Releases that predate progress ignore the variable.
Each release keeps the viewer URL and the counted result line, such as
`Published Mokly catalogue. 3 files uploaded, 41 unchanged.`.
A replay prints `Mokly catalogue already published for this commit.`
and the existing viewer URL.

**Comparison.** With `--base origin/B`, the CLI renders both sides from
sources with its own version: the head from R and the base from the merge
base's Git tree. When the base's lockfiles or manifests differ
from the head's, the CLI may install the base's locked dependencies into its
own cache under the workload user's cache directory, outside R.
That install reaches the registry through the build profile's public egress.
It starts from the CLI's own environment allowlist, which holds
neither token. It runs no lifecycle script unless the
repository's configuration enables them. The runner passes no
option that changes that setting. The install runs inside the publish process,
so it counts against the attempt deadline. A base whose sources
fail the CLI's current validation makes Changes unavailable, and the CLI then
uploads the current catalogue without a comparison.

**Clean checkout.** The CLI checks HEAD and Git status before its build
and again before Plan. The runner adds no files to the
checked-out worktree. Git setup writes Git metadata only; the credential file
is outside R. The CLI builds in a private directory outside R and keeps
its caches outside R. The install step and its lifecycle scripts
can create or change worktree files. Install output and build output that Git
does not ignore fail publish with `git-uncommitted`. Mokly excludes its own
caches and temporary files from this check. The consumer must ignore install
files and every build output directory before a build can publish.

This CLI code stops before an upload request. Its build cause follows
the publish-step rule (`docs/protocol/cloud/cloud-build-lifecycle.md#claims-leases-and-retries`).

## Budgets

The attempt deadline is absolute, also across a takeover.
Idle budgets count time without stdout or stderr bytes. They are two minutes
for checkout and five minutes for install, bounded by the process deadline.

Decision: publish keeps no idle budget. Rejected: an idle budget, because
older CLIs print no progress and graph preparation can stay quiet for minutes.

A stream that passes 64 MiB fails the build with `output-limit`. The 64 MiB
cap is a failure limit for each stream, separate from the [one MiB retained log](./cloud-build-api.md#listbuildlog). Dropping
retained output alone does not fail a build, including a successful one.
