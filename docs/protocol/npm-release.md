# Mokly CI And Npm Release Contract

Breaking changes and their upgrade steps: the
[upgrade guide](../guides/start/upgrade.md). The root `CHANGELOG.md` records
every release.

## Package Set

A CLI release publishes its package and five native packages from one reviewed
commit. It publishes the UI package, the model package, the frame package, and
the viewer with the CLI, using one shared version:

| Package                  | Content                                                                                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@mokly/native-<target>` | one `mokly` binary per target: `linux-x64-gnu`, `linux-arm64-gnu`, `darwin-x64`, `darwin-arm64`, `win32-x64-msvc`, with `THIRD-PARTY-NOTICES` on Linux and macOS |
| `@mokly/ui`              | the shared UI package: the presentational shell components and their stylesheets                                                                                 |
| `@mokly/model`           | the model package: the catalogue rules and the generated types that the frame package and the viewer share                                                       |
| `@mokly/frame`           | the frame package: the frame adapter interface, the built-in adapters, and the frame probe script                                                                |
| `@mokly/viewer`          | the Browse shell: shell assets, the index and detail readers, adapters, React mounting, and the browser entry                                                    |
| `@mokly/mokly`           | the Node shim behind the `mokly` bin, the sidecar entry, the authoring API, the guides, and the protocol documents                                               |

`packages/mokly/package.json` describes the public ESM package `@mokly/mokly`:
managed version, MIT license, Mokly authorship, exact repository metadata, the
Node range of the [package contract](./mokly-package.md#node-support), the
`mokly` bin, the authoring export with its types, the configuration JSON Schema
at `config.schema.json`, and the file allowlist. It lists the five platform
packages as exact
optional dependencies at its own version and `@mokly/viewer` as an exact
dependency; React and React DOM are peer dependencies for React authoring only.
`vite` is an optional peer dependency, needed only for the
[Vite adapter](./mokly-vite-adapter.md#loading-vite).
The shim resolves the platform package for the host, rejects a version other
than its own, and never falls back to a JavaScript implementation. The
[Rust core architecture](../architecture/rust-core.md) owns the process
topology.

Each platform package carries `os`, `cpu`, and on Linux `libc` fields, so npm
installs exactly one, and its version equals the CLI version in every release.
Only the Linux and macOS binaries embed the agent runner and libgit2. Their
packages hold `THIRD-PARTY-NOTICES` beside the binary: the license notices of
the agent runner, of libgit2 with its bundled code, and of MiniJinja, and the
location of the source of the bundled LGPL code. `LICENSE` stays the MIT text,
and the `license` field stays `MIT`. Decision: a separate notices file, not the
notices in `LICENSE`, so that license scanners keep reading the packages as MIT.
The viewer is an MIT ESM package with no Node-only entry; the
[shell delivery contract](./mokly-shell-delivery.md) owns its runtime boundary.
It lists `@mokly/ui`, `@mokly/model`, and `@mokly/frame` as exact dependencies
at the shared version. The UI package is an MIT ESM package with React and
React DOM as its only peers. The model and frame packages are MIT ESM packages,
and the frame package lists `@mokly/model` as an exact dependency at the shared
version.
The CLI package ships the documentation that the
[guide contract](./mokly-guides.md#package-publication) lists, at the exact
package version, including the public JSON receiver fixtures. Packing compares
every guide, protocol file, and changelog byte with its source.

Read the CLI version from `packages/mokly/package.json`; `.release-please-manifest.json`
tracks release-please's version state, and `package-lock.json` mirrors package
metadata. Release pull requests update these together. `publishConfig` targets
the public npm registry with public access.

Runtime dependencies are intentional and minimal: the exact `@mokly/viewer`
dependency, its exact `@mokly/ui`, `@mokly/model`, and `@mokly/frame`
dependencies, the five exact optional platform packages, the sidecar's bundler,
CSS processor, and JavaScript and HTML parsers, and the type library behind the
authoring API's prop types. The binary's own work needs none. CSS parsing,
exclusive directory rename, Git access, and archive encoding are in the Rust
binary and need no npm dependency. Mokly does not depend on React Native,
consumer applications, their component systems, or Playwright. Development and
browser-test packages are development dependencies. Packed dependencies cannot
use `workspace:` or `file:` links. The private workspace root and test consumers
may use local `file:` links. The root links the five platform packages through
optional dependencies; they are outside npm's workspace list, so npm skips
non-host packages. The CLI package keeps exact registry versions.

## Native Runtime Floors

The native binary runs on the operating systems supported by the selected Node
version. Linux x64 and ARM64 require glibc 2.28 or newer, the Node 22 floor.
The Linux release builds use `cargo zigbuild` 0.23.4 and checksum-verified Zig
0.15.2 with an explicit `{triple}.2.28` target. Host glibc does not select the
binary's minimum. Windows x64 uses `-C target-feature=+crt-static`; it needs no
separate Visual C++ runtime installation. Both macOS architectures require
macOS 11.0 or newer, the Node 22 floor. Their builds set
`MACOSX_DEPLOYMENT_TARGET=11.0` and use the system frameworks.

Every packed native executable must contain no `MOKLY_TEST_` byte sequence.
Inspection reads the executable from the archive for each of the five targets.
It rejects test hooks before publication, including when archives are reused.

Native inspection records imported libraries and the highest required GLIBC
version, the macOS `minos`, or the Windows DLL list. It rejects a GLIBC
requirement above 2.28, a macOS minimum above 11.0, a dynamic MSVC runtime, or
an unintended crypto shared library. It checks every recorded macOS minimum.
Missing inspection data or tools fail the release.

The platform set of an operating system holds the shared libraries that every
supported machine of that system has. On Linux, it holds the glibc libraries
at the 2.28 floor that every supported distribution installs, `libgcc_s.so.1`,
and the dynamic loader. On macOS, it holds the libraries under `/usr/lib/` and
`/System/Library/`. On Windows, it holds a reviewed list of system DLLs. Native
inspection prints one GitHub Actions warning annotation for each shared
library of a binary outside the platform set of its operating system. The
warning does not fail the job.

A change that adds a crate with native code, adds a `-sys` crate, or changes a
build host, such as a runner image or the build matrix, needs an agent check of
the shared libraries of each binary. The agent reads the list from the warnings
and the `tls-dependencies.txt` evidence of a run of the "Release checks"
workflow on the branch of the change, which starts by hand. The agent decides
whether every supported machine of the target has each library outside the
platform set. The change records that call. Decision: a warning and an agent
check, not a release check that fails on a library outside the platform set,
because such a failure would stop an unattended release for a library that
every supported machine has.

## Release Build Matrix And Publication Order

The release workflow builds the binary once per target, in one build job per
target on a runner of that operating system and architecture, with Rust 1.98.1
from `rust-toolchain.toml`. Each build job runs a locked release build, checks
native TLS dependencies, and packs its platform package with npm
11.21.0 and uploads the archive with its integrity, shasum, inventory, and size
report. A target that fails to build stops the release before any publication.
Every build job runs on a GitHub-hosted runner under the
[runner rule](./ci-workflow.md#job-execution). Each build job checks out with
`actions/checkout`. A build refuses a different host OS or architecture.
Native jobs install npm dependencies with lifecycle scripts disabled.
Each native release job has a 60-minute hang guard. It must allow at least
three times the job's typical duration, including setup and builds.

Read-only preparation downloads the five archives, verifies that each archive's
version equals the CLI version and that its inventory holds exactly the binary
for its target, `package.json`, `LICENSE`, `README.md`, and on Linux and macOS
`THIRD-PARTY-NOTICES`, prepares the UI, model, and frame packages and the
viewer and then packs the CLI from the release checkout,
validates every packed manifest and inventory plus the runtime license closure,
and smoke-tests clean consumers from those exact archives: the CLI with its
host platform package runs `mokly --version`, `mokly build` of a minimal
catalogue, and `mokly serve`; a React host renders the viewer from every public
viewer entry in a browser bundle; a NodeNext consumer type-checks the authoring
API. The smokes install the archives, not the source tree or a workspace link,
and read protocol documents from the installed package.

The UI, model, and frame packages and the viewer publish with the CLI at the
same version. Both tags identify the same release commit. The first run saves
the checked ten-package set for 90 days before publication. A retry reuses
those exact archives under the
[retry contract](./npm-release-management.md#release-recovery). It never
rebuilds a partially published version.

The release-check workflow runs on a manual dispatch and on pushes to
`rebuild/ci-release-check`. Every job of a run uses the commit that started
the run. It builds all five target archives, checks
native TLS dependencies, packs all ten packages, rechecks the archives, and
smoke-tests clean consumers. It has contents-read permission only and cannot
publish, use the npm environment, request OIDC, or read secrets.

The native bootstrap workflow accepts only a manual dispatch with a reviewed
full commit SHA. It builds the five `0.0.0` native registration archives from
that commit with the release native build matrix and uploads each archive with
its source report. It has the same read-only limits as the release-check
workflow. The [bootstrap contract](./npm-bootstrap.md#native-package-registration)
defines its procedure.

Publication order is the platform packages, then the UI package, the model
package, the frame package, and the viewer, then the CLI. Each publication
completes its registry verification before the next starts, so every
installable package resolves published dependencies: the frame package its
model package, the viewer its UI, model, and frame packages, and the CLI its
platform packages and its viewer. Before
each publication the workflow queries npm: a recognized missing-version
response (`E404` or `ETARGET`) permits the publish; an existing
version must match the checked report byte for byte, or the workflow fails; any
other lookup failure stops the workflow. A package that exists on the registry
with the checked bytes is verified and skipped, so a retry continues where the
earlier run stopped.

Every publication uses npm trusted publishing with OIDC from the GitHub-hosted
publish job, and each package has its own trusted publisher. After each
publish, the workflow downloads the registry artifact and rechecks integrity,
shasum, file inventory, version, optional `gitHead`, the `latest` dist-tag, and
npm signatures and provenance. Registry metadata and tarball endpoints can
become consistent at different times, so recognized missing-version or stale
dist-tag responses retry the complete check after 2, 4, 8, 16, and 30 seconds,
then every 60 seconds until the cumulative delay reaches 30 minutes. Content,
provenance, and unexpected transport failures fail closed. The
[release management contract](./npm-release-management.md) owns Release Please,
the tags, and the workflow steps; the
[operations contract](./npm-release-operations.md) owns registration,
maintainer setup, and the evidence each release keeps.

## Local Verification

`cargo xtask check` is the complete repository gate. It orchestrates npm, Node,
Bun, and Rust commands from the workspace root and includes:

- every check of the
  [repository suite list](./ci-verification-repository.md#repository-boundary),
  in the listed order; its Rust tests cover discovery, rendering, comparison,
  Serve, the static build, and publish against fixtures and the captured
  reference scenarios;
- the [required type check](./developer-type-checks.md#required-type-check)
  of every project and the Node tests of the viewer and the tooling, with a
  100% pass rate; and
- Playwright Browse and Review regressions in Chromium against `mokly serve` of
  the example catalogue, with zero retries.

The [baseline audit contract](./dependency-audit-baseline.md#xtask-and-ci-selection)
defines the audit modes, and [dependency security](./dependency-security.md)
defines the reviewed path exceptions.

Tests that mutate files use isolated temporary directories and clean up child
processes, including sidecars. The suite and shard commands, their complete
command mapping, and the fail-closed inventory evidence are defined by the
[CI verification contract](./ci-verification.md). Selected suites and shards
are partial checks; the unqualified command is the complete repository gate.
Release preparation requires a validated CI aggregate for the exact tagged
tree under the [release verification evidence contract](./npm-release-evidence.md).
It never runs the repository gate on the release runner.

## Continuous Integration

The hosted job graph, trusted runtime profiles, checkout ownership, job
timeouts, and stable branch-rule status follow the
[CI workflow graph contract](./ci-workflow.md). Suite ownership and report
completeness follow the [CI verification contract](./ci-verification.md).
Release publishing accepts only the dual-runtime profile under the
[release verification evidence contract](./npm-release-evidence.md). The
[dependency cache and security contract](./ci-verification-security.md#dependency-cache-and-security)
owns cache inputs and install guarantees; the
[CI workflow graph contract](./ci-workflow.md) owns checkout history.

## Preview Deployments

Repository catalogue preview publication, Cloudflare Pages delivery, artifact
replacement, and pull-request cleanup follow the separate
[preview deployment contract](./npm-preview-deployments.md).

Release management and registry operations continue in
[npm Release Management](./npm-release-management.md).
