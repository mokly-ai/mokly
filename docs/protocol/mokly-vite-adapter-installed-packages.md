# Installed Packages Under The Vite Adapter

Status: A setup that loads TypeScript with the `tsImport` function of `tsx` can still fail on the base, because it finds no repository package or misses an export name, until the `tsImport` item (`plans/follow-ups/vite-base-tsimport-loses-packages-and-names.md`) gives the base both.

This page continues the [Vite adapter contract](./mokly-vite-adapter.md). It
defines which repository files an installed package gets on each
[comparison side](./mokly-comparison.md#sides), and which React it gets.

## Repository Files Of The Base

Under the Vite adapter, Node loads each
[external dependency](./mokly-vite-adapter.md#module-graph) and its imports.
On the base, the repository mapping also applies to these imports. When Node
selects a file of another repository root, it loads the file with the same
relative path in the base sources. This covers `import`, `import()`, `require`,
`require.resolve`, and a computed name, also when the Vite setup loads the
package first. So the base also loads a PostCSS plugin that the config names as
text, which Vite looks up with `require.resolve`.

- A package import of a file in the base sources uses a result inside these
  sources first. Otherwise, it starts at the matching folder of the selected
  installation. The base manifest gives the target of a `#` import.
- [Step 4 of the source rule](./mokly-comparison-packages.md#workspace-package-sources)
  gives the file. When the base lacks the build, Node loads the source as it
  is. A `.tsx` or `.jsx` source, or a TypeScript source in a Node release
  without type stripping, fails with
  `module {path} has no build in this side, and Node cannot load its source {source}`.
  A source that the project loads with the `require` of `tsx` does not fail,
  because `tsx` compiles it.
- A package that no installation has keeps the error of Node.
- A `require.resolve` with `paths` searches the folders of the caller in their
  order, as [on the head](./mokly-vite-adapter-setups.md#folders-that-a-setup-searches).
  For a folder of the base sources, the matching folder of the selected
  installation counts too. It comes after the base sources themselves, and before
  the next folder of the caller.
- The base never loads the file of the working tree in place of a missing one.
  The one exception is a file that code in the process of the base wrote with
  `node:fs`. An installed package can write a module into the working tree and
  then load it, and no commit has that module. A build that another process
  writes, such as a compiler in watch mode, stays missing, also when it is newer
  than the package that loads it. So does a file that a child process or native
  code wrote.
- Before Node 24.15, a `require.resolve` of an installed package still gives the
  path of the working tree when the base has no file at that path. Later releases
  fail the lookup.

## React In A Package Of The Setup

An installed package gets the [selected
React](./mokly-vite-adapter.md#evaluation-and-one-react-runtime), also when the
setup loads the package too. Node keeps each module for the life of its process,
and a setup loads its own packages before its alias is known. So when a page
reaches a package that the setup loaded with another React, also through a
package between them, the sidecar asks for a fresh process. That process
evaluates the compiled pages and loads no setup. A page that reaches no such
package needs no fresh process.

A package can also ask for the path of React, with `require.resolve` or
`import.meta.resolve`, and then load that path or another file of the same React.
This counts as an import of React. A package that only asks for the path, or that
reads the `package.json` of React, needs no fresh process. A path that a package
finds in another way, such as `__dirname + "/../react"`, keeps its React also in
a fresh process, so it asks for none.

Decision: only a page that needs the process pays for it. Rejected: a second
process for each build, and a fresh process for each such setup, because Serve
would then start one after each edit.

## Key Inputs

The bytes of the repository files that Node selects during evaluation, for a load
or for a `require.resolve`, are inputs of the base [document keys](./mokly-shell-delivery.md#document-keys) that hold
their installed module. The files are no imports of the module graph, so a
stylesheet among them links to no document. The head keys do not hold them, and
the comparison renders both sides of such a document.

Only a file that the base commit has is such an input. A module can write a file
while it runs, and find it with `require.resolve`. That file is an output, and its
bytes can differ in each run.

## Loads During A Render

A `require` or an `import()` inside a function can run first while a page
renders. The document keys exist before that render, so they cannot hold the
file. Instead, each render gives the repository files that Node loaded for its
modules, with the digests of the bytes that Node loaded. It also gives the
nearest `package.json` of each file, because it can select another file. A path
that Node reports for a `require.resolve` counts too, because the module can
read that file itself. When Node loads a module again after a failure and its
bytes differ, the digest is empty, and no base file equals it. Node loads a
file once in a process, so the record also holds the files that the
setup or an earlier render loaded for the same modules. A `createRequire` can
name the path of another file in place of its caller. When Node did not load
that file, and it is no module of the graph, the loads count for each render.

Under an equal key, the base takes a head render only when the base sources
hold the same bytes for each of these files. Otherwise, the base renders the
item itself, and it keeps this render for its own reads. Another base never
takes it, also under an equal key.

The base sources can lack such a file, for example a build that Git ignores.
Then the base also renders the item itself. When that render fails, or when it
gives a failed story, the base takes the head render.

The record holds no failed lookup. So a file that only the base has, and for
which the head render looked without success, causes no base render.

Decision: the render gives the files, and a second render happens only when a
file differs. Rejected: a base render of each page that reaches a package whose
manifest names a repository package, because each such page then renders twice
without a change, and a manifest can leave the package out. Rejected: a search
of the installed source for `require` calls, because it misses a computed name.
