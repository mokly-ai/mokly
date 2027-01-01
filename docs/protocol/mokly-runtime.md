# Mokly Build And Browse Runtime

Status: Follow-up work remains in the macOS mid-walk orphan item (`plans/follow-ups/macos-stop-mid-walk-orphans.md`). A build without Changes, and a build whose base preparation makes Changes unavailable, do not render and write each view in the view pass yet, and an error still fails them before any write. The head-only builds item (`plans/follow-ups/head-only-builds-view-pass.md`) moves them into the view pass. On Linux and macOS, a child process that started its own session can survive the clean exit of its sidecar, until the detached child item (`plans/follow-ups/detached-child-survives-clean-sidecar-exit.md`) decides how Mokly ends it.

This page is the runtime contract of `mokly serve` and `mokly build`: how a
catalogue is discovered, rendered, cached, served, written, and shut down. The
[Rust core architecture](../architecture/rust-core.md) is the map of the
crates; the pages linked below own the exact rules of each subsystem.

## Source Of Truth

The catalogue reads HTML screens, components and pages, use case files,
Markdown documents, folder records, entry modules and stories from the
configured roots. It also reads the configuration file, the
[inputs of each read of `main.*` before discovery](./mokly-storybook-main.md#inputs),
and the renderer modules and configured stylesheets of the parts. Mokly
rebuilds the model in memory at startup and after each watched change. The
public model is the [catalogue index](./mokly-shell-delivery.md#catalogue-index) and [entry details](./mokly-entry-details.md).

## Discovery And Validation

Serve and `build` load the configuration under the
[configuration contract](./mokly-configuration.md) and discover the sources
under [root discovery](./mokly-root-discovery.md). A file's suffix gives its
kind under the [HTML screens contract](./mokly-html-screens.md) and the
[entry module contract](./mokly-entry-modules.md); its place gives its path
under the [path contract](./mokly-paths.md). JavaScript definitions come from
the [sidecar](./mokly-sidecar.md) `describe` call. The renderer of a part also
requires a bundle inventory when no JavaScript entry is present. Its imports
are private sources in both Serve and build. The catalogue model holds the
paths, folders, variants, props and prop schemas under the
[entry props contract](./mokly-entry-props.md), use cases, documents, and the
component registry.

Validation covers metadata, relationships, paths, links, markers,
stylesheets, and colour schemes. Every error is reported with its
repository-relative file, line, and column before any render starts, and a
command with an error fails with `build-invalid`. Non-fatal findings are
[build warnings](./mokly-build-warnings.md).

## Render Graph And Cache

The [architecture page](../architecture/rust-core.md#render-graph) describes
the render graph. A screen or component renders once per view, that is per
viewport and colour scheme. A page renders once. A Markdown document renders
once per enabled colour scheme. A watched change renders only the outputs whose
inputs changed. A component with the same props on many screens renders once.

The 256 MiB render cache reserves 16 MiB for transit and encoding. The tiers share 240 MiB. Each tier
evicts in its own access order. Inserts never wait.

Compaction reserves three times the document charge and one of eight encoder leases. Encoders allocate on
first use and retain 384 KiB each, at most 3 MiB, while idle or active. If charges do not fit or no lease
is free, the document leaves and counts as an eviction. Every exit returns the lease and the document
charge. Other evicted artifacts leave, and compact takes room from evicted full entries, up to 128 MiB.
Full keeps at least 112 MiB.

A catalogue fitting 240 MiB never restores. Compact restores exact bytes, trees, and trusted annotations.
Only a second restore within fewer operations than full has entries promotes, so a full pass never
promotes. A document that compact cannot keep or restore leaves the cache.
Decision: keep evicted documents compact. Rejected: a larger bound that still thrashes, a fixed tier split
that reduces room for fitting catalogues, a scan-resistant order that still misses when the head exceeds
the bound, and a Serve head capture read by the base, because it only serves Changes and adds a copy.

In Serve and in a build with Changes, render sharing goes one way, from the head to the base. Under an equal
document or fragment key, the base can reuse a head render, unless the render [loaded a repository file](./mokly-vite-adapter-installed-packages.md#loads-during-a-render) that differs on the base. A head read takes only renders that the head made. The
base keeps its own entries. When the base renders an item first, the head renders the item when it needs it.
Stylesheets share entries by output identity. On a head cache miss, Serve reads the
[render store](./mokly-render-store.md) or renders on the head root. The
[store identity rules](./mokly-render-store.md#identity) keep the same direction: a head read never takes a
document that the base stored, and a base read of an equal key takes the stored head document first.
Decision by Cal on 2026-12-05: Serve shares renders one way, from the head to the base, as a build with Changes
does, in the render cache and in the render store, so no command shows a base render as a page of the working
tree, and one rule holds for every command. Rejected: two-way sharing in Serve, which can show base output in a
page of the working tree; one entry for each key with a tag of the side that made it, which needs a new replace
operation in the render cache, a side tag in each stored document, and a second mechanism for builds; a side
marker in every key, which renders every unchanged view again on the base; and one working folder for the
sidecars of both sides, which stops the base from resolving its own modules, because each process keeps the
folder of its [source root](./mokly-sidecar-modules.md#source-root-workers) for its whole life.
Cache reuse adds no side warning. Each [capture](./mokly-comparison-serving.md#base-and-head-capture) has its own bound.
The base extraction, dependency install, bundle caches, and render store each have a byte bound in the
operating system's cache directory, under a key derived from the repository path. The terminal names the directory.

## Serve

`mokly serve` runs discovery and validation, builds the catalogue model, binds
the port, and publishes its first state with `revision` `1`. The listening
URL is reported only after validation passes. Before readiness, Serve
renders no document. Documents render on first request under the
[on-demand contract](./mokly-on-demand.md); the other views render in bounded
background batches that fill the usage of every entry detail, and Changes
follows. Serve publishes changed state as a new revision under the
[shell delivery contract](./mokly-shell-delivery.md#updates-in-serve). Serve
watches the sources by default under the [watch contract](./mokly-watch.md);
`--no-watch` serves one snapshot and computes the background evidence once.

Serve binds `127.0.0.1` only, starting at the port the
[package contract](./mokly-package.md#cli) names, and keeps the resolved port
for the life of the process. Ref resolution and base preparation run in
background work with their own cancellation. A request reads base sources from
Git only through the bounded comparison work of the
[selected comparison contract](./mokly-selected-comparisons.md).
`--base <ref>` overrides `review.base` for the life of the process.

## Build

`mokly build` runs discovery and validation, renders every view of every
entry, and writes the static site into the directory `--out` names,
`mokly-static/` at the repository root by default, which Git must ignore. It
reports warnings under the [warnings contract](./mokly-build-warnings.md#reporting). It writes the shell stub per route, the index, the entry details,
every document, the comparison generation, the viewer bundle, styles, and
fonts under the [static build contract](./mokly-export.md) and the
[static delivery contract](./mokly-export-delivery.md). An error, or with
`--strict` [a counted warning](./mokly-build-warnings.md#strict-mode), fails
every build before installation. Every build renders and writes each view in
the [view pass](./mokly-build-pass.md), and a build with Changes also compares
each view there. The output transaction stages the whole site, replaces the
output directory in one step, and rolls back on failure, so the last
successful output stays in place.

`mokly publish` builds into its own directory outside the repository and uploads
the result through the [upload exchange](./mokly-upload-exchange.md). There is
no other verb: validation is `build --strict`, and the static site is `build`.

## Sidecar Pool

The [sidecar pool rules](./mokly-sidecar-pool.md) define the inputs that start
a sidecar, the work that the core keeps, and the isolation of a sidecar failure.

## Routes

Serve answers the routes of the
[shell delivery contract](./mokly-shell-delivery.md#routes), and `build`
writes the same relative paths as files. In addition:

| Route                                           | Serve | `build` | Content                                                                                                   |
| ----------------------------------------------- | ----- | ------- | --------------------------------------------------------------------------------------------------------- |
| `/static/mokly-generated/<route>`               | live  | files   | rendered views, pages, and documents, named under the [artifact path contract](./mokly-artifact-paths.md) |
| `/static/<closure path>`                        | live  | files   | authored assets in the [public closure](./mokly-public-closure.md), read from the roots                   |
| `/mokly-viewer/diffs/selection?path=<path>`     | live  | absent  | an on-demand comparison, redirected to its immutable generation's root                                    |
| `/mokly-viewer/components/render`               | live  | absent  | the live prop render of the [controls contract](./mokly-component-controls.md)                            |
| `/mokly-viewer/components/renders/<render-id>/` | live  | absent  | a temporary preview document and its resources                                                            |

`static/mokly-generated/` is a route prefix; no directory of that name exists
in the repository. Every route answers GET and HEAD; HEAD returns the same
status and headers without a body, and a HEAD request to the event stream
opens no stream. Serve sends `Cache-Control: no-store` on every response,
because a watched rebuild replaces bytes at stable URLs. Generated stylesheets
and assets and authored assets instead carry a strong `ETag` of their bytes
and `Cache-Control: no-cache`. A GET or HEAD whose `If-None-Match` names that
`ETag` gets 304 without a body. Decision: revalidation was chosen over
content-addressed URLs, because it keeps the document bytes and the artifact
paths. The files of a comparison generation follow the
[comparison serving contract](./mokly-comparison-serving.md#generation-and-serving).
A route that the catalogue model does not declare returns 404 even when a file
of that name exists; no reserved route falls back to the filesystem. The path
decoder rejects malformed encoding, absolute and empty paths, dot segments,
and separators introduced by decoding before any filesystem resolution, and
authored assets never resolve outside the roots or through a symlink that
leaves the repository. Protected authoring inputs are never served.

## Browse Shell

The [runtime Browse shell rules](./mokly-runtime-shell.md) define how Serve
and `build` deliver the shell, what its frames embed, and which contracts
own its parts.

## Component Workspaces

Registered components have component pages, variant entries, usage from the
composed trees, and live prop editing in Serve. The
[inspector design](./mokly-component-inspector-design.md) owns the inspector;
the [explorer contract](./mokly-component-explorer.md) owns the component page;
the [controls contract](./mokly-component-controls.md) owns live editing;
[component attribution](./mokly-component-changes.md) separates changed entries
from affected consumers.

## Watched Development

The [watch contract](./mokly-watch.md) and its
[runtime continuation](./mokly-watch-runtime.md) define the inputs,
invalidation through the render graph, recovery, and publication.

## Changes

Both sides of a comparison render from sources with the current Mokly version,
the head from the working tree and the base from the base commit's Git tree,
under the [comparison contract](./mokly-comparison.md). Serve classifies Changes
in background work after readiness and publishes the result as a revision. Serve
keeps one [captured base](./mokly-base-preparation.md#serve-base-lifetime) between
classifications. Comparison snapshots render on demand when the reader selects a
diff, under the [comparison serving contract](./mokly-comparison-serving.md). `build`
writes one complete comparison generation. There is no standalone comparison command.

## Shutdown

Serve installs its `SIGINT`, `SIGTERM`, and `SIGHUP` handling and watches its
[lifeline](./mokly-serve-host.md#lifeline) before it reports the listening URL.
A later signal or lifeline end closes it cleanly. Shutdown runs in this order:

1. Stop accepting connections, end every event stream, and close every
   remaining client connection, including incomplete requests.
   Event-stream connections have a 250 ms grace period to flush their final
   chunk before the other connections close.
2. Stop the watcher and discard a configuration candidate that has not been adopted.
3. Cancel outstanding render, background, comparison, and authored file work; drain
   the comparison generation work in flight before any generation is released.
4. Cancel every Git process through its owned process tree, `SIGTERM` then
   `SIGKILL` after one second, and wait for its pipes to close.
5. Send `shutdown` to every sidecar and kill one that survives the grace
   period of the sidecar contract.
6. Release the port and the file locks, and exit.

No orphan process survives a normal shutdown, a failed startup, or an
interruption, except for the [base install limits](./mokly-base-install-processes.md#bounds-and-stops),
and a step that fails does not skip the steps after it. `build`
and `publish` check cancellation before and after the output transaction's
commit point and never leave a partial output directory in place.

A stop never signals a process outside the command that it stops. The direct
child of the command stays unreaped until its last stop signal, so no other
process can take its process ID or process group number. Decision: reap after
cleanup. Rejected: skip the group signal of a gone child, because an orphan
that the search did not find would then survive. macOS can accept a `SIGKILL`
and leave a new process alive. So a kill on macOS repeats the signal while a
process lives, and it fails after 1.6 seconds of pauses. Rejected: one fixed
pause before the kill, because it only makes a missed kill less frequent.

## No Writes

Two commands write into the repository:

- `build` writes its output directory and, beside it, `.mokly-export-reservations/`,
  which it [first makes under a private name](./mokly-export-safety.md).
- `skills install` writes the `SKILL.md` of each agent skill under
  `.claude/skills/` and `.agents/skills/` of the project root, or of the home
  folder with `--global`. It follows symbolic links on the way.
  [Skills install](./mokly-skills-install.md#targets) gives the targets.

No other command writes into the repository. Serve,
Changes, live prop editing, and comparison generations keep every result in process memory.
The [caches](./mokly-base-cache.md) outside the repository are the only other files Mokly writes, apart from the skills of `skills install --global` and the unnamed temporary copies of asset responses. Serve writes such a copy of a generated or authored asset so that a response sends exactly the bytes of its `ETag`. An answer without a body needs no copy of an authored asset. The copy goes away when the last request or response that holds it ends.
Deleting the caches changes time only, except for [unsupported inputs](./mokly-render-store.md#restarts-and-deletion).

## Related Docs

- [Rust core architecture](../architecture/rust-core.md) and its [data flow](../architecture/rust-core.md#data-flow)
- [Package and authoring contract](./mokly-package.md)
- [Shell delivery and read model routes](./mokly-shell-delivery.md)
- [Changes and comparisons](./mokly-changes.md)
