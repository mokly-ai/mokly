# Modules Of NODE_OPTIONS In A Base

This page continues the
[source worker environment](./mokly-sidecar-modules.md#source-root-workers).
It defines which files a process of the base loads for the modules that the
project names in `NODE_OPTIONS`. The
[comparison sides](./mokly-comparison.md#sides) define the base.

Node looks up the module of `--import`, `--require`, `-r`, `--loader`, and
`--experimental-loader` from the folder in which a process starts, before any
code of Mokly runs. A process of the working tree starts in the repository, and
its `NODE_OPTIONS` never changes. A process of the base starts in the base
sources, which have no installed packages. When Node can load each module there,
also through a module hook of the project, the value stays. Otherwise Mokly puts
the address of the file in the place of each name, in the `NODE_OPTIONS` of this
process only:

- A name that Node finds in the base sources stays, such as `./hooks.mjs` or a
  package that the commit holds. Node then loads the file of the base.
- Another package name, and a relative path to a file outside the repository or
  below `node_modules`, get the file that Node finds from the working repository.
  The `--conditions` and the link and `require` options of the project count.
  This is the file of the working installation, also when the base has an
  installation of its own.
- A name of a repository file, such as the name of a workspace package, gets the
  file with the same path in the base sources. The query of its address stays.
- A builtin module, an absolute path, and an address with a scheme stay. So a
  process of the base loads the working file of an absolute path.
- A name that gives no such file stays. Node then ends the base process with its
  own error, and Changes is unavailable.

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
starts Node there once with the value, which runs the modules one more time. It
then stops this process and each process that the modules started there. The value
also stays when Node gives no answer in 30 seconds.
Rejected: to change each name that Node alone does not find, because a hook of
an earlier module can answer it with another file.

Decision: the working installation gives the packages. Rejected: the
installation of the base, because the command of the working tree names these
modules, and a base installation can lack them or their install scripts.
