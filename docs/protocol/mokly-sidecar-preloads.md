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
starts Node there with the value, which runs the modules one more time. It tries
up to four values when the file of an absolute path does not load, and a value a second
time when the trial with the module that tells the files fails. It then stops each
process that the modules started there. The value also stays when Node gives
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
module. So one digest of what these modules load is a part of every
[render input key](./mokly-watch.md#invalidation-through-the-render-graph) of
its side. A page then shows the value of its own side, also when only such a file
changed. The digest holds:

- each module of the value that is a file of the repository, in the order of the
  value, with its option, its path in the repository, and the query and the
  fragment of its address;
- the path and the bytes of each such file, and of each other file of the
  repository that the modules load or read when they start;
- the name and the version of each package that a module belongs to, or that the
  modules load, from the nearest `package.json` of the file;
- the option and the name of each module that a package holds. Of a path, the digest
  holds only the part below `node_modules`, because the two sides and two computers
  must agree.

To know the files, Mokly starts Node once more for each side with a program of its
own, before the first process of the side. This trial loads the modules with the
value of the side. A module of Mokly comes first there. It tells each
file that Node finds for an import, for a `require`, or for a hook or a loader of
the project, and each file that code opens through `node:fs` or
`process.loadEnvFile`, also in a thread. Of a link, it tells the link and its
target. The trial also counts what the modules load up to 200 ms after the start, and
it waits up to 5 seconds until each thread started. No
process that renders gets this module. For a base, this trial is also the one of the
section above. A file in the folder for temporary files does not count, because a tool
keeps its cache there.

A module can create a file that must not exist yet, such as a lock. The trial removes
such a file at its end, so that the process that renders can create it.

Mokly needs no trial when the value names only modules of packages and files outside
the repository. It then starts no process for the digest.

Git can ignore a file that the modules load, such as `.env`. No commit has
it. Its bytes of the working tree are then a part of the keys of both sides.

The keys of a side match no other run and no other side when Mokly does not know
each file. This is so in these cases:

- The trial fails, ends early, or gives no answer in 30 seconds.
- A file of the repository changes after a module read it in the trial.
- A module starts another Node process, a script, such as the one of a package manager,
  or a thread without these options. A command with the name `node` counts as Node, also
  when it leads to the program of a version manager.
- A base loads the working file for an absolute path, because its own file does not
  load.

Changes then renders each page on both sides and compares them.

A module can load a file later, such as in a timer or in a function that a page
calls. The sidecar gives each file that Node loads after its start in the
[`repositoryLoads`](./mokly-sidecar-render-records.md#results) of each later render.
A base then takes the render of the head only when it has the same file, and no
later run takes it. From the start of Vite on, the adapter has
[its own rule](./mokly-vite-adapter-installed-packages.md#loads-during-a-render) for
these loads.

Node loads each file once in a process. So Serve shows an edit of such a file after
a restart. Mokly reads the files before and after each start of a process. After an
edit, the keys of this run match no other run and no other side, because a render can
hold the value from before or after the edit. A side whose keys are older than the
edit then keeps no render for another side or a later run, and takes none.

Mokly does not see these inputs: a file that code reads through `node:fs`, or that a
thread loads, after the start, a list of the files of a folder, a test of whether a
file exists, a program other than Node that a module starts, and a file of the
repository that a tool loads when the value names only tools. A change in a package without a new version, or in a file outside the
repository, moves no key too.

Decision: one trial tells the files. Rejected: to record the files in each
process, because this needs one more module in every process of the project. Rejected:
to follow the imports in the source text, because this misses a computed name and the
answer of a hook. Rejected: to render each page on both sides, because Changes then
takes up to two times as long in each such project.

Decision: the version stands for an installed package. Rejected: the bytes of the
file that the value names, because the first file of a tool often stays the same in
an upgrade. Rejected: the lock file, because each change of a package then renders
every page again.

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
