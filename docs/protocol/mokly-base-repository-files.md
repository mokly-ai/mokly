# Repository Files That Node Loads On A Base

Status: Serve does not see each change of the ignore rules yet. It misses a new `.gitignore` in a folder without one, the ignore file of the user, and `info/exclude` in a linked worktree. A build does not stop when such a file appears while it runs. The ignore rules item (`plans/follow-ups/postcss-base-misses-a-new-gitignore-in-serve.md`) decides how the base learns of them.

This page defines which repository files Node loads for the base
[side](./mokly-comparison.md#sides) of a comparison. The base reads its sources
from an extraction of the base commit, and it can use the packages that the
working tree installed. Such a package can load a file of the repository, for
example through the link of a workspace package. The rule is the same in both
processes that load such modules:

- a process of the [`postcss` module](./mokly-imported-styles-postcss.md#repository-files-that-node-loads-on-a-base)
- a process of the [Vite adapter](./mokly-vite-adapter-installed-packages.md),
  for the setup, the pages, and the renders

The head uses Node alone.

## Requests

The repository mapping applies to each `import`, `import()`, `require`, and
`require.resolve` of an installed package, and of a repository file that Node
loads. This covers a computed name too. A package import of a file in the base
sources uses the selected installation. The `exports` and `main` of a workspace
package on the base select its file, also when a `#` name of a manifest stands for
the package. In the Vite adapter, a file that a module hook of a config or a plugin
gives for a name follows the same order. A load hook of the project still gets the
address that the hook gave.

## Order

Node gives a file of the working tree, and the base loads the first of these:

1. The ignored build of an unchanged workspace package, when a package name
   reaches it and the base lacks it. The package is unchanged when the working
   tree holds equal bytes for each file of the package folder in the base. The
   workspace packages that its manifest names must be unchanged too, because a
   build can hold their code.
2. The base file with the same path, or the source of the build under the
   [source rule](./mokly-comparison-packages.md#workspace-package-sources). A
   TypeScript source can name the JavaScript file beside it, as in a
   [path request](./mokly-imported-styles-postcss.md#path-requests-of-synchronous-requires).
3. The file of the working tree that code in this process wrote with `node:fs`.
   An installed package can write a module and then load it. A file that another
   process or native code wrote is no such file.
4. The file of the working tree that Git ignores, or that only a nested
   checkout or a submodule has. No commit of the repository has it. For a build
   that a package name reaches, only its own package must be unchanged.

Otherwise, the load fails with Node's code for a missing module, so a package
can handle an optional file. So does a file that only the head commit has, or
that is new and not ignored, also when an unchanged build asks for it. For a
changed package without a build, the message names the package, the first changed
file, and `moduleResolution.sourcePackages`. Node loads no `.tsx` or `.jsx` file.

## Evidence

The files that decide are the loaded file, the compared files, and the ignore
files. They are inputs of the base, also when the base refuses the load and the
package handles the error. An edit during the build stops the build. In Serve, an
edit ends the use of the file at the next comparison. Only the base reads some of
these files, and such a read adds no [watch input](./mokly-watch.md#watch-inputs).
Node keeps each module that it loaded, so one process never answers from two
states of these files.

## Limits

- A package that reads an ignored file with `node:fs` finds no file in the base.
- A tool that finds a build itself and loads it by its path gets it also from a
  changed package.
- A package with a new file and no other change counts as unchanged. A build that
  collects files by a pattern can hold that file.
- A repository link gives its target of the working tree.
- Serve does not see a forced `git add` of an ignored file.

Decision: an unchanged package keeps the build of the head, so a source that only
a bundler can read does not stop Changes. Rejected: the build of a changed
package, which hides the change. Rejected: no ignored file at all on the base,
because a project then loses Changes without a wrong file.
