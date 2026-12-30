# Template Import Reuse

A template import builds its path at run time, such as
``import(`./locale/${name}.js`)``. A `require()` call can have the same form.
esbuild replaces the variable part with a pattern, such as `./locale/**/*.js`,
and bundles each file that the pattern matches. No import names these files, so
a new match changes the bundle and changes no consumed file. These rules extend
the [reuse rules](./mokly-sidecar-recipes.md#reuse-and-identity) of compiled
recipes and the
[watch targets](./mokly-watch.md#watch-targets-and-readiness) of Serve. They
apply to a compile of esbuild, not to the
[Vite adapter](./mokly-vite-adapter.md).

## Recorded Lookups

A lookup starts in the folder that the fixed part of the path names. A pattern
with a variable part between two slashes, or directly after the start folder,
also reads each folder below it. A compiled recipe records each lookup:

- the real path of the start folder, and its name in the source tree;
- the pattern, as a rule for a path below the start folder;
- each file that esbuild bundled for the pattern;
- the physical path of each of these files that is a link, with the real path of
  the file behind it.

The recipe also records the start folder as the import writes it, with its real
path. A link can lead to the start folder, or to a folder above it. A start
folder outside the source and dependency roots has this record too.

Reuse repeats each lookup, for a captured and for a marked compilation. The
compilation is reused only while each written start folder has its recorded real
path, and while the lookup matches the recorded files. A file that appears after
esbuild read its folder is not among the bundled files, so the next check finds
it. A matched link counts while it leads to its recorded file, also through other
links. The record holds the file that esbuild bundled, so a link that moves
during the compile ends the reuse too. As for esbuild, a folder that
cannot be read has no files. A lookup that starts outside the source and
dependency roots has no record of its files. The sidecar drops the records with
the other reuse evidence when they do not fit the frame limit.

The record leaves out each file in a `.git` or a `node_modules` folder below the
start folder. A change of such a file ends the reuse only through the other
rules.

Decision: the record holds the matched files. The names of all files and folders
that the lookup reads were rejected, because a pattern can start at the root of a
repository. Each new file below it would then end the reuse, and it cannot change
the bundle.

## Linked Names

The imports of a module hold the target of a matched link, and not the name of
the link. Two names can lead to one file, so a new link to a bundled file changes
what the page can load, and no import shows it. The graph therefore holds each
name that a template import reaches through a link, with the path of its file. A
start folder that is a link gives such a name to each file below it. These names
are an input of the
[render input key](./mokly-watch.md#invalidation-through-the-render-graph) of
each entry module whose closure holds the importing module.

A name that is the path of its own file is no linked name. Its file is in the
imports of the module. The names are those that esbuild bundled, each with the
file that esbuild loaded, also when the disk changes during the compile. The
compiled code tells that file. When it does not, and the name leads to no module
after the compile, the graph holds the name without a path, and the compilation
is not reused.

## Watched Folders

Serve watches each folder that a lookup reads. A rebuild starts when a file
appears or disappears that the pattern matches, and when a folder appears or
disappears that the lookup reads, the start folder included. A new folder can
already hold files, and it needs a watch of its own. A write of a file that the bundle already holds follows
the rules of a consumed file. Another file in these folders starts no rebuild,
also after a failed one.

- The [denied names](./mokly-watch-denial.md#denied-directories) and the output
  directory are pruned below the start folder. The start folder itself can lie in
  a denied folder.
- A start folder in an installed package follows the rules of an
  [exact input](./mokly-watch-denial.md#denied-directories) in a dependency root.
- When the platform refuses a watch of such a folder, Serve reports it and goes
  on. It does not report the same refusal again while the source roots stay the
  same. The platform can limit the number of watches. At the limit, Serve gives
  up the watches of these folders for each other watch.

Serve also watches each link in the repository on the way to a start folder and
on the way to the file of a matched name. A
rebuild starts when such a link gets another target, disappears, or appears in
place of a folder, also through a change of a folder above it. The same link that
comes again starts no rebuild by this rule. A link outside the repository gets no
watch, so its new target shows with the next rebuild. After a failed rebuild,
Serve follows the way as it is then. So a link that leads nowhere starts a
rebuild when the first missing entry on its way appears. The refusal and the
limit of the platform apply to these watches too.

A module or a plugin can write a matching file under a new name in each compile,
or give a link another target. So of the changes during a rebuild that only these
rules see, the first one for each start folder starts another rebuild. Each later
one waits for the next rebuild. A matched link that moves to another file during a
rebuild also starts another one only the first time. Each file that the bundle
holds counts by itself here, and all other files count as one. This limit applies
to a matched link in each watched folder.

## Related Docs

- [Compiled recipes](./mokly-sidecar-recipes.md)
- [Watched catalogue development](./mokly-watch.md)
- [Watch denial rules](./mokly-watch-denial.md)
