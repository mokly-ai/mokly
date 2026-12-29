# Compiled Recipes And Release

These rules belong to the `bundle` and `restoreGeneration` requests of the
[render sidecar](./mokly-sidecar.md), under the
[module source rules](./mokly-sidecar-modules.md).

## Compiled Recipe

Every full `bundle` result carries `compiled`: code, runtime import key, captured entry text, resolved
peers, physical input digests, logical metadata digests, reuse evidence, the toolchain identity, and the
compilation identity. A compilation with complete reuse evidence also carries the optional
`metadataIdentity`. It digests the compilation identity files that no render input key covers, including
`jsconfig.json` candidates, `extends` targets, workspace layout inputs, resolved peer manifests, and
`tsconfig.json` and `package.json` candidates above the source root. Each file counts by its path relative
to the source root and by its content or its absence. The [render store](./mokly-render-store.md#identity)
uses `metadataIdentity` with the toolchain identity, and only when the reuse evidence is also stable and the
toolchain identity is known. Without them, the render store neither reads nor writes the documents that
depend on that compilation. An esbuild recipe with complete evidence also carries `contentInputs`: the toolchain
identity without the package root, and the same files by their physical paths. The [whole-bundle
key](./mokly-watch.md#invalidation-through-the-render-graph) uses them without the checkout folder.
`restoreGeneration` installs that recipe with its original parameters, module
graph, and evaluated generation id. It reads no current source file and invokes
no compiler. A full bundle result carries the graph once. Peer packages retain
the selected physical installation. Failed peer resolutions remain explicit and
raise `MODULE_NOT_FOUND`; native fallback cannot bypass that failure. Equal
compilations keep independent maps, bindings, and authoring registrations. A
`restoreGeneration` envelope above the [frame limit](./mokly-sidecar.md) fails
with `bundle-failed` before the sidecar installs anything.

## Capture Modes

A `bundle` request carries the optional request-only `capture` value: `full`,
the default, or `serveEdit`. The value is not a bundle setting. The sidecar
removes it before it compares settings, computes the compilation identity,
restores a recipe, or checks the recipe size. A `full` request records the
reuse evidence of the [reuse rules](#reuse-and-identity). A `serveEdit`
request records no capture witnesses. A marked compilation keeps the
[private lookup files](./mokly-sidecar-folder-reuse.md#private-folder-files),
the [base files](./mokly-sidecar-extends.md#serve-edit-checks) of its
configurations, and the link targets of its preview selection, on both compile
paths. A Vite compile also keeps its [setup selections](#reuse-and-identity).
Every request still records consumed source digests, the module graph, metadata
digests, directory lists, and the
[preview selection](#preview-selection) of each Storybook folder.

Serve switches its head to `serveEdit` after it publishes its first state,
before it reports readiness. Each head preparation that starts after the
switch sends `serveEdit` in each `bundle` request. Earlier head
preparations, the base side of Serve, `build`, and `publish` send `full`.

A `serveEdit` compilation with a known toolchain identity carries the marker
`uncaptured: "serveEdit"` in its reuse evidence, with `complete` and `durable`
false and only its private lookup files, preview link targets, and setup
selections, unless a rule below or a [package folder rule](./mokly-sidecar-folder-reuse.md)
withholds it. Only this marker marks a deliberate omission. Evidence that is
incomplete for any other reason carries no marker, also evidence that the
sidecar drops to fit the frame limit. A compilation without a toolchain
identity carries no marker.

The marker stays off when an authored absolute import specifier matches a
TypeScript `paths` key, or when the sidecar cannot tell whether it matches. An
authored specifier is one that a catalogue module writes. The imports of the
[virtual entry](./mokly-sidecar-modules.md#source-and-dependency-files) are
not authored. The marker also stays off when the sidecar cannot represent the
[live checks of a mapped authored bare import](#reuse-and-identity). A
`serveEdit` compilation without the marker is never reused.
Decision: a matching authored absolute specifier withholds the marker, so a
later request compiles again instead of reusing a stale `paths` selection. A
capture of the mapped targets in the `serveEdit` mode was rejected, because it
adds capture reads to each such edit compile.

Decision: a Serve edit compile keeps its live reuse checks and stores nothing.
This avoids a full capture on each edit without new cancellation or
scheduling rules, and restarts keep the base hit and the hit of an unchanged
head. A capture at each graceful stop was rejected, because it delays every
graceful stop and gives nothing on a forced stop. Capture on every edit was
rejected, because it keeps that cost on every edit.

## Preview Selection

Before it compiles, a `bundle` request selects the preview file of each
[Storybook folder](./mokly-storybook.md#storybook-folders) of its stories
files. The recipe records the chosen candidate, its real file, and each
absent candidate. It also records the logical name from the compiler's entry
edge, when the graph names that target. The
[render input keys](./mokly-watch.md#invalidation-through-the-render-graph),
stylesheet roots, and links use that graph name. Compilation, restoration,
and both reuse checks use the recorded file selection. Reuse ends if an
absent candidate appears or the chosen candidate changes its link target.
One selection serves these consumers because a second selection after
the compile could miss a new preview or a changed link.

## Reuse And Identity

A compilation is reused only while its inputs stay unchanged. These inputs
include the ancestor `package.json` and `tsconfig.json` candidates of each
consumed module up to its source or selected dependency root, the resolved
`react/package.json`, the [preview selection](#preview-selection) and the
other preview candidates of each Storybook folder. A framework fallback for
`@storybook/react` adds the files it reads and all `package.json` candidates
of the direct lookup, including absences. Conflicting Storybook input reads
prevent reuse. Added or removed files in a consumed-module directory
invalidate reuse, so a higher-priority module in
that directory cannot remain hidden. Manual `r` uses these same input checks.
Resolution metadata and directory membership remain observable. CSS bytes
belong to stylesheet processing rather than the JavaScript compilation.

Reuse of a captured compilation also requires an equal toolchain identity and
unchanged reuse evidence. The toolchain identity digests the Mokly, esbuild, and
Node versions, every file in the `dist/` directory of the Mokly package that
runs the sidecar, and the real root of that package. The
[Vite adapter](./mokly-vite-adapter.md#recipes-and-reuse) adds the Vite
package to this identity. A Vite compile records no capture witnesses: its
reuse evidence holds only the link targets of its preview selection and, when it
carries the marker, its setup selections, for the live checks. The setup selections are the real path
of each file that a lookup of a Vite config selected, the target of each
link on the way to it, and each candidate and setting of the lookup that reached no file. The reuse evidence of a captured compilation records each file
and directory that can change how a bundled import or a peer resolves:

- the `jsconfig.json` candidate beside each `tsconfig.json` candidate, and
  each [base file](./mokly-sidecar-extends.md#base-files) of its `extends`
  chain;
- the package manifest of each resolved peer;
- the framework fallback inputs of `@storybook/react`, including direct
  lookup candidates;
- each directory where the resolver can look for a candidate before it finds
  its result: relative paths with their extensions and index files, `paths`
  targets, `baseUrl`, each `node_modules` level, and each configured lookup
  root;
- the `package.json`, `tsconfig.json`, and `jsconfig.json` candidates above
  the source root, and the Yarn PnP state files from the configuration folder,
  each up to the first present candidate or the filesystem root.

A recorded directory keeps every entry, the kind of each entry, the real target
of each link, and whether the link reaches a folder. The [path evidence
rules](./mokly-sidecar-path-evidence.md) cover other folders, and the single
paths of style imports and entry files. An absent file or directory is recorded
as absent. A candidate that cannot be read never matches a recorded absence.
When the sidecar cannot record the evidence of an import completely in a `full`
request, the compilation is never reused and never stored. When the binary
reuses a bundle result without a `bundle` request, it checks the same evidence.
Reuse evidence moves no render input key and is not a watch input. The
compilation identity includes the toolchain identity, the preview selection of
each Storybook folder, the content of the recorded `jsconfig.json` and `extends`
files and of the package manifests on their lookup, the real path and the
manifest content of each resolved peer, the content of the files that Mokly
reads to resolve `@storybook/react` through a framework package, and the content
of each present `tsconfig.json` and `package.json` candidate above the source
root. So a change to one of them
gives a new generation id. The other reuse evidence stays out of the identity.
An incomplete compilation, marked or not, gets a fresh identity at each
compile, also when the sidecar drops its evidence to fit the frame limit. The
binary then never reuses the definitions of an earlier generation for it. A
complete compilation keeps a deterministic identity.
Decision: a reuse check of a compilation compares recorded digests, whole
directory entries, and link targets with the filesystem, so it copies no
resolver rule. A second resolve with esbuild was rejected, because it runs an
esbuild operation on each reuse. Package-manager install state files were
rejected, because a manual link change keeps them. The plan check of a Serve
edit reuses no compilation. The [Serve edit plan
rules](./mokly-sidecar-plans.md#candidate-names) define its own comparison.

A marked compilation is reused only by a `serveEdit` request. Its reuse
checks are the live checks alone: equal settings, equal resolved roots, an
equal toolchain identity, the unchanged inputs and directory membership of
the first paragraph of this section, and its unchanged private lookup files,
preview link targets, and setup selections. Its reuse evidence needs `complete`
and `durable` false and no recorded entries except these, and the
compilation needs a known toolchain identity. A `full` request never reuses a
marked compilation.
A `serveEdit` request tries every captured compilation before a marked one.
At a `bundle` request, the sidecar compares the toolchain identity of each
candidate with its own. The binary keeps these rules when it reuses a
retained marked result without a `bundle` request, with one difference: it
checks only that the toolchain identity is not empty, because each retained
result comes from a sidecar of the same binary process.
Decision: a deliberate Serve edit omission keeps the live reuse checks. The
rule that no incomplete compilation is reused was rejected, because a
CSS-only or YAML-only rebuild after a JavaScript edit would then compile the
JavaScript again. Only stored entries need the full reuse evidence.

The directory membership of a marked compilation also covers the folders in
which esbuild looks for the `paths` targets of each authored bare import, up
to the selected target. When the import falls back to a package lookup, it
covers every target and the `baseUrl` candidate. When an alias gives the
import an absolute target, esbuild falls back to that written path, and the
checks cover every target. Its resolution metadata also covers the
`package.json` candidate of each target or `baseUrl` path that esbuild tries
before the selection. This holds only when the sidecar can read the
configuration chain that defines the mapping and its base folder. When the
sidecar can read the mapping but cannot place the selected module among these
candidates, in a package, or at the written path of an absolute alias target,
or cannot record these paths within its size bounds, the compilation carries
no marker. The [`extends` rules](./mokly-sidecar-extends.md#serve-edit-checks)
add the base files, and they name the
[chains that the sidecar cannot read](./mokly-sidecar-extends.md#unreadable-chains).
Decision: these folders join the live checks, so edit reuse stays fast while
an earlier target that appears ends the reuse. Withholding the marker for each
mapped bare import, or by target count, was rejected, because it removes
common edit reuse, and a single target can fall back to a package lookup.

The [package folder reuse rules](./mokly-sidecar-folder-reuse.md) add the live
checks and the private folder files of each import that esbuild selects
through a package folder mapping, and the fallback at the metadata bounds. The
[template import rules](./mokly-sidecar-template-imports.md) add the files that
a template import matches.

## Restored Reuse

See [Sidecar Restored Reuse](./mokly-sidecar-restored-reuse.md).

## Released Recipes

The [release rules](./mokly-sidecar-release.md) define the released recipes.

## Bundle Cache Seeding

The binary also keeps the latest compilation that it served in the `full` mode
for each set of bundle settings in the
[bundle cache](./mokly-base-cache.md#bundle-entries), so a later process can
reuse it. A `full` request takes only a captured live or released seed. A
`serveEdit` request also takes a marked seed, after every captured one.
Without such a seed, the pool installs the stored compilation with
`restoreGeneration` before the request. The reuse check then accepts it, or the
sidecar compiles. A replay still restores a live incomplete generation. In
the `full` mode, the binary stores each served compilation with complete and
[stable](./mokly-base-cache.md#stable-capture) evidence that the bundle cache
lacks, also one served from memory. A failed bundle stores nothing. A Serve
head preparation in the `serveEdit` mode offers nothing to the bundle cache,
also for a retained state that the binary serves without a `bundle` request.
A marked compilation never reaches the disk.
Decision: a stored compilation reaches a sidecar only through
`restoreGeneration` and the reuse check. A check of the stored compilation in
the binary was rejected, because it needs new pool methods and the toolchain
identity in the binary. A sidecar that reads and writes the cache was rejected,
because the sidecar performs no file writes.

## Serve Edit Plans

The [Serve edit plan rules](./mokly-sidecar-plans.md) define the resolution
plan of a captured compile, its bounds, its use by a `serveEdit` request, and
its use after a warm start.

## Operation Events

A worker emits an `operation` event for each catalogue `esbuild` call, each
Vite compile, and each PostCSS worker start or stop. The payload contains the
operation and sidecar PID. The core uses these events for exact counts,
including failed calls. They carry no source, CSS, props, or file paths.
