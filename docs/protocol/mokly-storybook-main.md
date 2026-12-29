# Storybook Main Files

Status: Mokly does not read a `stories` function in `main.*` or the `stories` entries that Storybook presets add yet. The Storybook stories function item (`plans/follow-ups/storybook-stories-function-not-read.md`) adds both. Mokly's tests cover only Storybook 10.6.2, the floor of the Storybook range that a failure message names, and no newer Storybook 10 release. The version range item (`plans/follow-ups/vite-version-range-ci.md`) decides how CI tests the newest release of the range. When Mokly reads `main.*` only for the Storybook links, a symbolic link to itself in a `main.*` folder can still stop the build. The unresolvable link item (`plans/follow-ups/unresolvable-main-link-not-watched.md`) decides how Mokly handles such a link.

This page continues the [Storybook stories contract](./mokly-storybook.md). It
defines each read of the `main.*` file of a
[Storybook folder](./mokly-storybook.md#storybook-folders). It says when each
read runs, what a failure gives, and which edits load the file again.

## The Main File

Mokly finds the `main.*` file of a Storybook folder as Storybook does. It reads
the file with Storybook's own loader from the project's installed `storybook`
package. Mokly reads two fields of it: `stories` and `framework`.

As in Storybook, `main.*` can be a folder with an entry file, such as
`main.js/index.js` or the file that `main` in the `package.json` of the folder
names. Mokly does not run a `main.*` file, or such an entry file, that resolves
outside the source root.

The imports of `main.*` resolve as Node resolves them, from the side's
selected installation with its repository mapping. Mokly's aliases,
conditions, main fields, extensions, and loaders do not apply. Storybook's
loader applies none of these settings, so both compilers select the same
stories as the project's own Storybook.

Under the [Vite adapter](./mokly-vite-adapter.md), Mokly also loads `main.*`
with Storybook's preset loader, to build the
[Storybook setup](./mokly-vite-adapter-storybook.md#storybooks-merged-setup) of
the folder. That setup compiles JavaScript and transforms stylesheets.

## Reads Before Discovery

A root without `dir` reads the `main.*` of its part's Storybook folder before
discovery. The root takes its directories from `stories`, under the
[roots from `main.*` rules](./mokly-root-discovery.md#roots-from-main).

For a part with [`url`](./mokly-storybook-links.md#the-storybook-url), the
`stories` entries of `main.*` give the titles of the
[Storybook ids](./mokly-storybook-links.md#storybook-ids) of its stories. A
part with `url` whose roots all have `dir` also reads `main.*` before
discovery, for these titles. This read is a link-only read. Other parts read
no `main.*` before discovery. Decision: Mokly reads `main.*` for Storybook ids
only for a part with `url`, because a part without `url` needs no Storybook
id.

Mokly reads each Storybook folder at most once before discovery, also when
several parts name it. A read before discovery takes only `stories`, so it does
not read `framework`.

On the base side, a read before discovery runs the base commit's own `main.*`
from the [extracted base sources](./mokly-base-preparation.md#sources). It
uses the dependencies that the
[dependency tiers](./mokly-comparison-packages.md#javascript-package-selection)
select for the base. So the base extraction and any base install run before
base discovery. The
[dependency usage rules](./mokly-base-dependencies.md#installation-and-bundle-settings)
say which reads of `main.*` on the head side take part in that selection.

Decision: Mokly runs `main.*` in Node before discovery only for a
configuration that opts in, with a root without `dir` or a part with `url`.
Mokly then reads every form of `stories`. Only the projects that ask for
`main.*` pay for Node and an early base install. Keeping `dir` required,
parsing `main.*` without running it, and `mokly init --storybook` were
rejected. Reading the titles after discovery, so that a part whose roots have
`dir` stays free of Node, was rejected, because it needs a new preparation
stage.

## The Framework Lookup

`@storybook/react` resolves from the configuration directory first. When it
does not resolve there, it resolves through the framework package that
`main.*` of the story's Storybook folder names. Decision: projects that install
only a framework package, such as `@storybook/react-vite`, work without a
direct `@storybook/react` dependency. A required direct dependency was
rejected.

Only a compile reads `main.*` for this lookup, and only when the configuration
directory does not resolve `@storybook/react`. This read takes no `stories`.
`main.*` can name the framework package by its name or by the absolute path of
its directory. The `bundle` result reports the dependency directories that
this read used in its
[`unmappedDependencyDirectories`](./mokly-sidecar-modules.md#source-and-dependency-files).

A compile reads each `main.*` at most once, also when the Vite setup reloads.
A reuse check and a
[Vite stylesheet transform](./mokly-vite-adapter-styles.md#stylesheet-transforms)
do not read it for this lookup.

## Failures

When the read of a root without `dir` finds no `main.*`, fails to load it, or
gets no `stories` list, the configuration fails with `config-invalid`. The
message names the `main.*` file, repository-relative, and the reason. This
rule applies also when a part with `url` reads the same folder. When the
failure stops a rebuild in Serve, Serve
[watches the inputs](./mokly-watch-runtime.md#rebuilds) of the read.

A link-only read falls back when one of these failures occurs:

- Mokly finds no `main.*`, or it cannot read `main.*`.
- Storybook's loader fails on `main.*`, or Mokly finds no installed
  `storybook` package.
- `main.*` gives invalid `stories`.

The fallback supplies no matching `stories` entry. The ids of the stories
files of the part then follow the
[Storybook id rules](./mokly-storybook-links.md#storybook-ids).
Mokly gives no error and no warning for a fallback. Each other failure of a
link-only read, such as a timeout or a crash of the sidecar, fails under the
[fail-closed rules](./mokly-sidecar.md#fail-closed-rules) of the sidecar.
Decision: a fallback fails nothing. Failing the configuration was rejected,
because a broken `main.*` would then stop a build that can render its stories,
only for the links.

When Storybook's loader fails on a `main.*` file during `bundle`, `bundle`
fails with `bundle-failed`. Its message names the file, the installed Storybook
version, and the Storybook range that Mokly's tests cover. When a framework
lookup fails during a rebuild in Serve, Serve [watches the
inputs](./mokly-watch-runtime.md#rebuilds) of the lookup. When a process that
such a load started still runs at that time, Serve adds no watch, because a
later write of the process would start the lookup again without end. Decision:
Mokly reads `main.*` with Storybook's own loader, which reads every form of
`main.*`, and adds no version check. A version check was rejected, because it
adds a new error.

## Inputs

`main.*`, each other candidate name of `main.*`, and each local file that its
load reads are inputs of a read before discovery and of a framework lookup
that loads `main.*` itself. For a `main.*` folder, the `package.json` of the
folder is an input too. So is each path that Node tries for the entry file, up
to the file that it selects. These paths are inputs also when they are absent.
A path that Node skips because it cannot be opened is no input.
When such a load reads a file through a link with Node's `fs` module, the link
and its target inside the repository are both inputs. A file that such a load
opens for reading with `fs.open`, `fs.openSync`, or `fs.promises.open` is an
input. Its digest covers the whole file as it is when the load opens it, also
when the load reads only part of it. An open for writing makes no input.

A load that fails keeps the inputs that it read before the failure. So does a
load that ends its own thread, with `process.exit()` or with an error that
nothing catches. A file that such an ended load changed itself through Node's
`fs` module is no input. Mokly does not see which files a process or a thread
of the load writes. So after such a helper ended, each file that changed since
the start of the load is no input. While a helper process still runs, only
`main.*` and the `package.json` of `storybook` are inputs.
Decision: a build whose `main.*` changes such a file and then ends its thread
still gets its fallback, because the input check compares no such file.
Rejected: no input at all for a load that ends its thread, because a repair of
its data then changes nothing.

For the reads before discovery, each version that a load observes stays a
version of that input, across reads and across Storybook folders. So a static
build whose loads read two versions of one input fails its input check.

An input can be a link whose target is outside the repository. For a link-only
read, the build goes on, and its input check compares the content of the
target. For the read of a root without `dir`, the build fails its input check.
In both cases, only the name of the link is an input, never the path of the
target. Serve watches the name, so it sees when a file replaces the link. An
edit of the target alone starts no rebuild. Each build and each rebuild in
Serve reads the target again, so none of them reuses the earlier content.

`main.*` can put the content of such a file into a title, and Mokly publishes
that title. Decision: `main.*` runs with the
[trust of the consumer build](./mokly-sidecar-security.md), so it can publish
each text that it reads. Mokly itself puts neither the path nor the content of
the target into its output.

Decision: a link-only read selects no source of the build, so a link to the
outside does not stop a build that can render its stories.

In Serve, an edit of such an input loads that folder's `main.*` again. An edit
of an input of a read before discovery is a
[configuration change](./mokly-watch-runtime.md#configuration-changes), so
Serve also runs discovery again. For the framework lookup, the
[render graph rules](./mokly-watch.md#invalidation-through-the-render-graph)
say which renders such an edit moves.

Under the Vite adapter, the framework lookup of a folder reuses the load of
the folder's
[Storybook setup](./mokly-vite-adapter-storybook.md#storybooks-merged-setup)
when Mokly loads that setup. That load and such a lookup are Vite reads. The
[Vite input rules](./mokly-vite-adapter-inputs.md#inputs-and-serve) give their
inputs and say which edits load them again.

## Files That A Load Changes

A load of `main.*` can change its own inputs, such as a count, a time, or a
generated file. In Serve, each load names the content that it read, and the
files that it changed, with the state and the content that it left in each one.
This holds for a read before discovery and for a framework lookup that loads
`main.*` itself, and also for a load that fails. A file whose state or content
differs from that is an edit, and each edit starts a rebuild. When a load reads
another content than the last load left, that is an edit too, also when the
load then writes over it. A file that is still as the load left it is a write
of the load. Such a write follows these rules:

- It starts no rebuild when the load first read the same content that it left,
  and the load before left that content too. The next load can then give no
  other result.
- Otherwise it starts the next rebuild. So a file that settles after some loads
  gives its settled result.
- It starts no rebuild when the loads of ten rebuilds in a row changed the
  content of the file, and no edit came between them. Serve then shows the
  result of the last load. Each later load reads the file again.

An edit of an input of `main.*`, of a folder above one, or of a file that can
select another `main.*`, starts all these counts again. Another edit, such as
one of a page, starts only the counts below ten again. After a failed rebuild,
the [limits of failed attempts](./mokly-watch-runtime.md#rebuilds) apply too.

Mokly sees the files that the thread of the load changes through Node's `fs`
module. When the load runs a process or another thread, each input that changed
since the start of the load counts as changed by the load. For a call that
takes a path, Mokly takes the state of the file directly after the call. For a
change of a folder, it takes the state of each file below it that the load read
before, and of another file there when the load first reads it. So a save of a
person after that call is an edit. For a stream, a file descriptor, a process,
or another thread, Mokly takes the state at the end of the load. So a save
after such a write and before the end of the load counts as a write of the
load. Below the limit of ten, it still starts the next rebuild. A process that
writes after the end of its load makes an edit.

A load can also remove a folder, make it again, and write into it. So each load
names each folder that it made or moved, with the names that it left there, and
each path that it removed. An event of such a folder is a write of the load
while the folder holds exactly these names and each path below it is as the load
left it. The rules above hold for the folder as a whole, so one that changes in
each load starts no rebuild after ten. After a failed rebuild, it starts one
more. Each other change below it is an edit, also one that the next load removes
below that limit. For a process or thread, Mokly sees only a folder with a file
that the load also read.

Decision: the state and the content that a load left tell its write from an
edit. Rejected: each change is an edit, because a `main.*` that writes a time
then starts rebuilds without end. Rejected: a changed file is no input, because
Serve then misses each edit of it. Rejected: a limit of two rebuilds, because a
file that settles after three loads then keeps an earlier result. Rejected: a
folder event starts nothing while each known file below the folder is unchanged,
because Serve then misses a new file and a moved folder.

## Related Docs

- [Storybook stories](./mokly-storybook.md)
- [Storybook links](./mokly-storybook-links.md)
- [Root discovery](./mokly-root-discovery.md)
- [Render sidecar](./mokly-sidecar.md)
- [Base source and dependency preparation](./mokly-base-preparation.md)
- [Watch runtime and recovery](./mokly-watch-runtime.md)
