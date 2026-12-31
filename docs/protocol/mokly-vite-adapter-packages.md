# Vite Adapter Packages

This page continues the [Vite adapter inputs](./mokly-vite-adapter-inputs.md).
It defines how Mokly sees a change of the packages that Node loads for a Vite
compile.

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
`main.*`](./mokly-storybook-main.md#files-that-a-load-changes): it starts the
next rebuild, and it starts none after ten rebuilds in a row that each changed
the file. An install changes a state file only a few times, so it does not reach
this limit.

## Related Docs

- [Vite adapter](./mokly-vite-adapter.md)
- [Watched catalogue development](./mokly-watch.md)
