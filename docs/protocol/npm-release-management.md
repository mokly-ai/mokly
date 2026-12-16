# npm Release Management

Status: The agent skill and its version stamp do not exist yet. Agent-first onboarding (`plans/agent-first-onboarding.md#milestone-4-agent-skill` in `mokly-ai/mokly-cloud`) adds them.

Continuation of [CI And npm Release Contract](./npm-release.md).

## Release Management

Conventional Commits feed one root release-please Node component through
`release-please-config.json` and `.release-please-manifest.json`. A push to
`main` creates or updates one release PR for the CLI, the UI package, the
model package, the frame package, and the viewer. An ordinary push with no
release does not publish. The CLI is the root `.` component. Rust-only changes
to the Mokly crates under `crates/mokly-*` select a release for all five
packages. Its package name remains `@mokly/mokly`, so the export audit checks
the public CLI directory.
The single release PR owns the CLI version, which the private root and five
platform packages share, the shared UI, model, frame, and viewer versions, the
root changelog, the root lockfile and the release manifest. The
CLI keeps `vX.Y.Z` tags
(`include-component-in-tag: false`, `include-v-in-tag: true`). The viewer uses
`viewer-vX.Y.Z` with the same version as the CLI. A newly released viewer tag identifies the CLI release commit. The CLI's
`changelog-path` is `/CHANGELOG.md`; its build copies that root file into the
published package. The root file retains the full release history. The viewer
changelog keeps a Release Please version marker and historical viewer notes.

