# Vite Adapter Graph Splits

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

The files of a definition are each file that declares it, and the file that
defines it, which can be an imported helper. When one of these errors occurs,
and an import request that reaches a file of the failing value resolves in
another graph to a file of a registered definition, the message of the error
also names both files and both graphs. The error keeps its code, and its
message ends with this clause:

```text
; the import {specifier} gives {file} in the Storybook folder {folder} and {other file} in {other folder}
```

`{specifier}` is the JSON-quoted import specifier. `{file}` and `{folder}` are
the file and the Storybook folder of the graph of the failing value.
`{other file}` is the file of the registered definition, and `{other folder}`
is the Storybook folder of its graph. Each path is a JSON-quoted
repository-relative path. A use of a story component from the other file gives
no message, because two files are two components.

When several requests match, the clause names the first one in this order:

1. The files of the failing value: the declaring files in path order, then the
   defining file. A defining file that also declares the value comes first.
2. The other graphs, in the order of their first part in the configuration.
3. The registered definitions of that graph, in the order of their entry
   module paths and in export order within a module, each with its files in the
   order of the first rule.
4. The specifiers, in code unit order.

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
