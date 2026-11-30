# Vite Adapter Folder Graphs

Status: Mokly does not tie the `component` of a stories meta to its entry yet. The [story component usage milestone](../../plans/storybook-support.md#milestone-35-story-component-usage) adds that lookup, and the [Storybook setup milestone](../../plans/storybook-support.md#milestone-32-storybooks-setup-on-the-vite-adapter) then moves it onto the keys that this page defines. The compiled recipe does not hold one copy of a shared module's code for each graph yet. It holds one copy for each module that imports it, in each graph. The [recipe module copies item](../../plans/follow-ups/vite-recipe-shared-module-copies.md) stores one copy for each graph. The rule for the renderer stylesheet that an HTML screen or component links under folder graphs waits for track H decision 3 in the [Storybook setup documentation milestone](../../plans/storybook-support.md#milestone-30-storybook-setup-on-vite-documentation). The directories that the package lookup of an owner alias probes are not inputs of a stylesheet yet. The [stylesheet lookup records item](../../plans/follow-ups/vite-stylesheet-keys-copy-lookups.md) makes them inputs.

This page continues the [Vite adapter contract](./mokly-vite-adapter.md) and
the [Storybook setup rules](./mokly-vite-adapter-storybook.md). It defines the
compile of a catalogue whose roots name two or more
[Storybook folders](./mokly-storybook.md#storybook-folders) under the adapter.

## Folder Graphs

When the roots of a catalogue name two or more Storybook folders, each folder
has its own folder graph: its own setup and its own module graph. A catalogue
with one Storybook folder or none has one graph, under the
[setup rules](./mokly-vite-adapter.md#the-setup). Each folder graph compiles
every module that its entries import with its own setup, so with its own
aliases, plugins, env values, and mocks. A module that two graphs load
compiles and runs once in each graph, and each graph has its own copy of the
values of that module. So the mocks of each preview reach every module of its
own stories and no stories of another folder.

Decision: each folder compiles every module of its entries with its own
setup, so the stories of each folder compile as their own Storybook compiles
them. Rejected: one setup for the whole catalogue, which fails a per-package
alias, and one compile of each file with the setup of the folder that holds
it, which shows a story the version of a shared module that another folder
compiles. A process for each folder, a copy of each mocked module, and one
copy of each module that is equal in every graph were rejected too.

## The Graph Of Each File

- A file that the globs of a root match runs in the graph of the Storybook
  folder of that root. The default `.storybook` folder counts. So a stories
  file compiles with the folder whose preview it gets.
- An entry of a root that names no Storybook folder runs in the graph of the
  first root, in configuration order, that names one, with the preview mocks
  of that folder.
- An import resolves and compiles in the graph of its importer.
- A stylesheet that no graph imports, such as a configured or declared
  stylesheet, takes the setup of the first folder that these steps give: the
  Storybook folder of the deepest root whose directory holds the stylesheet,
  then the deepest Storybook folder whose parent directory holds it, then the
  folder of the first root, in configuration order, that names one. A step at
  which different folders tie gives no folder. Each other file that no rule of
  this page gives a setup takes the last step.
- The selected preview file of a folder runs in the graph of that folder.
- The catalogue renderer runs once in each graph that renders a React screen
  or component. Each such render uses the renderer of its own graph. A graph
  needs the renderer only when an entry of the graph exports a screen or a
  component. When the renderer fails to compile in a graph, the evaluation of
  that graph fails with `bundle-failed` only if the graph needs the renderer.
- Every graph uses the one React runtime of the side: one `react` and one
  `react-dom`. The setup of the first root, in configuration order, that
  names a Storybook folder selects it. The `react` and `react-dom` aliases of
  the other setups have no effect. So one render uses one React, and contexts
  and hooks work across the modules of the render.

Each graph has its own module graph, under the
[module graph rules](./mokly-vite-adapter.md#module-graph). The closure, the
stylesheet order, and the
[render input key](./mokly-watch.md#invalidation-through-the-render-graph) of
an entry come from the module graph of its own graph. Each graph transforms
the stylesheets that its modules import with its own setup. The stylesheet of
an entry, and the [renderer CSS](./mokly-vite-adapter-styles.md#folder-graphs)
of a screen or a component, use the transforms of their own graph. The compiled
recipe holds every graph, so a replay restores every graph. Each change reaches the
plugins of every setup, under the
[Serve rules](./mokly-vite-adapter-inputs.md#inputs-and-serve), also a setup
whose graph does not load the changed file.

Decision: a file takes the folder of the root that matches it, as its preview
does. The folder that holds the file was rejected, because the stories of a
central Storybook folder then compile without its setup.

Decision: an entry of a root without a folder runs in the graph of the first
folder, as in a catalogue with one folder, with no extra setup and no
configuration error. Rejected: that graph without its preview mocks, a plain
Vite setup of the configuration directory, and a required setup for each
such root.

Decision: the renderer runs in each graph that renders a screen or a
component, so each screen gets its providers. Rejected: one renderer in one
graph, which gives the screens of the other graphs the default context
values, and a renderer field for each folder.

Decision: a stylesheet that no graph imports takes the folder of its root or
of its package, so a package's stylesheet compiles with the setup of its own
Storybook. The first folder for every such stylesheet was rejected, because a
package's stylesheet would then compile with the setup of another package.

Decision: one React serves every graph, because hooks fail when one render
uses two copies of React, and the first folder's setup selects it, as for the
entries of a root without a folder. Rejected: a React for each graph, a React
without the setup aliases, which changes the rule that a setup alias selects
React, and a new build error when two setups select different files.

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

Decision: an owner alias applies only to a specifier that names no package, so
a source that shares an alias key, such as `@/`, with the importing folder
does not resolve to a file of the importing folder, and one render gets one
file for each package name. Rejected: owner aliases for every specifier, for
targets inside the package, or for keys that the importing graph also has,
which can give one package two files in one render, the aliases of the
importing graph alone, the tsconfig `paths` of the package, the aliases of the
owner's app setup, the build file of the package, and the whole setup of the
owner, whose plugins can conflict with the importing setup.

## One Entry For Each Value

A registered value is a definition that Mokly registers, or the `component`
of a stories meta. Each copy of a registered value, in each graph that loads
its module, matches the same catalogue entry. A value matches its entry by a
key: a declaring module, an export name, and a member path.

- The declaring module is the module whose own code binds the export. A file
  that only re-exports the value is not its declaring module. The defining
  module of a definition is the module whose code creates the definition.
- A file that Vite evaluates with a query, such as `?compact`, is another
  module than the same file without the query. Each such variant is its own
  declaring and defining module, so its values have their own keys. Its
  definitions keep the file as their source path, and the
  [module graph](./mokly-vite-adapter.md#module-graph) counts the file.
- The member path lists the own data properties that lead from the export to
  the value, at most three, such as `Close` for `Icons.Close`, or
  `meta.input.component` for the CSF Factories story `Primary`. Mokly reads
  no getter to find it.
- A value can have several keys, for example when two declaring modules
  export it. A copy matches its entry when any of its keys is also a key of
  the copy that Mokly registered. A copy of a definition also needs the same
  defining module as the registered copy, so the two files of a split stay
  two components, also when a third module exports both under one key.
- When the keys of a copy match several registered values, the copy takes the
  only one whose keys lead to no other value in the graph of the copy. When
  no value or more than one value passes this test, the copy takes the first
  match: a match of the value itself before a match of its inner `memo` or
  `forwardRef` type, then the first key in sorted order.

Each lookup that ties a value to its entry uses these keys: the `Component`
wrapper of a registered component, each definition reference in metadata or in a
link, at describe time and at render time, and the `component` of a stories
meta, also inside `memo` and `forwardRef`. A lookup reads the exports that the
graph of the copy has at the time of the lookup. So a key also counts when a
story loader first imports its declaring module, or when later code adds the own
data property that the key names. Each render uses the copy of its own graph, as
each Storybook does. The [style collection](./mokly-sidecar.md#style-collection)
of a render reads the style libraries of its own graph.

A value has no key when no export leads to it through own data properties,
for example a value from a cache or from a call at render time. Such a value
matches its entry only in the graph that registered it. Two files that one
import gives in two graphs are two modules, so their values are two
components with different keys.

Decision: the keys tie the copies of one value in every graph, so a wrapper,
a link, or a story component of another folder keeps its entry. Any key that
two copies share ties them, because a declaring module that only some graphs
load can come first in sorted order, and a match through only the first key
then fails. Rejected: a match by object, which fails across graphs, a match by
title, because two values can share a title, a key from the first module that
exports a value, because an import cycle then gives two keys, and an authoring
field for an explicit identity. Decision: a registered value whose keys lead
to no other value wins over the first match. The first match alone was
rejected, because one export can lead to another definition in each graph and
so tie a copy to the wrong entry. Decision: a member path has at most three
properties, which is the smallest depth that reaches the `component` of a meta
in every story form that Mokly reads. One or two properties were rejected,
because they miss the `component` of a CSF Factories meta.

## Splits Between Graphs

A split is one import request that resolves to different files in two
graphs. Two imports are one request when they have the same written specifier
and, for a relative specifier, importers in the same directory. A split gives
no warning. These errors can come from a split:

- The `Component` wrapper of a registered component fails as an
  [unexported component](./mokly-components.md#registry).
- A link to a definition fails with
  [`unknown-link-definition`](./mokly-entry-modules.md#diagnostics).

When one of these errors occurs, and an import request that reaches the file
of the failing value resolves in another graph to the file that declares the
registered definition, the message of the error also names both files and
both folders. The error keeps its code, and its message ends with this clause:

```text
; the import {specifier} gives {file} in the Storybook folder {folder} and {other file} in {other folder}
```

`{specifier}` is the JSON-quoted import specifier. `{file}` and `{folder}` are
the file and the Storybook folder of the graph of the failing value.
`{other file}` is the file that declares the registered definition, and
`{other folder}` is the Storybook folder of its graph. Each path is a
JSON-quoted repository-relative path. A use of a story component from the
other file gives no message, because two files are two components.

Decision: the existing errors name a split, and nothing new fails `--strict`.
Rejected: a warning for each split, which fires on normal per-folder aliases,
a warning only for a lookup that misses, a warning that `--strict` does not
count, and one resolution of a workspace package name for every graph,
because the stories of a folder then lose their own aliases.

## Limits

- A module that several graphs load compiles and runs once in each graph, at
  each compile. Its side effects on the whole process, such as a write to a
  global value, run once in each graph.
- The compiled recipe holds one copy of the code of such a module for each
  graph, under the
  [recipe size rule](./mokly-sidecar-recipes.md#compiled-recipe).
- A shared file that needs an alias that only the setup of another folder has
  fails in a graph without that alias, as it fails in the Storybook of the
  folder of that graph, except through the
  [owner aliases](#workspace-package-aliases) of its workspace package.
- The process shares one spy registry, under the
  [mock rules](./mokly-vite-adapter-storybook-mocks.md#mocks), and one active
  `beforeAll` setup, under the
  [story setup rules](./mokly-storybook-setup.md#setup-before-render). A story
  of another folder runs the cleanup of the active setup first, and then the
  `beforeAll` hook of its own preview.

## Related Docs

- [Vite adapter](./mokly-vite-adapter.md),
  [Vite adapter Storybook setup](./mokly-vite-adapter-storybook.md), and
  [Vite adapter inputs](./mokly-vite-adapter-inputs.md)
- [Storybook stories](./mokly-storybook.md) and
  [Storybook story setup](./mokly-storybook-setup.md)
- [Registered components](./mokly-components.md) and
  [entry modules](./mokly-entry-modules.md)
- [Comparison package selection](./mokly-comparison-packages.md)
- [Compiled recipes and release](./mokly-sidecar-recipes.md)
