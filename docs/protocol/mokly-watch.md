# Watched Catalogue Development

Status: Serve can rebuild without end when plugins write a file with a new name into a lookup directory in each compile: when a module and a stylesheet share the directory, until the shared directory item (`plans/follow-ups/module-hook-and-stylesheet-writes-loop-serve.md`) ends the loop, and when the stylesheet cache cannot keep the stylesheets, until the uncached stylesheet item (`plans/follow-ups/uncached-stylesheet-writes-loop-serve.md`) does.

## Watch Inputs

`mokly serve` watches by default; `--no-watch` serves one snapshot. Watch
belongs to Serve alone: `build` and `publish` run once and start no watcher.
The watch set derives from the resolved configuration, the [source inventory](./mokly-source-protection.md#complete-source-inventory),
the sidecar's module graph, and the resources the composed documents
reference. Each input maps to the render graph node it feeds:

| Input                                                                                                                                                              | Node                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| the configuration file and the [inputs of each read of `main.*` before discovery](./mokly-storybook-main.md#inputs)                                                | config                            |
| HTML screens, components, and pages, use case files, Markdown documents, and `_folder.json` records under a root                                                   | entry source                      |
| entry modules, stories files, the renderer module of each part, and every module the sidecar's `bundle` reports                                                    | bundle generation, render inputs  |
| the [inputs of a Vite compile](./mokly-vite-adapter-inputs.md#inputs-and-serve) under the Vite adapter                                                             | bundle generation, render inputs  |
| the PostCSS module of each part and the file and directory dependencies `processCss` reports                                                                       | stylesheet bundle                 |
| configured stylesheets, imported CSS, their nested imports, the assets they reference, and the files, the candidates, and the directories that resolve the imports | stylesheet bundle                 |
| fonts, images, embedded documents, and other files in the public closure of a composed document                                                                    | the documents that reference them |
| paths named by a `watch.rules` entry of the [configuration contract](./mokly-configuration.md)                                                                     | the rule's action                 |

A created, renamed, moved, or deleted regular file below a root that matches
one of its `files` globs re-runs discovery before the rebuild, so the file set
follows the filesystem; a rename or move changes the entry's path and is
paired by the [move contract](./mokly-moves.md), never treated as a silent
orphan. A file created below a root that no glob matches and that no module
imports is an unrelated file. A PostCSS directory dependency watches file
additions below the reported directory, including a non-denied subdirectory
added later; an absent glob means `**/*`.

A rule's action is `ignore`, `rebuild`, or `reload`: `ignore` removes the
paths from the watch; `rebuild` makes them inputs of the config node, so a
change recomputes the whole catalogue; `reload` treats them as referenced
resources of every document. Under the Vite adapter, the files that a
`rebuild` rule matches are also
[inputs of a Vite compile](./mokly-vite-adapter-inputs.md#inputs-and-serve).
Package-owned classifications take precedence over rules: a rule cannot
override the source, module, and stylesheet inputs above or the
[denied names](./mokly-watch-denial.md#denied-directories).

## Invalidation Through The Render Graph

A watched change recomputes only the outputs whose inputs changed, under the
[render graph](../architecture/rust-core.md#render-graph); every other cached
document, fragment, and stylesheet bundle survives:

- An edit to an HTML screen recomputes its documents. An edit to an HTML
  component recomputes the component node and the documents that use it.
- An edit to a JavaScript module rebundles once, through one `bundle`
  request. It re-renders only the definitions whose render input key moved,
  under the rules below. The old generation is disposed after adoption, and
  its final graph or request releases it. An HTML-only edit never rebundles.
- An edit to a configured or imported stylesheet, or to a PostCSS dependency,
  recomputes the stylesheet bundle. Documents that link it depend on its
  emitted CSS and generated asset digests. Equal output keeps their keys. An
  edit to a file of a
  [stylesheet value](./mokly-vite-adapter-styles.md#stylesheet-values) also moves
  the key of each module that imports the value.
- An edit to a referenced resource recomputes the documents that reference
  it and clears their resource evidence.
- A configuration change reloads the configuration under the
  [runtime continuation](./mokly-watch-runtime.md#configuration-changes).

Each entry module has one render input key. Its fragment and document keys
use that key instead of the whole bundle. The key moves when one of these
inputs changes, and only then:

- the consumed bytes, the ordered imports, or the
  [linked names](./mokly-sidecar-template-imports.md#linked-names) of a module in
  its closure: the entry module and each module that it imports, also indirectly;
- the closure of the renderer module of the entry module's
  [part](./mokly-configuration-parts.md#membership-and-order), for an entry
  module, or the closure of the preview file of the stories file's
  [Storybook folder](./mokly-storybook.md#storybook-folders), for a stories
  file;
- the class map of a CSS Module in the closure. An edit that keeps every
  class map of a stylesheet that modules only apply moves only stylesheet keys;
- the files of each stylesheet value that a closure module imports, and the
  resolution files in their directories and parents;
- the path or title of a definition that a closure module exports or
  declares, also when an entry module only re-exports it;
- the [story registration](./mokly-sidecar-definitions.md#story-registrations)
  of a component that a closure module defines or exports: the identity of the
  component, the handle, path, and title of its stories entry, and its
  `contentSlots` value. A registration whose component no known module
  defines or exports is an input of every key of the graph of its stories
  file. Its identity then comes from the closure of the stories file, so an
  edit of that closure moves every key of the graph, and an edit outside it
  keeps this input. So an edit of the `component`, the title, or
  `contentSlots` of a stories file, and an added or removed stories file, move
  the keys of the entries that render the component;
- a `package.json` or `tsconfig.json` candidate in the directory of a
  closure module or of its parents, up to its source or dependency root. A
  resolution file outside all of these directories, such as the React
  manifest, moves every key;
- the bundle settings, the selected dependency installation, the
  [files that the modules of `NODE_OPTIONS` load](./mokly-sidecar-preloads.md#render-keys), or the
  resolved path of a package that the sidecar loads at render time, such as
  React. These move every key. Such a package other than React counts
  through its path only, and its manifest only on a closure module's
  directory chain, because only some sides read that manifest;
- the `main.*` file of a Storybook folder, its other candidate names, and the
  files that it loads, when Mokly reads `main.*` to resolve `@storybook/react`
  in the [framework lookup](./mokly-storybook-main.md#the-framework-lookup).
  These move every key;
- under Storybook's merged setup, the mode, automock or spy, of each `sb.mock()` call
  whose mocked module the setup compiles without a `__mocks__` file. It is an input of the setup, so it moves the key of every entry that it compiles.

Decision: the key of an entry module holds the closure of the renderer of its
own part only, so that an edit of one part's renderer moves only the keys of
that part's views. A key with the closure of every renderer was rejected,
because an edit of one renderer would then render the views of every part again.

With several Vite
[folder graphs](./mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file),
the closure and the class maps of an entry module or a stories file are those
of its own graph, and the [setup
inputs](./mokly-vite-adapter-inputs.md#inputs-and-serve) of that graph move its
key. A story registration counts in the graph of its stories file and in each
other graph where a [key](./mokly-vite-adapter-graph-values.md#one-entry-for-each-value)
of its component leads to a value. In each such graph, the modules that define or
export that value decide which keys the registration moves.

When the module graph does not name an entry module or the renderer of its part, that entry module uses the
whole bundle as its key. So does a stories file when its folder has a preview and the [selection
record](./mokly-sidecar-recipes.md#preview-selection) has no graph name for it. This key holds the side (`head`
or the base commit) and the content of all inputs of the bundle. The key of a compile without complete evidence
of its inputs, such as each Vite compile, or of a program that reads its folder holds the generation id, the
class maps, and the bindings instead. The path or title of a definition that an installed package makes through
the unattributed API moves every key. The sidecar does not report its module, so no closure shows its readers.

A render reads only its imports, its props and slots, and its render
context. A module side effect of one entry module that changes another entry
module's render is unsupported: import the setup module from each entry
module that needs it. A render that reads files, environment variables, the
clock, or random values is also unsupported. Such a render keeps its first
result until its key moves.

Every completed action publishes one revision under the [Serve update
rules](./mokly-shell-delivery.md#updates-in-serve). Nothing is written: no
output tree exists, so no watch event comes from Mokly's own writes, and a
watched change cannot schedule a feedback loop through those writes. Under the
[Vite adapter](./mokly-vite-adapter-inputs.md#inputs-and-serve), a file that a
plugin of the setup writes is a watched change like any other edit.

## Denial Rules

The [watch denial rules](./mokly-watch-denial.md) give the directories that
watch traversal prunes, the exact inputs that it keeps below them, and the
resources that it discovers.

## Watch Targets And Readiness

The watcher is constructed before the sidecar evaluates any module, so edits
during evaluation are buffered and replayed after readiness. Watch targets are
the roots, the PostCSS directory roots, the rule roots, and the exact required
files not covered by one of them; a required file with a [pruned
directory](./mokly-watch-denial.md#denied-directories) between a root and itself
stays an explicit target. Resolution metadata includes missing manifest and
tsconfig candidates. It includes the direct renderer's manifest candidates when
Storybook uses the framework fallback. File additions and removals in a
consumed-module directory invalidate compilation reuse. The other [reuse
evidence](./mokly-sidecar-recipes.md#reuse-and-identity) of a compilation, such
as `jsconfig.json` candidates, `extends` targets, and peer manifests, also
invalidates compilation reuse. It is not a watch input and moves no render input
key, so a change to it takes effect at the next bundle. A Vite compile [reports
some](./mokly-vite-adapter-inputs.md#inputs-and-serve). A Serve edit compilation
records of this other evidence only its private lookup files, such as the [base
files](./mokly-sidecar-extends.md#serve-edit-checks) of its configurations. Of
these inputs, only those files, its consumed files, its resolution metadata, and
the membership of its consumed-module directories and of its [mapped target
folders](./mokly-sidecar-recipes.md#reuse-and-identity) invalidate its reuse.
Linux renews a registration after its directory is replaced. Vanished
directories are skipped. A new matching file in a watched directory causes one
rebuild. Notifications coalesce by path. A classifier exception is reported
once, that event is dropped, and later notifications keep flowing. A rescan flag
or a pathless native event queues a repository-root change and reports one loss
warning per observer. The action rescans registrations and rebuilds inputs.
Serve also watches the [folders that a template import
reads](./mokly-sidecar-template-imports.md#watched-folders).

A preparation can report a watch root that the active watcher lacks, such
as a PostCSS directory dependency. The candidate then attaches a new watcher
that includes it, and a failed candidate keeps the active watcher. When a
new root reaches a directory that the active watcher did not observe when
the preparation began, Serve prepares the catalogue again under the new
watcher before it adopts the candidate. Otherwise the events that the active
watcher buffered replay into the new watcher, and no second preparation
runs. The rule applies at startup and on every rebuild.
Decision: directory coverage decides the second preparation. Seeding the
first watch plan from discovery was rejected, because discovery reports no
roots. No second preparation at all was rejected, because an edit under an
unobserved directory during the preparation would stay unseen.

An exact input file outside the roots can lie in a directory that the active
watcher did not observe when the preparation began. After the candidate's
watcher attaches, Serve treats each such regular file as changed when its
modification time falls between the start of the preparation and the moment of
the check. The window opens 100 milliseconds before the start, because writes
carry times from a coarse clock, or two seconds before the start for a time with
no sub-second part, because some file systems keep whole seconds. Serve rebuilds
for that change after it adopts the candidate, at startup and on every rebuild.
When Serve prepares again, the check follows the second preparation.
Decision: modification times decide for exact files. Requiring their directories
in the coverage rule was rejected, because every catalogue then prepares twice
again. Comparing content digests was rejected, because the core and the sidecar
read the files and no one record holds every digest. A two-second window for
every file was rejected, because files written just before startup, such as a
generated catalogue, would rebuild it once more.

An installation can keep old modification times. So the check also starts that
rebuild when one of these inputs in such a directory changed:

- an exact input file whose device, file number, length, or modification time
  changed after its first read by the core or the sidecar. A read of a PostCSS
  plugin or a metadata lookup counts only when the core records it;
- an import of a stylesheet whose bytes in the Vite transform are not the bytes
  that the core read;
- an input of the JavaScript bundle below a link of its reuse evidence that has
  another target now;
- a resolution file of the JavaScript bundle whose real path is not the one that
  the preparation found, also when the file appeared or vanished;
- a directory whose file names are not the ones that the bundle recorded, or a
  directory link whose real path is not the one that the preparation found, also
  when the link vanished or became a directory.

Initial startup selects its port under the
[package contract](./mokly-package.md#cli). Exhausting the range or another bind
error fails with `server-failed` without leaking watchers. The resolved port
stays stable for the life of the process.

The repository's `npm run dev` command runs watched Serve on
`examples/basic/mokly.config.json`; arguments after `--` are forwarded to Serve,
for example `npm run dev -- --port 0`. Before Serve starts, the command runs
`npm ci` when no install completed or `package-lock.json` changed after the last
install. It then runs `npm run build` when an output that Serve needs is
missing, no complete build is recorded, or an install completed after the last
complete build. A build that skips every unchanged package build still
completes. Each step prints its reason first. A failed step stops the command
with exit status 1, and Serve does not start. A change to Mokly's own sources
does not start a build; run `npm run build` after it.
Decision: the command builds only when an output is missing or older than the
install. A build on every start was rejected, because every start then waits for
a complete build, and the build cannot replace the binary that another Serve
runs.

Rebuild actions, configuration changes, Git observation, publication, and
shutdown continue in [Watch Runtime And Recovery](./mokly-watch-runtime.md).
