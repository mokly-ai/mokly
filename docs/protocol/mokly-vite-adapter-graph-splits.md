# Vite Adapter Graph Splits

Status: A part without a Storybook folder does not have the graph of its own app setup yet, so the clause names only Storybook folders. [Milestone 10 of the configuration parts plan](../../plans/config-parts.md#milestone-10-each-parts-own-vite-setup) gives each such part its app setup and names that setup in the clause. The split clause is missing when the failing value or the registered definition has more than one declaring file, or when an imported helper creates the definition in a module that both graphs share. The [split clause item](../../plans/follow-ups/vite-split-clause-declaring-files.md) searches every declaring file and the defining module.

This page continues the
[Vite adapter folder graph rules](./mokly-vite-adapter-folder-graphs.md).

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
both graphs. The error keeps its code, and its message ends with this clause:

```text
; the import {specifier} gives {file} in the Storybook folder {folder} and {other file} in {other folder}
```

`{specifier}` is the JSON-quoted import specifier. `{file}` and `{folder}` are
the file and the Storybook folder of the graph of the failing value.
`{other file}` is the file that declares the registered definition, and
`{other folder}` is the Storybook folder of its graph. Each path is a
JSON-quoted repository-relative path. A use of a story component from the
other file gives no message, because two files are two components.

The clause names the graph of the
[app setup](./mokly-vite-adapter-setups.md#the-setup-of-each-part) of a part
without a Storybook folder as `the Vite setup of {base folder}`, in place of
`the Storybook folder {folder}` for the graph of the failing value, and in
place of `{other folder}` for the other graph. `{base folder}` is the
JSON-quoted repository-relative base folder of that part. Decision: the clause
names such a graph by its base folder, because the clause names both graphs,
and an app setup has no Storybook folder.

Decision: the existing errors name a split, and nothing new fails `--strict`.
Rejected: a warning for each split, which fires on normal per-folder aliases,
a warning only for a lookup that misses, a warning that `--strict` does not
count, and one resolution of a workspace package name for every graph,
because the stories of a folder then lose their own aliases.
