# Path Evidence

Status: Where names that differ only in letter case are different files, the reuse does not end yet when such a name appears for an absent path. The absent path item (`plans/follow-ups/absent-paths-ignore-letter-case.md`) decides whether the evidence records it.

These rules extend the
[reuse rules](./mokly-sidecar-recipes.md#reuse-and-identity) of a captured
compilation for the folders on the path of an import.

## Letter Case

esbuild compares the names in a folder without letter case. When two entries
differ only in letter case, it uses the last one that the filesystem lists. So a
new entry can hide the folder or the file of an import, although its path stays
the same.

The reuse evidence records each present file, folder, and link that a lookup
passes, up to the filesystem root. For each one it records every entry of the
same parent folder whose name esbuild can take for it, with its exact name, its
kind, the real target of a link, and whether the link reaches a folder. The
order of the entries of one name counts. A change of these entries ends the
reuse. Any other entry of the folder can appear, change, or leave. A folder with
a recorded whole listing needs no such record. For a folder that the sidecar
cannot list, the evidence records that fact, and the reuse ends when the folder
can be listed. A link that reaches nothing is recorded without a target.

Two names match when their lowercase forms in esbuild are equal. esbuild
lowercases each character alone, so `U+212A` matches `k`, `U+0130` matches `i`,
and `ß` does not match `ss`. The
[candidate names](./mokly-sidecar-plans.md#candidate-names) of a plan keep
their own rule.

Decision: the record holds only the entries that share a name, so an unrelated
new file in a parent folder, such as the home folder, keeps the reuse. Whole
listings of the parent folders were rejected, because each such file would end
it.

## Single Paths

The evidence records single paths, not the whole folder, in three places of a
lookup:

- **Beside a stylesheet:** esbuild looks beside the stylesheet for a style
  import, also for a name that is written like a package, such as
  `theme/variant`. It does this before it uses `paths`, `baseUrl`, and
  packages. The style imports are `@import`, `composes`, and `url()`.
- **Entry files of a folder:** the `package.json` of an imported folder can name
  an entry file in another folder, such as `./lib/main`. This applies to a
  folder that a relative, absolute, or aliased import, `paths`, or `baseUrl`
  names, and to a subpath of a package in a `node_modules` folder.
- **A package under Yarn PnP:** the PnP state file gives the folder of the
  package. In that folder, esbuild uses the `exports` of the `package.json`.
  Without `exports`, it uses the path of the import, the entry fields, and the
  index files.

In each place, the sidecar follows the import in the order of esbuild. For each
place, this is the file, its extensions, the entry fields, and the index files.
It records each path that it passes, also an absent one, and it stops at the
file that esbuild takes. So the reuse ends when an earlier file of the lookup
appears. The order depends on the kind of the import, so the sidecar follows the
same name again for each kind.

For an absent path, the evidence records that no file is there. A folder with
that name can appear, because esbuild does not take it for a file. The files
that esbuild tries in such a folder have their own records.

A folder with `module` and no `main` has two results without configured main
fields: the `module` file and the index file. The
[planned attempt](./mokly-sidecar-plans.md#native-and-planned-attempts) keeps
the `module` file for an `import`. So the sidecar stops at that file, and a new
index file keeps the reuse.

esbuild uses an absolute import and an absolute `paths` target as written. For
`/value/` it tries the files of `/value/value` and then opens the folder. For
`/none/../value` it opens the folder only when `/none` is a folder, but not on
Windows, which cleans the path first. The evidence records each folder that such
a path leaves again.

An entry that esbuild skips does not end the lookup. Examples are a link that
reaches nothing and a folder with the name of the file. The evidence records
such an entry under the [letter case](#letter-case) rule, so a change of the
entry ends the reuse.

Decision: any other new file in these folders keeps the reuse. Whole listings
were rejected, because each such file would end it.

The PnP state can give more than one
[reachable package](./mokly-sidecar-folder-reuse.md#pnp-package-roots) for an
import. The sidecar follows the import in each of them, so an earlier file in a
reachable package that esbuild did not select also ends the reuse. The sidecar
also follows the import in the `node_modules` folders, because esbuild uses them
for a file that the PnP state ignores or does not hold.

Yarn shows a `.zip` archive and a virtual folder, such as `.yarn/__virtual__/`,
as folders, but only to a process that loads its file system. For a virtual
package, the sidecar follows the import in the folder on disk that the location
stands for. It does not follow an import in an archive.

## Skipped Configuration Files

esbuild skips a `package.json`, `tsconfig.json`, or `jsconfig.json` that is a
folder or a link that reaches no file, as if the file were absent. The evidence
records that no file is at the path. So the reuse continues while esbuild skips
the entry, and it ends when the entry becomes a file or reaches one. A whole
listing also records a link that reaches nothing, without a target. When such a
link shares its name with another entry in another letter case, the `full`
evidence is incomplete, because the listing does not keep the order of the two.

A Serve edit compilation keeps the record in its private lookup files. It carries
no [marker](./mokly-sidecar-recipes.md#capture-modes), so the next request
compiles again, in two cases:

- The skipped entry is a link to a folder, or a folder that a mapped lookup
  reaches through a link. The live checks follow the link, so they do not see a
  file in its place or its new target.
- The sidecar reads the entry after the compile started, and the entry, its
  folder, or the nearest present folder of its target is not older than the
  compile. esbuild could then have read a file there.

esbuild also skips a link that leads back to itself, and the compile goes on
without it. Mokly does the same for each manifest and configuration that it
records, the React manifest and the inputs of a Vite stylesheet included. No
manifest above it takes the place of a React manifest. The operating system
gives the same error for a chain with too many links, but esbuild can follow
such a chain to a `tsconfig.json` or a `jsconfig.json`. The sidecar cannot tell
the two apart, so it cannot see an edit behind the link. The evidence of such a
compile is incomplete and carries no marker, so no request uses the compile
again. A Vite stylesheet records such a link as absent, because Vite follows
only what the operating system follows. An error of Node or Vite for such a link
stays an error.

A Vite setup follows such a chain to a `tsconfig.json` or a `jsconfig.json` as
esbuild does, because esbuild reads these files for the Vite config. A link that
leads back to itself, a missing target, and a chain of more than 255 links give
no setting. When a long chain gives a setting, each later request loads the
setup in a new sidecar process, because Mokly does not see each file that the
setting names. A compile of such a setup records the file as absent, and its
evidence is incomplete too. Serve does not watch the file behind the chain, so
an edit there shows after the next rebuild.

## Yarn PnP State Files

esbuild skips a `.pnp.data.json`, `.pnp.cjs`, or `.pnp.js` that is a folder or a
link that reaches no file, and it goes on to the next candidate. The evidence
records the kind of such an entry in its parent folder and also goes on. A
change of that kind ends the reuse.

## Selected Module

The sidecar records the evidence of an import before esbuild resolves it, and
esbuild keeps its own folder listings for the whole compile. A file that
appears or goes during a compile can thus be in the evidence and not in the
view of esbuild. Without a check, the evidence then describes other files than
the compile used, and it stays current.

esbuild takes the first present file of a lookup. After a `full` compile, the
sidecar follows each import through the recorded files in the order of esbuild.
When a recorded file comes before the module that esbuild selected, the two saw
different files, and the evidence is incomplete. No request reuses that
compilation, no cache stores it, and the next request compiles again. The check
reads no change stamp and resolves nothing again. It ends no reuse for a file
that is not in the lookup. The other
[reuse rules](./mokly-sidecar-recipes.md#reuse-and-identity) still apply to
that file.

The check covers relative, absolute, and aliased imports, `paths` and
`baseUrl`, stylesheets beside a style import, and packages in `node_modules`
folders with their `exports`, entry fields, and index files. It proves nothing,
and keeps the evidence, for these lookups:

- an import with `?`, `#`, `%`, or `*`, except for a
  [dropped suffix](./mokly-sidecar-modules.md#source-and-dependency-files)
- an absolute import or `paths` target with a dot segment or a slash at its end
- a package under Yarn PnP
- a package import from a file that the
  [module resolution](./mokly-configuration-module-resolution.md) moves to
  another folder
- a recorded file that the sidecar replaces with a source file, unless that
  source file is the selected module
- a lookup without an earlier recorded file before its first unknown path, or
  one that never reaches the selected module

Without configured main fields, esbuild can select the index file of a folder
whose `package.json` has `module` and no `main`, although the `module` file is
present. So that `module` file alone does not make the evidence incomplete.
Another earlier recorded file still does.

For an import with a dropped suffix, the evidence is also incomplete unless the
recorded files prove that the whole name finds nothing, because esbuild tries
that name first.

A `serveEdit` compile makes no `full` capture, so the check does not run for it.

Decision: the check uses the recorded files, and it ends the reuse only for a
contradiction. A rule that also ends the reuse for a lookup without a known
order was rejected, because it takes the reuse from correct compilations. Change
stamps were rejected, because a change that leaves the recorded entries equal
would end the reuse. A `module` file does not count against the index file,
because esbuild also selects it when another import loads it, and the result of
the compile does not always show that import. A second resolve by esbuild was
rejected, because it adds an esbuild run to each compile and has its own window.
