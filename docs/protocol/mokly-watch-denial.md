# Watch Denial Rules

Status: After Serve attaches its watcher, it checks for changes that the watcher missed. That check can read the modification time of a linked file outside the watched folders and start a rebuild. The linked file time item (`plans/follow-ups/linked-file-time-read-leaves-watch-bounds.md`) decides which file the check reads. Serve stays on the farther copy of a package when a linked folder of a nearer copy gets another target and a stylesheet of the Vite adapter imports the package, until the moved package folder item (`plans/follow-ups/vite-stylesheet-misses-a-moved-package-folder-link.md`) adds the watch. Under the Vite adapter, Serve misses a new target of each link to a reported folder, until the scan scope item (`plans/follow-ups/vite-tailwind-scan-scopes.md`) records such folders. A move on the way to a reported folder, or a new file in the folder, can stay unseen when it comes after a plugin listed the folder and before that compile ends. The folder list item (`plans/follow-ups/stylesheet-keeps-a-folder-list-from-before-a-change.md`) compiles the stylesheet again.

This page continues the [watched catalogue contract](./mokly-watch.md). It
defines the directories that watch traversal prunes, the exact inputs that it
keeps below them, and the resources that it discovers.

## Denied Directories

Broad traversal prunes these directory names at every depth below a root:
`.git`, `node_modules`, `dist`, `coverage`, `target`, `test-results`,
`playwright-report`, and `.context`. The output directory of `build`,
`mokly-static/` by default, and its transaction paths are pruned by path
whatever their names. The
[reservation directory](./mokly-export-safety.md#output-ownership-and-confinement)
that a build makes beside its output is pruned at every depth below a root too,
also under the private name that it first gets. The operating system's cache
directory is outside the repository and never watched.

- A root directory is a traversal waypoint, not an exemption for its whole
  subtree. A candidate that is an ancestor of, or equal to, a root is never
  pruned. Descendants are evaluated relative to the deepest containing root,
  so an explicit `dist/specs` root is reachable while `src/dist` and
  `src/node_modules` are pruned beneath a `src` root, and a root at the
  repository root still prunes top-level `.git` and `node_modules`.
- Only directory segments are denied: a regular file named `target` is an
  ordinary file, and deleting it rebuilds like any other matched file. A
  denied leaf is pruned only when it is a directory.
- Exact required files, including the configuration,
  inventoried sources, the renderer modules, the sidecar's reported modules,
  and configured stylesheets, keep their ancestor path and the file itself
  even when nested beneath a denied directory. Denied names apply to
  discovery and directory scans, not to inventoried files or their
  ancestors. A created path beneath a denied directory is ignored because
  discovery cannot accept it.
  A required ancestor's move or removal invalidates its required descendants.
  A directory whose file names are a
  [watch input](./mokly-watch.md#watch-targets-and-readiness) follows the same
  rules as an exact file, also while it is absent.
  Each confined ancestor remains observed so directory repairs are visible.
  An exact input inside a
  [selected dependency root](./mokly-sidecar-modules.md#source-and-dependency-files)
  is confined to that root, also outside the repository. The same holds for
  a nested `node_modules` directory that package lookup reaches. The cache
  directory rule above and the escaped-target rule for public watch inputs
  below still apply. When Serve cannot resolve the cache directory, it
  watches no such input outside the repository.
- Package source under `node_modules` or an npx cache is never consumer
  source.

## Links Without A Target

An import can name a link whose target does not exist, or a path behind such a
link. The place of the missing file then has another name than the import. So for
each file that a build looked for and did not find, Serve watches each link in the
repository on the way to it, and the first missing entry. This holds for a failed
build, and for a good build that took another file. A rebuild starts when the entry
appears or when a link gets another target, also when that happened before the watch
began. A circle of links has no missing entry, so only a change of its links counts.
A place outside the repository gets no watch, so a new file there shows with the
next rebuild.

An import of a package can pass a nearer copy that lacks the file. Serve then also
follows each linked folder on the way to the missing file, because another target
can hold it.

These watches follow the rules for the
[links of a template import](./mokly-sidecar-template-imports.md#watched-folders).
At the limit of the platform, Serve gives them up first. A plugin can write the
missing file, or make a link again, in each build. So of the changes of one such
way during rebuilds, only the first one starts another rebuild, and each later one
waits for the next rebuild. A program can also make the missing file and delete it
in turns some time after each rebuild. So one way starts at most ten rebuilds in a
row, each at most 30 seconds after the one before. The time of the rebuilds does not
count. A later change waits for the next rebuild, or counts again after a pause of
30 seconds. A way that a template import also needs has no such limit.

## Limited Package Places

An import of a package can also pass a place where a file wins the next lookup, and
where no file is for one of these reasons:

- A folder stands in the place of the file.
- The import takes a package that is one file, such as `node_modules/ui.js`, and a
  nearer copy of the package has no such file.

Serve watches these places as it watches a
[missing file behind a link](#links-without-a-target). A rebuild starts when a file
takes the place. A build can turn such a place into a file and back in each run. So the
two limits of that section hold here too: for each place, one more rebuild for the
changes during rebuilds, and ten rebuilds in a row for the changes after them. A build
can fill another place in each run, so all these places share the count of ten. A second
change during rebuilds can thus stay unseen until the next save.

A place that another lookup needs has no limit, such as a file that a failed import
names. The same holds for such a file in the folder that stands in a limited place. When
only the folder moves, a rebuild starts when one of these files changed.

After a failed build, Serve watches the limited places of the last good build, and those
that the failure names. A failed bundle of the default compiler names none. The last
good build can have read a file that the failed one did not find. Serve keeps the watch
of that file and its limits, but the file has a count of ten of its own. So the writes of
a program at other places do not hide its repair.

A build can also fill a limited place and write one of its other inputs again in each
run. Each of these writes would start a rebuild with another result. So while a limited
place holds a file that the last build did not find, the changes of inputs during
rebuilds start at most ten rebuilds in a row too.

Decision: a limit for these places. Rejected: the exact watch of other missing files,
because a build that fills such a place in each run then starts rebuilds without end.
Rejected also: no watch, because Serve then shows the file of the farther copy until
the next save.

## Links To A Reported Folder

A [plugin can report a folder](./mokly-imported-styles-postcss.md#dependency-inventory)
behind more than one link. Serve watches the written path of the folder and its real
path. It also watches each other link in the repository on the way between them. A
rebuild starts when such a link gets another target, disappears, or becomes a folder.
It also starts when that happened during a build that failed, or during a good one
after an earlier build, good or failed, reported the folder. A good build can be the
first that reports the folder. A move during that build shows with the next rebuild.
The same link that comes again starts none. Only the first failed build that reports the folder takes it for a
[replaced folder](./mokly-watch-runtime.md#moved-folders), and starts one more attempt.

At the limit of the platform, Serve gives up these watches first, like those of the
[links without a target](#links-without-a-target). The limits of those links hold too,
with one difference. A plugin can report a new folder in each run, so all these ways
share one count of ten rebuilds in a row. Decision: a shared count. Rejected: one count
for each way, because a plugin with a new folder in each run then starts rebuilds
without end.

## Resource Discovery

Resource discovery follows the portable HTML and CSS URL rules of the
[comparison contract](./mokly-comparison.md#resources), including transitive
imports and embedded documents, reading shared edges once per pass and
visiting cycles once. External URLs and resource hints are excluded.
Ignored-region resources are in the watch graph, so rendered chrome refreshes
even when Changes is empty. Only confined regular files are public watch
inputs: resource watchers do not follow symlinks, but the lexical path of a
dangling or escaped alias stays observable so it can be repaired as a regular
file, and the escaped target is never watched.

## Related Docs

- [Watched catalogue development](./mokly-watch.md)
- [Watch runtime and recovery](./mokly-watch-runtime.md)
- [Sidecar module sources](./mokly-sidecar-modules.md)
- [Tree comparison and changes](./mokly-comparison.md)
