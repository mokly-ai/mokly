# Installed Packages Under The Vite Adapter

Status: A repository file that an installed package first loads during a render is not yet an input of the base key, so an equal key can still reuse the head document. See the late load follow-up (`plans/follow-ups/vite-late-repository-loads-reuse-head-document.md`).

This page continues the [Vite adapter contract](./mokly-vite-adapter.md). It
defines which repository files an installed package gets on each
[comparison side](./mokly-comparison.md#sides).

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
- The base never loads the file of the working tree in place of a missing one.
- Before Node 24.15, a `require.resolve` of an installed package still gives the
  path of the working tree when the base has no file at that path. Later releases
  fail the lookup.

## Key Inputs

The bytes of the repository files that Node selects during evaluation are inputs
of the base [document keys](./mokly-shell-delivery.md#document-keys) that hold
their installed module. The files are no imports of the module graph, so a
stylesheet among them links to no document. The head keys do not hold them, and
the comparison renders both sides of such a document.

Before Node 24.15, a base file that `require.resolve` finds for another base file
is an input only when Node also loads it. A module can create and remove such a
file while it runs.
