# Static Build

Status: A build without Changes, and a build whose base preparation makes Changes unavailable, do not write during a view pass yet. They still write their views after a head capture. The head-only builds item (`plans/follow-ups/head-only-builds-view-pass.md`) moves them into the view pass. The browser output and the live nodes of live views wait for Milestone 6 of the live screens plan (`plans/live-screens.md#milestone-6-static-build-and-publish`).

## Scope

`mokly build` validates the catalogue, renders every view in memory, and
writes one complete static catalogue into an output directory. The output
holds the Browse shell, every screen, component, use case, page, and Markdown
document, and the comparison the catalogue is configured for. A static host
serves it without a Mokly process, the consumer's source tree, Node.js, or Git.

Mokly owns the output. Consumers own deployment, credentials, domains, access
control, and host configuration. `build` uploads nothing, fetches nothing from
Git, and performs no commit, push, npm publication, or hosting-account
operation. `publish` is the one command that uploads: it runs this same build
into its own private directory outside the repository, then runs the
[upload exchange](./mokly-upload.md). Only `publish` reads its own installed
output back for its upload under the
[consistent publication snapshot rule](./mokly-publication.md#consistent-publication-snapshot).
[No Writes](./mokly-runtime.md#no-writes) lists the files that commands write
into the repository.

## Command

```bash
npx mokly build
npx mokly build --out .context/site --strict
npx mokly build --config docs/mokly.config.json --base main
npx mokly build --no-changes
```

- `--out <directory>` names the output directory. Without it the output is
  `mokly-static/` at the repository root, which Git must ignore. A relative
  path resolves against the loaded configuration's directory, like every
  configured path. The directory must satisfy the
  [output safety contract](./mokly-export-safety.md); `--out` on `serve` fails.
- `--strict` also fails the build on
  [counted warnings](./mokly-build-warnings.md#strict-mode). Without it,
  [build warnings](./mokly-build-warnings.md) print once each on standard
  error and change neither the output nor the exit status. `publish` follows
  the same opt-in strict policy.
- `--config <path>` uses the
  [configuration discovery](./mokly-configuration.md#configuration-discovery) rules.
- `--base <ref>` overrides `review.base`; omission uses that setting, whose
  default is `origin/main`. `--no-changes` writes a current-only build under
  the [publication contract](./mokly-publication.md) and rejects `--base`.
- `--help` lists these rules without loading the configuration or touching
  the output.
- A missing value, an empty output path, an unknown or repeated option, and
  `--port`, `--open`, or `--watch` on `build` fail as `cli-invalid` before any
  write. Watch belongs to `serve`.
- Success exits zero after installation and prints the output directory and
  the instruction to deploy its contents as the site's document root.
- Failure exits non-zero with an actionable category: `build-invalid` for a
  catalogue error, `export-invalid` for a destination, inventory, or
  transaction failure, `cli-invalid` for the command line. Author errors print
  no stack; the [terminal error contract](./mokly-terminal-errors.md) owns the
  output.

`build` starts no server and no watcher. It starts the
[render sidecar](./mokly-sidecar.md) only when the catalogue needs JavaScript.
The build runs the same discovery, validation, rendering, and link checks as
Serve, so there is no separate validation command: a validation-only run is a
build into a temporary directory.

## Output

Paths are relative to the output directory. Every rendered file name derives
from its entry's path under the [artifact path contract](./mokly-artifact-paths.md).

| Path                                               | Content                                                                                                                                                     |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`, `view/<path>/index.html`, `404.html` | the shell stub, one file per shell route for every current and removed entry, identical bytes                                                               |
| `mokly-viewer/index.json`                          | the catalogue index with `revision: 0`, the stamped `deploymentId`, and no `live` field                                                                     |
| `mokly-viewer/deployment.json`                     | the static deployment file with `schemaVersion: 1` and the index's `deploymentId`                                                                           |
| `mokly-viewer/entries/<family path>.json`          | one family file per current family, with a content `detailId`                                                                                               |
| `static/mokly-generated/<route>`                   | every rendered view and document, with the instance and slot markers of the comparison contract                                                             |
| `static/mokly-generated/mokly.live/**`             | the [browser output](./mokly-live-screens-build.md#the-output) of each part with live views; each current document of a live view also holds its live nodes |
| `static/<closure path>`                            | the authored resources the documents reference                                                                                                              |
| `mokly-viewer/diffs/generations/<generation>/**`   | one comparison generation: removed entries' historical files, snapshots, resources, and previews                                                            |
| `mokly-viewer/client/**`, `shell.css`, `fonts/**`  | the standalone shell bundle, the frame probe, styles, and fonts under `mokly-viewer/`                                                                       |
| `.mokly-export-artifact`                           | the [ownership marker](./mokly-export-ownership.md), written last                                                                                           |

The [format inventory](./mokly-format-versions.md) gives the version of each
JSON file. The [shell delivery contract](./mokly-shell-delivery.md) owns the
stub, the index, and the detail shapes. The [static delivery contract](./mokly-export-delivery.md)
owns the routes a host serves, their headers, and caching. The
[public files contract](./mokly-export-public-files.md) owns file selection.
The [browser contract](./mokly-export-browser.md) owns the client inventory
and the deployment identity. The deployment file is excluded from that
identity. The marker lists every file with its digest, including the
deployment file.

## Changes In The Output

`build` includes Changes unless `--no-changes` is given. It resolves the base
ref and `HEAD`, pins their merge base once, renders the base side from that
commit's Git tree under the [comparison contract](./mokly-comparison.md#sides),
and writes one comparison generation that holds the before side. Under the
[generation rule](./mokly-comparison-serving.md#generation-and-serving), the
after side reads the current documents.
Entry-level Changes attribution and every screen comparison use that one
commit, the same current documents, and the same source-capture and
resource-comparison exclusions. The index carries `base`,
`baseCommit`, `changesStatus: "ready"`, and the `comparisonUrl` of the
generation's root; removed screens, pages, documents, components, and variants
keep their base context under [removed previews](./mokly-removed-previews.md),
and a current and a removed record never share a path.

A build with Changes requires a Git checkout with `HEAD`, the base ref, and
their merge base. CI fetches enough history before it runs the command;
`build` never fetches. A missing repository, an unresolvable ref, or a missing
merge base, including shallow history, fails the build and names the ref. A
base whose sources fail the current validation makes Changes unavailable with
those diagnostics: the build completes with `changesStatus: "unavailable"`,
`comparisonUrl: null`, and no generation. A current-only build has
`changesStatus: "disabled"`, `comparisonUrl: null`, no `base`, and no
removed entries.

Ignored-only edits, source moves, and unreferenced files alone add no entry
and no evidence. The navigation filter is never derived by counting changed
comparison screens. The output directory, its reservation and backup paths,
and their resolved aliases are excluded from source capture and
resource comparison, so building twice never makes a build affect its own
Changes; Serve's watcher ignores the same paths.

## Output Transaction

`build` validates the output boundary and the existing ownership marker, and
reserves the resolved output against concurrent writers under the
[safety contract](./mokly-export-safety.md), before it resolves Git or
renders. It resolves the base commit without changing the checkout. Every
build writes to its private stage during the
[view pass](./mokly-build-pass.md), with or without Changes. With `--strict`,
[a counted warning](./mokly-build-warnings.md#strict-mode) fails the build
in its [closing work](./mokly-build-pass-closing.md#closing-work), after the
view pass and before installation, so its output directory stays unchanged.

`build` writes each output file to its private stage as soon as it makes the
file. Output assembly holds the bytes of one resource or public file at a time,
while it writes that file. It holds its views in the
[window of the view pass](./mokly-build-pass.md#window). The comparison output holds
at most 16 MiB of before documents that repeat a current document, until it
knows which ones the before side embeds. The output also holds up to 8 MiB
of serialized base view usage for closing projection. It keeps excess
document bytes and usage in the private stage. Scratch files stay private.
It keeps the path, size, and digest of each written file until it writes
the ownership marker.
It keeps the catalogue index and the entry details until it fixes the
deployment identity. The memory of assembly therefore grows with the number of
output files and entries and with the worker count, not with the total bytes of
the output. The source reads that the build keeps for its input checks are
outside this rule. The stage becomes the output only at installation.
Decision: the build streams its output to the stage. Holding the complete
output in memory before the first write was rejected, because that memory
grows with the catalogue and has no limit.

### Input Fingerprint

`build` fingerprints its inputs when it starts, and checks every input again
before installation. An edit to a fingerprinted input during the build aborts
with `export-invalid` and the instruction to build again, and the earlier
output stays in place. The [input fingerprint contract](./mokly-export-fingerprint.md)
defines the inputs, their baselines, and the final check.

### Assembly And Installation

Every route and resource enters one collision-checked inventory. Each path
must pass the marker's
[portable-path rule](./mokly-export-ownership.md#file-contract) when it
enters. A regular file over 64 MiB fails the build with `export-invalid`. The
[deployment identity](./mokly-export-browser.md#deployment-identity) covers
every file except the marker and the publication metadata that `publish`
declares. The marker hashes the exact final bytes of every file. Before
installation, `build` verifies internal references, ownership, every route
and directory-prefix collision including the marker path, and the complete
local dependency closure. The sidecars stop before installation. Installation
replaces the owned output with rollback protection.

Failure, SIGINT, or SIGTERM before installation restores the captured earlier
output when recovery is safe. A destination recreated during the operation is
preserved beside the retained backup instead of being overwritten. A
post-installation cleanup failure keeps the installed site and names the
remaining recovery paths. The [recovery contract](./mokly-export-recovery.md)
defines captured-backup validation, the commit point, bounded deletion,
restoration conflicts, and the precedence of primary and cleanup errors.
There is no cross-process atomicity guarantee for arbitrary edits to the
repository or to the private reservation namespace.

A non-portable candidate fails with this exact message, where `<path>` is the
path written as a JSON string so that invisible characters are visible and no
file content is exposed:

```text
[mokly/export-invalid] The output path "<path>" is not portable. Rename that file or folder, then build again.
```

A category Cc character that the JSON string still holds, such as DEL or a
C1 control, is written as lowercase `\uXXXX` before it reaches the terminal.

## Publish

`publish` runs this transaction into an output directory inside its own
private directory outside the repository. No option names that output. The
`Mokly publish build` line of the [terminal errors contract](./mokly-terminal-errors.md) reports the output path. The command then
uploads the result under the [upload contract](./mokly-upload.md). It needs a
clean checkout, with `--strict` stops installation and upload on
[a counted warning](./mokly-build-warnings.md#strict-mode), and
`publish --no-changes` builds current-only. Private-directory retention and
cleanup follow the [upload cleanup rule](./mokly-upload.md#cli).

## Output Safety

Output confinement and ownership reservations follow the separate
[safety contract](./mokly-export-safety.md). The output inventory and the
imported CSS capture follow the
[public files contract](./mokly-export-public-files.md).
The [ownership marker](./mokly-export-ownership.md) records exact file bytes.
The [input fingerprint contract](./mokly-export-fingerprint.md) defines the
inputs that a build checks.