The same configuration holds a second component, `desktop`, at `packages/`. It
releases the desktop shell of Mokly Cloud, as
[desktop distribution](./cloud/desktop-distribution.md#release-pull-requests)
says. The root component excludes the cloud folders, so a cloud-only change
never selects an npm release. Each component has its own release PR
(`separate-pull-requests: true`), so the npm packages and the desktop shell
release at separate times. One combined release PR was rejected, because each
merge would then release both products. The npm release PR keeps its title,
for example `chore(main): release 0.20.0`, and the desktop release PR names its
component, for example `chore(main): release desktop 0.1.0`.

The [Pull Request Title Contract](./ci-verification.md#pull-request-title-contract)
checks every proposed squash title before merge because release-please reads
that title from `main`. It accepts generated release titles such as
`chore(main): release 0.20.0` and `chore(main): release desktop 0.1.0`.
A breaking change uses a title such as
`feat(publish)!: upload catalogue content deltas` and retains its explanatory
`BREAKING CHANGE:` footer in the squash body; the title check does not replace
or generate that body.

The `@mokly/mokly` component also owns the literal documentation version in
`docs/guides/start/install.md` and `docs/guides/ci/github-action.md` through
`generic` `extra-files`. Each version-bearing region is bounded by the Release
Please HTML markers defined in the
[guides contract](./mokly-guides.md#versions-and-releases). Release PRs update
those literals with the `@mokly/mokly` package version. The component also
owns the [version stamp](./mokly-agent-skill.md#version-stamp) of the agent
skill in `skills/mokly/SKILL.md`, through a `generic` extra file and the
inline marker `x-release-please-version`.

The root release manifest entry owns the shared release version. The historical
viewer entry retains its independent release baseline. Runtime and packaging
gates derive versions from package metadata. `bump-minor-pre-major`
keeps breaking pre-1.0 changes on the minor stream. Published tags are immutable;
versions advance only through the release PR.

The CLI, the UI package, the model package, the frame package, and the viewer
share one version. The root component owns the five package versions and
releases them together. Core-only commits release the CLI, five native
packages, the UI, model, and frame packages, and the viewer. Commits to the
UI, model, or frame package or to the viewer also reach the root component.
The root Node updater owns the root version. JSON `extra-files` update the
public CLI, UI, model, frame, and viewer versions, all native versions, the
exact viewer dependency, the exact UI, model, and frame dependencies of the
viewer, the exact model dependency of the frame package, and their lockfile
edges. They preserve the private root native `file:` links. Release PR checks
must pass `npm ci` and the version agreement gate. The CLI keeps the root
changelog and its full release history.

Before merge and tag creation, the release PR updates one shared version for
the CLI, the native packages, the UI, model, and frame packages, and the
viewer. The release workflow then:

1. Selects the root CLI action output and creates the matching viewer tag at
   the same commit. An existing tag must already identify that commit.
   Manual retries supply the CLI tag. Ordinary pushes without a release do nothing.
2. Starts read-only preparation after native builds succeed, or after validated
   retry archives replace those builds. Preparation checks out the immutable
   CLI tag with full history and no persisted checkout credentials.
3. Resolves the latest available Node 24 patch once and installs npm 11.21.0
   without a package cache. Publication uses that same exact Node version.
   Preparation installs the pinned Rust toolchain and Chromium. A tag that
   predates the Rust toolchain pin uses the runner's default toolchain.
4. Verifies that both tags identify clean `HEAD` locally and on origin.
5. Runs dependency installation, the live npm and Rust audits, and verification
   in the read-only preparation job. It reuses applicable complete CI evidence
   for the exact tagged tree. Absent or invalid evidence stops preparation. The
   [release verification evidence contract](./npm-release-evidence.md) defines
   selection and failure semantics. No preparation step receives publication
   credentials or access to the protected npm environment.
6. On the first run, preparation downloads the five native archives and packs
   the UI, model, and frame packages, the viewer, and the CLI from the same
   release commit. Every report identifies the shared release commit. A retry
   reuses the original checked ten-package set without rebuilding it.
   Preparation checks packed manifests, inventories, runtime licenses, and
   clean-consumer smokes. It then rechecks source and tags and preserves the
   archives and evidence.
   Publication waits for preparation, downloads that exact saved set, installs
   dependencies with lifecycle scripts disabled, and rechecks archives and tags.
   It runs no Rust build, package build, or consumer smoke. Missing or invalid
   archives stop publication instead of causing a privileged rebuild.
7. Queries npm, publishes, and verifies each registry artifact in the
   [publication order](./npm-release.md#release-build-matrix-and-publication-order):
   the platform packages, then the shared-version UI, model, and frame
   packages and viewer, then the CLI.

Publishing occurs in the workflow invocation that creates the CLI release.
A manual dispatch from workflow ref `main` retries an existing `publish_ref`
(`vX.Y.Z`); the matching viewer tag is `viewer-vX.Y.Z`. Its required
`artifact_run_id` identifies the original `main` push run with the checked
archive set. The workflow verifies that run's repository, numeric workflow
identity, branch, and event. Its head can differ from the tag commit when a
later push creates the release. The archive recheck binds the saved bytes to
the checked-out tag's commit and tree. An automatic attempt lists only its own
run's artifacts.
A single concurrency group serializes automatic runs and manual retries without cancelling an
in-progress publish. A completed publication is verified and skipped on
retry; a later package cannot publish before the earlier verification succeeds.

Merging the npm Release Please PR is the human authorization to publish.
The `npm` environment does not require a second reviewer: its purpose is to bind
trusted publishing to this workflow and restrict the workflow ref to `main`.
Starting a manual dispatch authorizes only a retry of the supplied immutable tag
release; the source, version and registry-content guards prevent it from selecting
or rebuilding different release bytes.

The publish job alone receives `id-token: write`, plus read-only Actions and
contents access, and runs in the protected GitHub environment named `npm`.
Preparation receives only read-only Actions and contents access. It receives
no inherited secrets. Both checkouts disable credential persistence.
Release-please receives only contents, pull-request, and issue write
permissions. Tag completion receives only contents write permission and runs
no checkout or build. Manual retries verify existing tags and create no tags.
Prefer a repository-owned fine-grained token or GitHub App
credential in the `RELEASE_PLEASE_TOKEN` secret so release PR events trigger
normal checks. The workflow falls back to `GITHUB_TOKEN`; GitHub suppresses most
follow-on workflow events created with that token, so maintainers must verify
the release PR's required checks when using the fallback.

## Release Recovery

When preparation reports absent CI evidence, re-run CI on the release commit.
Use the CI push run of that commit: **Re-run failed jobs** when it failed, and
**Re-run all jobs** when its reports expired. When it is still running, wait
for it. A rerun selects the release profile again and provides the qualifying
dual-runtime reports for the tagged tree under the
[evidence contract](./npm-release-evidence.md#candidate-runs). A manual CI
dispatch is not a candidate. Retry the release after CI passes. A local gate
cannot replace this evidence.
Invalid evidence requires a repair to the evidence pipeline before a retry.

Release Please reads the merged release PR body as HTML. Changelog text can
carry an angle-bracket placeholder such as `<path>` from a commit message into
that body. The parser treats the placeholder as an unclosed tag that hides the
`</details>` boundaries. Release Please then finds one release without a
component and logs `PR component: undefined does not match configured
component`. It creates no tags, and every later run stops with
`There are untagged, merged release PRs outstanding`. To recover, edit only the
changelog text in the merged PR body: replace each angle-bracket placeholder,
for example with `{path}`. Keep the `<details>` and `<summary>` markup that
Release Please wrote, because it marks each component's release. Then rerun the
Release workflow. HTML entities such as `&lt;path&gt;` do not work: Release
Please decodes them when it rewrites the body for a second parse.

When the tags exist but publication fails, rerun the failed job. Before a
publication, the workflow saves `mokly-release-{cli-version}` with every
checked archive and report. It retains this set and the native build artifacts
for 90 days. Initial uploads use `overwrite: true`. A failed publish-job rerun
downloads the saved set selected by preparation. Only preparation uploads a
first-run set. A preparation retry reuses a saved set without replacing it,
so publication cannot delete the retained copy. No package lifecycle rebuilds reused archives.

Use **Re-run failed jobs**. A full workflow rerun repeats Release Please. The
releases already exist, so Release Please reports no newly created CLI release and
publication is skipped. If the failed-job rerun is unavailable, use a manual
dispatch with the shared CLI tag and the original `artifact_run_id`.

A manual dispatch requires the original automatic run's `artifact_run_id`.
It downloads that run's complete set, rechecks the archive hashes, inventories,
source identities, and consumer smokes, then resumes the registry sequence.
Missing, expired, duplicate, or wrong-source artifacts stop the retry. Do not
rebuild bytes to recover a partially published version. Recover the retained
checked set or prepare a new reviewed release version.

If the first run failed before it saved the complete set, rerun its failed
jobs. Before a new build, a registry lookup must prove all newly released
versions absent. An existing new-release version requires the saved set.
Every release checks all ten newly published packages. Native registrations use
the reserved `0.0.0` version, which no coordinated release publishes, under the
[bootstrap contract](./npm-bootstrap.md#native-package-registration).

## Registry Operations And Evidence

Package registration, maintainer setup, retained release evidence, and the
related documentation follow the separate
[npm release operations contract](./npm-release-operations.md).

## Current External Requirements

Implementation must re-check these primary references because release tooling
changes over time:

- [npm trusted publishers](https://docs.npmjs.com/trusted-publishers/)
- [npm scoped public packages](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/)
- [npm package executables](https://docs.npmjs.com/cli/npm-exec/)
- [npm package metadata](https://docs.npmjs.com/files/package.json/)
- [release-please action](https://github.com/googleapis/release-please-action)
- [release-please manifest and workspace plugins](https://github.com/googleapis/release-please/blob/v17.6.0/docs/manifest-releaser.md)

npm trusted publishing requires Node 22.14 or newer and npm 11.5.1 or newer. Use npm 11.15 or newer for `npm trust`
management, including allowed-action permissions added in 11.15. The package
must already exist before a trust relationship can be configured. The workflow's
npm 11.21.0 satisfies publishing and also meets the `npm trust` minimum; trust
management remains a separate interactive command. Trusted publishing creates
provenance automatically on supported GitHub-hosted runners.
