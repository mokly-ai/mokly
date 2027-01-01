# Vite Adapter Packages

This page continues the [Vite adapter inputs](./mokly-vite-adapter-inputs.md).
It defines which copy of an installed package a Vite compile uses, and how Mokly
sees a change of the packages.

## The Copy That A Lookup Selects

Vite looks for a package from the folder of the importer. It looks from its root
first in two cases, and from the folder of the importer only when the root gives
nothing:

- the setup names the package in `resolve.dedupe`;
- the importer does not exist, such as the one that Tailwind names for the
  packages of `@plugin`, `@config`, and `@import`.

Exception: Vite gives Node the file of a deduped package only from its root.

A base has no installation of its own, so its lookups use the same folders in
its [selected installation](./mokly-comparison-packages.md). A lookup that
starts at the Vite root starts there at the same folder of that installation. So
when both sides have the same installation, they take the same copy of each
package.

A file can import its own package by name, also when the Vite root has a package
of that name. Both sides take the installed package when these conditions hold:

- the search from the Vite root finds only installed packages, and no link to a
  repository folder;
- the repository of the selected installation has the package in the same folder
  as the base;
- none of the installed packages has both the `name` and the `version` that the
  package has on the base or in that repository;
- the installed package can supply the import with a file of an installation.

Otherwise the base keeps its own file, because a link or an installed copy can
hold the files of the head. It also keeps a file that a plugin or an alias
chooses instead of the one that Vite finds.

Decision: one search order gives the copy that a lookup selects and the inputs
that it records, on both sides. Rejected: an order of its own for the inputs,
because Changes then shows a page as changed, or finds no React, when only the
two orders differ.

## Nearer Copies Of A Package

A package can have a copy in more than one folder of the search. When a nearer
copy does not have the imported file, Vite takes the file of a farther copy. In
one copy, more than one file can also supply the import. For example, `ui/dir`
takes `dir.js` before `dir/index.js`. So these files are inputs of each package
import, present or absent:

- the `package.json` of the package in each nearer `node_modules` folder of the
  search;
- in each copy that is nearer than the selected one, each absent file that can
  supply the import;
- in the selected copy, each absent file that Vite tries before the selected
  file. When a package imports itself through its `exports`, the selected copy is
  the package itself.

So when a build of a workspace package deletes and writes a file, Serve comes
back to that package. Serve also follows a new file that wins in the same copy.
Both hold for a file that appears while a build runs.
When the imported file goes, the next build takes the file that the first build
of a new Serve takes, or fails with the same error when no file is left.

## State Files Of The Installation

Vite gives an installed package to Node. The module graph holds only the file
that the source imports, and Node loads the other files of the package and its
dependencies itself. So the files that a package manager writes at the end of
an install stand for all installed packages. They are inputs of each Vite
compile, present or absent. For each selected dependency root, these files are:

| Package manager | State file                                                      |
| --------------- | --------------------------------------------------------------- |
| npm             | `.package-lock.json`                                            |
| pnpm            | `lock.yaml` in the virtual store that `.modules.yaml` names     |
| Yarn Classic    | `.yarn-integrity`                                               |
| Yarn Berry      | `.yarn-state.yml`, and `.yarn/install-state.gz` beside the root |

Yarn Berry writes the first of its two files before it runs the install scripts,
and the second one again after the last script. With `nodeLinker: pnpm`, it
writes only the second one.

A state file has its state from the start of the request, before the request
loads a package. When an install ends during the request, the file has another
state then, and Serve builds again. The request does not fail.

A changed state file has these effects in Serve:

- A rebuild starts, and a new sidecar process loads the setup and the packages.
  A failed rebuild has the same files as [repairs](./mokly-watch-runtime.md#rebuilds).
- When the file says something else about the installation, each document that
  the setups compile gets a new [key](./mokly-shell-delivery.md#document-keys)
  and renders again. An install that changes no package moves no key.

Two of the files also depend on the folder of the checkout. npm writes the name
of the folder for a project without a name, and Yarn Berry writes a digest with
the folder for each install script. The keys ignore these two parts.

Decision: the state files stand for the packages. Rejected: a record of each
file that Node loads, because each edit of a page then checks each of these
files, and a key exists before a render loads its last file.

## Changes Without A State File

Mokly does not see these changes until Serve restarts:

- an install with a package manager that writes none of these files, such as Bun;
- the end of an install script of Yarn Berry when the project sets another
  `installStatePath`, and each install when it also sets `nodeLinker: pnpm`;
- an edit by hand of a file inside an installed package that the source does
  not import itself;
- a change in a `node_modules` folder that is no selected dependency root, such
  as a committed folder below the root;
- with Yarn Berry, the end of an install script that writes other code only
  because a dependency of its package changed, when Serve rendered the page while
  the script ran.

A state file outside the source root and the selected dependency roots is no
input. Vite cannot load a package from there.

## A Plugin That Writes A State File

A plugin or a config of the project can write a state file in each request.
Serve treats such a write like a [write of a load of
`main.*`](./mokly-storybook-main.md#files-that-a-load-changes), with the same
limit. An install changes a state file only a few times, so it does not reach
this limit.

## Related Docs

- [Vite adapter](./mokly-vite-adapter.md)
- [Watched catalogue development](./mokly-watch.md)
