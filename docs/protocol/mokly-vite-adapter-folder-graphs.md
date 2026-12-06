# Vite Adapter Folder Graphs

Status: Mokly does not accept `parts` yet, and `storybook` is still a root field. [Milestone 3 of the configuration parts plan](../../plans/config-parts.md#milestone-3-parts-shape-and-path-bases) builds the parts, and [Milestone 4 of the configuration parts plan](../../plans/config-parts.md#milestone-4-storybook-folder-on-the-part) moves the field to the part. Each graph still runs one renderer for every part, and it needs that renderer only to render a screen or a component. [Milestone 7 of the configuration parts plan](../../plans/config-parts.md#milestone-7-renderer-of-each-part-in-vite-graphs) runs the renderer of each part in the graph of its setup, also for its CSS. The entries without a Storybook folder still run in the graph of the first Storybook folder, the setup of the first root that names a folder selects React, and Mokly builds owner aliases only for two or more Storybook folders. [Milestone 10 of the configuration parts plan](../../plans/config-parts.md#milestone-10-each-parts-own-vite-setup) gives each part its own setup and graph, selects React with the setup of the first part, and builds owner aliases also with an app setup. A stylesheet that no graph imports still takes its setup from the location of its file and from the first folder. [Milestone 11 of the configuration parts plan](../../plans/config-parts.md#milestone-11-stylesheets-and-renderer-routes-of-part-setups) gives it the setup of its owner part. The compiled recipe does not hold one copy of a shared module's code for each graph yet. It holds one copy for each module that imports it, in each graph. The [recipe module copies item](../../plans/follow-ups/vite-recipe-shared-module-copies.md) stores one copy for each graph. The directories that the package lookup of an owner alias probes are not inputs of a stylesheet yet. The [stylesheet lookup records item](../../plans/follow-ups/vite-stylesheet-keys-copy-lookups.md) makes them inputs. When two Storybook folders select one preview file, the stories of both folders link one sheet of its CSS, so a folder can get the preview CSS of the other folder. The [shared preview CSS item](../../plans/follow-ups/shared-preview-css-per-folder.md) decides how each folder gets its own sheet. The inputs of a stylesheet that no graph imports still move the render input keys of every folder graph. The [standalone stylesheet evidence item](../../plans/follow-ups/vite-standalone-stylesheet-evidence-by-setup.md) moves only the keys of the setup that owns each input.

This page continues the [Vite adapter contract](./mokly-vite-adapter.md), the
[setup rules](./mokly-vite-adapter-setups.md), and the
[Storybook setup rules](./mokly-vite-adapter-storybook.md). It defines the
compile of a catalogue whose parts have two or more setups under the adapter,
such as parts that name different
[Storybook folders](./mokly-storybook.md#storybook-folders), or a part with a
Storybook folder and a part with an app setup.
The [graph split rules](./mokly-vite-adapter-graph-splits.md#splits-between-graphs)
define the diagnostics for imports that resolve differently across graphs.

## Folder Graphs

When the parts of a catalogue have two or more setups, each setup has its own
folder graph: its own setup and its own module graph. The parts that share a
setup share its graph. A catalogue with one setup has one graph, under the
[setup rules](./mokly-vite-adapter-setups.md#the-setup-of-each-part). Each
folder graph compiles every module that its entries import with its own setup,
so with its own aliases, plugins, env values, and mocks. A module that two
graphs load compiles and runs once in each graph, and each graph has its own
copy of the values of that module. So the mocks of each preview reach every
module of its own graph and no module of another graph.

Decision: each setup compiles every module of its entries, so the entries of
each part compile as their own Storybook or their own Vite app compiles them.
Rejected: one setup for the whole catalogue, which fails a per-package alias,
and one compile of each file with the setup of the folder that holds it, which
shows a story the version of a shared module that another folder compiles. A
process for each setup, a copy of each mocked module, and one copy of each
module that is equal in every graph were rejected too.

## The Graph Of Each File

- A file that the globs of a root match runs in the graph of the setup of the
  root's part: the graph of the part's Storybook folder, or the graph of the
  part's app setup. The default `.storybook` folder counts. So a stories file
  compiles with the folder whose preview it gets.
- An import resolves and compiles in the graph of its importer.
- A stylesheet that no graph imports, such as a configured or declared
  stylesheet, takes the setup of its
  [owner part](./mokly-configuration-imported-styles.md#stylesheet-inputs),
  and it bundles once.
- The selected preview file of a folder runs in the graph of that folder.
- The renderer of each part runs in the graph of the part's setup. Each React
  screen or component render uses the renderer of its own part, in the graph
  of its own module. A graph needs the renderer of a part to render when an
  entry of that part in the graph exports a screen or a component. It needs
  the renderer for its CSS when the
  [stylesheet list](./mokly-renderer-stylesheets.md#stylesheet-list) selects
  the copy of that graph for a document, also when the graph renders only
  stories or HTML entries of the part. When a renderer fails to compile in a
  graph, Mokly fails with `bundle-failed` only if the graph needs that
  renderer.
- Every graph uses the one React runtime of the side: one `react` and one
  `react-dom`. The setup of the first part, in configuration order, whose
  files compile in a graph selects it. The `react` and `react-dom` aliases of
  the other setups have no effect. So one render uses one React, and contexts
  and hooks work across the modules of the render.

Each graph has its own module graph, under the
[module graph rules](./mokly-vite-adapter.md#module-graph). The closure, the
stylesheet order, and the
[render input key](./mokly-watch.md#invalidation-through-the-render-graph) of
an entry come from the module graph of its own graph. Each graph transforms
the stylesheets that its modules import with its own setup. The stylesheet of
an entry uses the transforms of its own graph, and the
[renderer CSS](./mokly-vite-adapter-styles.md#folder-graphs) of each graph
uses the transforms of that graph. The compiled
recipe holds every graph, so a replay restores every graph. Each change reaches the
plugins of every setup, under the
[Serve rules](./mokly-vite-adapter-inputs.md#inputs-and-serve), also a setup
whose graph does not load the changed file.

Decision: a file takes the setup of the part of the root that matches it, as
its preview does. The folder that holds the file was rejected, because the
stories of a central Storybook folder then compile without its setup.

Decision: the entries of a part without a Storybook folder run in the graph of
the app setup of the part's base folder, because each part has its own setup.
Rejected: the graph of the first Storybook folder, with or without its preview
mocks, because the entries of one product then compile with the setup and the
mocks of another product, and a required Storybook folder for each part.

Decision: the renderer of each part runs in the graph of the part's setup, and
each screen and component render uses the renderer of its own part, so each
screen gets the providers of its own product. Rejected: one renderer for every
part, which wraps the screens of a product with the providers of another
product, and one renderer in one graph, which gives the screens of the other
graphs the default context values.

Decision: a stylesheet that no graph imports takes the setup of its owner
part, under the
[owner part decision](./mokly-configuration-imported-styles.md#stylesheet-inputs),
so one rule gives each such file its PostCSS module on the esbuild path and
its setup under the adapter. A location rule of the adapter's own, from the
folder of the file's root or package, was rejected, because a part could then
get a stylesheet that the setup of another part transformed.

Decision: each file that the adapter compiles belongs to a part or has an
importer, so the rules above give every file a setup, and no other file takes
a fallback setup. Rejected: the first folder for a file that no other rule
places, because such a file then compiles with the setup of another part, and
a field that maps directories to setups, because each part already names its
files.

Decision: one React serves every graph, because hooks fail when one render
uses two copies of React, and the setup of the first part whose files compile
in a graph selects it, so the configuration order decides. Rejected: a React
for each graph, a React without the setup aliases, which changes the rule that
a setup alias selects React, a new build error when two setups select
different files, and the setup of the first Storybook folder, because the app
setup of a part is a setup of its own.

## Workspace Package Aliases

A workspace package is a repository directory outside `node_modules` whose
`package.json` has a `name`, as the
[workspace package source rule](./mokly-comparison-packages.md#workspace-package-sources)
says. The Storybook folder that owns a workspace package is the deepest
Storybook folder of the catalogue whose parent directory is the package root
or holds it. When two folders share that parent directory, the package has no
owner. The owner aliases of the package are the `resolve.alias` entries of the
setup of that folder. For an importer inside the package, a graph first
applies the owner aliases, and then its own aliases, to a specifier that names
no package, such as `@/Button`. A specifier names a package when Node package
lookup from its importer finds an installed or workspace package for it, such as
`lodash` or `lodash/merge`. Each directory and `package.json` that this lookup
probes, present or absent, is a compile input. A `package.json` input uses the
requested path and its state at lookup time, so the removal of a package link
changes it also when the link target stays. The plugins of the owner's setup do
not apply. Every other import of a graph uses only the aliases of its own graph.

These rules apply also when one of the setups is the
[app setup](./mokly-vite-adapter-setups.md#the-setup-of-each-part) of a part
without a Storybook folder. Such an app setup owns no workspace package. Its
graph applies no owner aliases for an importer inside the workspace package
that holds the base folder of the part.

Decision: an owner alias applies only to a specifier that names no package, so
a source that shares an alias key, such as `@/`, with the importing folder
does not resolve to a file of the importing folder, and one render gets one
file for each package name. Rejected: owner aliases for every specifier, for
targets inside the package, or for keys that the importing graph also has,
which can give one package two files in one render, the aliases of the
importing graph alone, the tsconfig `paths` of the package, the aliases of the
owner's app setup, the build file of the package, and the whole setup of the
owner, whose plugins can conflict with the importing setup.

Decision: owner aliases apply also in a catalogue with an app setup. An app
setup owns no workspace package, and its graph applies no owner aliases for
the files of the package that holds its base folder. So an app screen that
imports the source of a component package resolves the aliases of that
package, such as `@/`, as the package's own Storybook does, and a Storybook
folder at the repository root, which owns every package that no deeper folder
owns, gives its aliases to no file of the app's own package. The same rule for
the graph of every setup was rejected, because it splits one package inside
the graph of a central Storybook folder and has no rule for a tie.

## Limits

- A module that several graphs load compiles and runs once in each graph, at
  each compile. Its side effects on the whole process, such as a write to a
  global value, run once in each graph.
- The compiled recipe holds one copy of the code of such a module for each
  graph, under the
  [recipe size rule](./mokly-sidecar-recipes.md#compiled-recipe).
- A shared file that needs an alias that only the setup of another graph has
  fails in a graph without that alias, as it fails in the Storybook or the
  Vite app of the setup of that graph, except through the
  [owner aliases](#workspace-package-aliases) of its workspace package.
- The process shares one spy registry, under the
  [mock rules](./mokly-vite-adapter-storybook-mocks.md#mocks), and one active
  `beforeAll` setup, under the
  [story setup rules](./mokly-storybook-setup.md#setup-before-render). A story
  of another folder runs the cleanup of the active setup first, and then the
  `beforeAll` hook of its own preview.

## Related Docs

- [Vite adapter](./mokly-vite-adapter.md),
  [Vite adapter setups](./mokly-vite-adapter-setups.md),
  [Vite adapter Storybook setup](./mokly-vite-adapter-storybook.md), and
  [Vite adapter inputs](./mokly-vite-adapter-inputs.md)
- [Vite adapter values across graphs](./mokly-vite-adapter-graph-values.md)
  and [graph splits](./mokly-vite-adapter-graph-splits.md)
- [Configuration parts](./mokly-configuration-parts.md)
- [Storybook stories](./mokly-storybook.md) and
  [Storybook story setup](./mokly-storybook-setup.md)
- [Registered components](./mokly-components.md) and
  [entry modules](./mokly-entry-modules.md)
- [Comparison package selection](./mokly-comparison-packages.md)
- [Compiled recipes and release](./mokly-sidecar-recipes.md)
