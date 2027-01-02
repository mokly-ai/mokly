# Installed Packages Under The Vite Adapter

Status: A setup that loads TypeScript with the `tsImport` function of `tsx` can still fail on the base, because it finds no repository package or misses an export name, until the `tsImport` item (`plans/follow-ups/vite-base-tsimport-loses-packages-and-names.md`) gives the base both.

This page continues the [Vite adapter contract](./mokly-vite-adapter.md). It
defines which repository files an installed package gets on each
[comparison side](./mokly-comparison.md#sides), and which React it gets.

## Repository Files Of The Base

Under the Vite adapter, Node loads each
[external dependency](./mokly-vite-adapter.md#module-graph) and its imports.
On the base, the [rule for repository files](./mokly-base-repository-files.md)
gives the files of these imports, also when the Vite setup loads the package
first. So the base also loads a PostCSS plugin that the config names as text,
which Vite looks up with `require.resolve`. These rules apply too:

- A package import of a file in the base sources uses a result inside these
  sources first. Otherwise, it starts at the matching folder of the selected
  installation. The base manifest gives the target of a `#` import.
- When the base loads the source of a build that it lacks, Node loads the source
  as it is. A `.tsx` or `.jsx` source, or a TypeScript source in a Node release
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
- Before Node 24.15, a `require.resolve` of an installed package gives the path of
  the working tree when the base has no file at that path, also for a changed
  package. Later releases follow the rule.

## React In A Package Of The Setup

An installed package gets the [selected
React](./mokly-vite-adapter.md#evaluation-and-one-react-runtime), also when the
setup loads the package too. Node keeps each module for the life of its process,
and a setup loads its own packages before its alias is known. So when a page
reaches a package that the setup loaded with another React, also through a
package between them, the sidecar asks for a fresh process. That process
evaluates the compiled pages and loads no setup. A page that reaches no such
package needs no fresh process.

A module of a package can also ask for the path of React, with `require.resolve`
or `import.meta.resolve`, and then load that path or another file in its folder.
This counts as an import of React. A module that only asks for the path, or that
reads the `package.json` of React by its path, needs no fresh process. A path that
the module got in another way, such as from another module, counts for nothing.

Decision: only a page that needs the process pays for it. Rejected: a second
process for each build, and a fresh process for each such setup, because Serve
would then start one after each edit.

## Key Inputs

The bytes of the repository files that Node selects during evaluation, for a load
or for a `require.resolve`, are inputs of the base [document keys](./mokly-shell-delivery.md#document-keys) that hold
their installed module. The files are no imports of the module graph, so a
stylesheet among them links to no document. The head keys do not hold them, and
the comparison renders both sides of such a document.

Only a file that the base commit has, and a file of the working tree that
[decides a load](./mokly-base-repository-files.md#evidence), is such an input. A
module can write a file while it runs, and find it with `require.resolve`. That
file is an output, and its bytes can differ in each run.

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
Then the base also renders the item itself. When that render throws an error, or
when it gives a failed story, the base takes the head render. It does not do so
when the base got other bytes, or an error, in place of a file that the head
loaded. That failure is a result of the base. The rule is the same for an entry
of each kind, for a component inside a screen, and for a base that a new process
cannot evaluate again.

The record holds no failed lookup. So a file that only the base has, and for
which the head render looked without success, causes no base render.

Decision: a changed file makes each failure of a base render a result of the base,
also when another cause made the render fail. Nothing proves that the file had no
effect. Rejected: the head render in its place, because Changes then shows
"unmodified" for an item that had no base render.

Decision: the render gives the files, and a second render happens only when a
file differs. Rejected: a base render of each page that reaches a package whose
manifest names a repository package, because each such page then renders twice
without a change, and a manifest can leave the package out. Rejected: a search
of the installed source for `require` calls, because it misses a computed name.
