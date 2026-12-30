# Mokly Fixture Regeneration

This is the fixture sub-contract of [Artifact compatibility](./mokly-artifact-compatibility.md).
The procedure uses the workspace CLI that `npm run build` builds, a
[placeholder build](#placeholder-version) of the same CLI, and a
[frozen viewer client](#frozen-viewer-client).

## Ownership

Fixtures live under `crates/mkc-mokly-contract/fixtures`, beside the consumer
and its integration tests, so a Mokly change and its parser evidence share
one review diff. `cargo xtask mokly-fixtures` regenerates them from the
[placeholder build](#placeholder-version) of the workspace CLI and the frozen
viewer client;
`cargo xtask mokly-fixtures --check` regenerates in isolated temporary storage,
compares every byte and filename, and fails on missing, extra or changed files.
The `cloud-fixtures` suite runs check mode unconditionally. Neither mode
publishes a catalogue or
modifies the canonical dogfood catalogue.

The archives, JSON artifacts, checksum records, authored corpus and the
generated OpenAPI client are committed golden files. The frozen source trees
are source only. They use the 0.19 authoring API and a data-only
`mokly.config.json`. Build output exists only in the generator's
private temporary checkout. Changes to `docs/mockups`, its config, unrelated
docs or the viewer client alone must not change these fixtures. Regenerate
only for deliberate Mokly or contract changes, including intentional
improvements to the frozen coverage. The complete export archive stays under
640 KiB, so the committed golden file stays small while it holds the frozen
viewer client.

## Live Smoke

The live smoke uses a separate producer-owned 0.19 fixture under `scripts/cloud/fixtures/`, whose checked-in catalogue is source only.
It must not consume the product catalogue or the contract fixture. It publishes with the workspace CLI until the
[CLI floor](./cloud-build-runner.md#steps) rises to the first release that writes catalogue index 11 and entry detail 6,
because the receiver or the app's viewer refuses the files of every earlier release. Then it uses the newest npm release, `@mokly/mokly@latest`, when that release
meets the floor, and the workspace CLI otherwise. The deployed proof uses the newest npm release. Each records the version of its CLI.
Decision: the smoke changes its CLI when the floor rises, and does not choose its CLI by the format that the newest release
writes, because a short gap does not matter before launch. Decision: the proof of the published package moves past the merge
of a format change, because no published release writes the new format before that change ships. See Publish smoke (`docs/ops/publish-smoke.md`).

## Frozen Viewer Client

Each export carries a frozen viewer client, not the workspace viewer build.
The client is a copy of the browser build of `@mokly/viewer`: the browser
module inventory, its modules, the shell stylesheet, and the assets with the
font licence. One committed archive beside the frozen source trees holds the
client. It is an authored input, not a golden file, in the format of the
golden archives.

The generator gives the unpacked client to its
[placeholder build](#placeholder-version) of the CLI as the viewer build. The
CLI computes every digest, the inventory and the deployment ID over
the frozen bytes, and the generator changes no more than [Reproducible Output](#reproducible-output)
allows. So a change to the viewer client alone changes no fixture.

Refresh the frozen client only on purpose: when the workspace CLI refuses it,
or to cover a changed client file set. A refresh replaces the whole client
with the current workspace build, in the same change as the fixtures that it
regenerates. Between refreshes, the fixtures cover the client file set of the
frozen copy, not of the current viewer.

Decision (2026-12-03, user): the fixtures use a frozen viewer client, because
the cloud parses no client file, but each viewer-only change rewrote every
fixture file and made parallel branches conflict in binary archives.
Regenerating after each conflict keeps that churn, and a CI job that
regenerates and pushes each conflicting branch needs a push credential and
races with the work on the branch.

## Placeholder Version

The configuration key holds the CLI version, and each document key, deployment
ID, inventory and archive digest depends on that key. The generator therefore
builds its own CLI for the export captures, with the fixed SemVer placeholder
`0.0.0` in the native binary and in the sidecar package. So no release number
reaches a fixture byte, and the generator recomputes no key.

The build of the native binary uses the Cargo feature `placeholder-version`
and reuses the compiled dependencies of the workspace build. The binary and
the copy of the sidecar package exist only in the generator's private
temporary storage. A build without debug assertions, as a release build is,
refuses the feature. The release packing also refuses a binary whose version
is not the package version.

## Reproducible Output

Regeneration needs the installed lockfile (`npm ci`), the Rust toolchain with
the crates of `Cargo.lock`, and no network afterwards. The generator builds in a private temporary Git checkout
with two fixed commits, `fixture baseline` and `fixture comparison`, by the
author and committer `Mokly fixture <fixture@example.invalid>` at
`2000-01-01T00:00:00Z`, with global and system Git configuration disabled and
no signing. The output is byte-identical from any absolute root and
independent of the caller's branch, HEAD, worktree changes and Git
configuration; a fixture commit never contains a dependency symlink. The two
commits share their dependency inputs, so the comparison reuses the installed
dependencies and installs nothing. The timestamp and Git
identity are fixture inputs, never fabricated product data.

The comparison must include direct screen, component, use-case, page and
document Changes, changed view states, CSS selector evidence and an affected
consumer of a component implementation change that Changes does not include.

`mokly build --strict --out` writes the complete export into an ignored
directory of the checkout, with Changes against the baseline commit.
`mokly publish --strict` then sends its Plan request to a loopback receiver,
which records the request body and refuses the upload with HTTP 426.
The publish names repository `github.com/mokly-ai/mokly-cloud`,
branch `fixture`, config `mokly.config.json`, the same base and a null pull
request. The Plan's marker declares the files of the complete
export with the same digests and sizes, plus the envelope. Decision: the
complete export is the `build` output, not the output that the refused
`publish` keeps in its private directory, because both commands write the same
files, and the marker check proves it at each regeneration.

The CLI has no option that fixes the envelope's client time. The generator
therefore sets `exportedAt` to `2000-01-01T00:00:00.000Z`.
Each captured `moklyVersion` must equal the
[placeholder version](#placeholder-version).
The envelope's marker digest and size must match the normalized bytes.
No other producer content changes. The two archives use portable USTAR/PAX headers,
uid/gid 0, mode 0644 and epoch times, gzipped with no filename and a
deterministic header time. The complete export holds every file that the
Plan's marker declares plus the marker, in UTF-16 path order.
The plan holds exactly the envelope, the marker and the index, in the CLI's
Plan order. The pinned npm `tar` package packs them; the
generator imports no Mokly packer.

The checksum record uses the same placeholder and lists each fixture's SHA-256,
ordered by UTF-16 code units without locale collation. JSON copies preserve
producer bytes. Prettier excludes golden JSON, while frozen source stays
format-checked. Archive and JSON bytes, comparison identity and package
assets are part of the drift comparison; it never hides a difference by
normalizing content beyond the client time. Check mode also runs the Rust consumer against
the regenerated artifacts and the published ownership and plan-response
cases, and a modified unrelated mockup or config must leave check mode clean.
Published ownership cases cover shape only; the cloud owns the cases for its
comparison namespace and its version rejection gates.

## Moves And Index Corpus

A second frozen source produces a comparison with moves, a case-only rename,
removals of each kind, dark views and a component variant that moves to
another parent. Its artifacts carry a `moves-` prefix and their
own checksum record, and it does not change the original catalogue and
archive bytes. The original checksum record also inventories the CLI-code
fixture below. Every declared comparison path lies within the generation that
its index names, and the complete export is refused as a plan.

The authored index Changes-count corpus stores one base index, JSON Pointer
set/remove operations and exact raw text for byte-sensitive cases; each case
checks its rendered input hash in both harnesses. Each case
records the changed, added, removed and moved counts of the
[Changes count](./publication-index-changes.md#changes-count), or the cloud rejection
kind of an index that the receiver refuses. Check mode runs the
corpus, both real producer indexes and the published
`fixtures/catalogue.json` through the Rust reader and through the public
`readCatalogueIndex` of `@mokly/viewer`. The rule for the two
readers is in
[Publication index](./publication-index-changes.md#reader-conformance-and-cloud-checks).
The corpus carries no Mokly or viewer release number. A release alone changes
no fixture. The moves checksum record includes the corpus SHA-256, so a corpus
edit requires regeneration. Regeneration and drift cover
every generated file; the corpus, its Node check, the README, the frozen
source trees and the frozen viewer client are the only authored inputs, and
any other file under the fixture directory is an error.

## CLI Failure Codes

`cli-errors.json` is a committed golden file in the original
`checksums.json` inventory. It records the placeholder `moklyVersion` and ordered `scenarios`
rows with `scenario`, observed `code`
and `exitCode`. It covers the codes that the runner's
[CLI failure codes](./cloud-build-runner.md#cli-failure-codes) table names, through the public
CLI only, with no internal imports or copied Mokly implementation.

`cargo xtask mokly-fixtures` runs two failed `mokly publish` commands in a
private temporary repository, using the fixed fixture identity and clean
baseline:

1. Create an uncommitted, unignored file; capture `git-uncommitted` as
   `uncommitted-file`.
2. Restore a clean checkout and publish to a loopback exchange double that
   refuses the upload with a transient service failure until the CLI
   exhausts its retries; capture `upload-failed` as `refused-upload`.
   The double answers Plan
   with HTTP 503 and `Retry-After: 0`. It requires five POST requests to the
   loopback project URL with the test bearer. The first scenario must
   make no upload request.

The CLI has no `build-stale` code, so no stale-output scenario exists.

Require a nonzero exit and parse the actual plain stderr prefix for each
scenario. Save observed values, never constants supplied by the generator.
Use test credentials only; contact no external upload service. Path-dependent
detail text is not a fixture field.
Check mode repeats the CLI probes and compares the fixture and checksum bytes.
A Rust contract test requires every code mapped by the worker to occur in
this fixture. A missing or renamed code fails rather than silently becoming
`exit`. The existing artifact fixtures retain
their producer bytes and deterministic drift rules.
