# Modules Of NODE_OPTIONS

This page continues the
[source worker environment](./mokly-sidecar-modules.md#source-root-workers).
It defines which files a process of the base loads for the modules that the
project names in `NODE_OPTIONS`, when such a file renders a page again, and
where the output of these modules goes. The
[comparison sides](./mokly-comparison.md#sides) define the base.

## Files Of A Base

Node looks up the module of `--import`, `--require`, `-r`, `--loader`, and
`--experimental-loader` from the folder in which a process starts, before any
code of Mokly runs. A process of the working tree starts in the repository, and
its `NODE_OPTIONS` never changes. A process of the base starts in the base
sources, which have no installed packages. There, each name keeps its text when
Node can load every module, also through a module hook of the project. Only an
absolute path, or an address with a scheme, of a repository file changes then,
because Node finds the working file for it. Otherwise Mokly changes the
`NODE_OPTIONS` of this process as follows:

- A name that Node finds in the base sources stays, such as `./hooks.mjs` or a
  package that the commit holds. Node then loads the file of the base.
- Another package name, and a relative path to a file outside the repository or
  below `node_modules`, get the file that Node finds from the working repository.
  The `--conditions` and the link and `require` options of the project count.
  This is the file of the working installation, also when the base has an
  installation of its own.
- Each other name of a repository file, such as the name of a workspace package or
  an absolute path, gets the file with the same path in the base sources. The
  query of its address stays.
- When the base commit lacks this repository file, the base loads the file of the
  working tree if Git ignores it. Otherwise the change added the file, and the
  base loads nothing for the name.
- A builtin module, and an absolute path of a file that is not in the repository or
  that belongs to a package, stay. The files `.pnp.*` with which Yarn finds the
  packages count as a part of the installation.
- A name that gives no file stays. Node then ends the base process with its own
  error, and Changes is unavailable.

A file of the base that Node loads for such a name can import a package. Node then
finds no package in the base sources, so Mokly loads a module of its own first. This
module finds the package in the working installation. For a workspace package, it
gives the file that the `package.json` of the base names. It serves only the modules
of `NODE_OPTIONS`, the files of the base that these load, and the loaders that they
register with `module.register`. Each process that a base process starts with this
`NODE_OPTIONS` gets it too, because a `--disable-warning` option of the value names
the two source folders for it. No warning has this name, so the option changes nothing
else. No process of the working tree gets it. When the base cannot load its own file
for an absolute path in this way, this path stays, and the other rules still apply.

Mokly reads the quotes and the backslashes of the value as Node does, and every
other option keeps its text. A configuration of the base that reads
`process.env.NODE_OPTIONS`, and each process that it starts, get the changed
value. A package manager gets no `NODE_OPTIONS`, as
[base install processes](./mokly-base-install-processes.md#environment) says.

Decision: Mokly gives the address of each module. Rejected: a base process that
starts in the working repository, because a configuration that reads
`process.cwd()` would get the working tree. Rejected: a link to the installed
packages beside the base sources, because a workspace package then leads to the
working tree. Rejected: no preloads in a base process, because a configuration
can need them, for example to load TypeScript.

Decision: a value that works in the base sources stays. To know this, Mokly
starts Node there with the value, which runs the modules one more time. It does so
up to three times when the file of an absolute path does not load. It then stops this process
and each process that the modules started there. The value also stays when Node gives
no answer in 30 seconds.
Rejected: to change each name that Node alone does not find, because a hook of
an earlier module can answer it with another file.

Decision: the base loads its own file for an absolute path. Scripts write
`--import=$PWD/hooks.mjs` for the same file as `--import=./hooks.mjs`. Rejected: the
working file, because an edit of it then does not show in Changes.

Decision: the base loads nothing for a file that the change added. Rejected: the
working file, because the base then renders with a file that its commit does not
have.

Decision: the working installation gives the packages. Rejected: the
installation of the base, because the command of the working tree names these
modules, and a base installation can lack them or their install scripts.

## Render Keys

A page can show a value that one of these modules sets, and no import names the
module. So one digest of the files of the repository among these modules is a part
of every [render input key](./mokly-watch.md#invalidation-through-the-render-graph)
of its side. It holds these files in the order of the value, each with its option,
its path in the repository, the query and the fragment of its address, and its
bytes. A page then shows the value of its own side, also when only such a file, its
name, or the order changed. The digest does not hold the files that these files
import.

Node loads each file once in a process. So Serve shows an edit of such a file after
a restart. Mokly reads the files before it starts the first process of a side.
After an edit, the keys of this run match no other run and no other side, because a
render can hold the value from before or after the edit. This is also true when
Mokly gets no answer about the files from Node, and for a base that loads the working
file for an absolute path, because its own file does not load.

A module of a package, or outside the repository, moves no key, because both
sides load the same file. Serve can thus show a stored render of an earlier
version of such a tool. Mokly knows the name of an installed package, and a path
outside the repository or below `node_modules`, and then starts no process to find
the file. The package map of Yarn is a part of the installation too.

Decision: the keys hold the files that the value names. Rejected: to record each
file that Node loads before Mokly, because this needs one more module in every
process of the project. Rejected: to render each page on both sides, because
Changes then takes up to two times as long in each such project.

## Output

Such a module can write to the standard output at any time and from any thread, as
a logger does. So the sidecar writes the record separator, the character U+001E,
before each [frame](./mokly-sidecar.md#transport). JSON holds this character only
in its escaped form. Mokly shows all text outside the frames in the same way as the
standard error of the sidecar. A broken frame still stops the command, also when
another text got into a frame that the sidecar was still writing.

The `marks` field of `hello` asks for the marks. A sidecar of another version can
ignore the field, and then it answers `hello` without a mark. Mokly accepts this one
answer, so that the command ends with the
[version error](./mokly-sidecar.md#lifecycle). This occurs when an upgrade replaces
the package while Serve runs.

Decision: each frame has a mark. Rejected: one line that starts the frames,
because a logger also writes after the start, and a thread of the sidecar loads
the modules again. Rejected: to skip each line that holds no frame, because a
broken frame then disappears without an error. Rejected: a pipe of its own for the
frames, because Windows needs another way to give it to the process.
