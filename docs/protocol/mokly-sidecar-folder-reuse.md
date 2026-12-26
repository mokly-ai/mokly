# Package Folder Reuse

Status: When a package target names an exact file and esbuild selected the TypeScript file beside that name, a new folder with the exact name does not end the reuse yet. The exact target item (`plans/follow-ups/exact-remap-target-misses-new-folder.md`) ends it.

These rules extend the
[reuse rules](./mokly-sidecar-recipes.md#reuse-and-identity) of compiled
recipes for each import that esbuild selects through a package folder mapping.
Each other import keeps the recipe rules alone, apart from the exceptions of
[metadata bounds](#metadata-bounds) and [PnP package roots](#pnp-package-roots).

## Folder Mappings

A folder mapping is a package `exports` or `imports` key without `*` that
ends in `/`. esbuild matches it as a prefix of the request. A bare `imports`
target starts a package lookup, and the candidates of the selection then start
inside the package that it selects.

## Marked Live Checks

For each such import, the directory membership of a marked compilation also
covers each folder in which esbuild can look for a candidate after the mapping
and before it finds the selected module. The compilation carries no marker
when the sidecar cannot place the selected module among these candidates,
cannot represent its checks, or cannot record them within its size bounds.
Decision of the performance orchestrator on 2026-11-19: these folders join the
live checks, so edit reuse stays fast while an earlier candidate that appears
ends the reuse. Withholding the marker for these imports was rejected, because
their compilations would lose edit reuse. An accepted gap, as for the
unreadable configuration chains of the recipe rules, was rejected, because
Serve could show a stale module until a restart.

The recorded directory membership must also still select the module. For each
target of the mapping that reaches the selected module, no recorded name can
be a candidate that esbuild tries before that module. Names compare without
case, as esbuild compares them. A candidate link that esbuild skips is an
exception, as [private folder files](#private-folder-files) says. When a
target fails, or when no target reaches the module, the compilation carries
no marker.
Decision of the performance orchestrator on 2026-11-20: the sidecar records
these checks after esbuild returns, so a file that appears between the two
must not enter the checks as if esbuild had seen it. One passing target is not
enough, because Mokly does not know which target esbuild used. A timestamp
guard was rejected, because it ends the reuse after each recent install.

## Private Folder Files

For each such import, the reuse evidence of a marked compilation records each
file that can change the selection: the manifest that defines the mapping, the
`package.json` candidate of each path that esbuild tries before the selection,
and each PnP state file that esbuild checks. Each entry records a canonical
regular-file path (`filePath`), a file digest, an absent file, a path without a
file (`noFile`), or a link with its target.

When esbuild looks for a file, it skips a link that reaches a folder or
nothing. The evidence also records each such link that comes before the
selected module, as a link whose target is its own path. The entry matches
while the path stays a link that reaches a folder or nothing. So a new target
that esbuild also skips keeps the reuse, and a link that becomes or reaches a
file ends it.
Decision of the performance orchestrator on 2026-11-20: record the link, so
that the reuse continues while esbuild skips it. Withholding the marker for
such a link was rejected, because it removes working edit reuse.

Directory membership stays in the live checks.
The table can also hold [PnP package roots](#pnp-package-roots), the
[base files](./mokly-sidecar-extends.md#serve-edit-checks) of configurations, the
[skipped configuration files](./mokly-sidecar-path-evidence.md#skipped-configuration-files), and
[workspace lookup files](./mokly-sidecar-modules.md#source-and-dependency-files).
Marked evidence keeps digests for recorded workspace build files when a bundle
leaves a `require` target unresolved or uses the free `require` outside a direct
call. It also keeps these digests when the bundle imports the Node `module`
builtin or references `getBuiltinModule`.
The evidence keeps `complete` and `durable` false and the `uncaptured: "serveEdit"` marker.

A reuse check compares each entry with the filesystem by the rules of the
captured reuse evidence. The sidecar makes this check at a `serveEdit`
request. The binary makes it when it reuses a retained marked result. One
changed entry ends the reuse. When the sidecar drops the table to fit the
frame limit, the compilation carries no marker. These entries move no render
input key, are not watch inputs, and never reach the disk. Neither mode adds
them to the metadata digests. A `full` request keeps recording its folder
candidates in its own reuse evidence before resolution.
Decision of the performance orchestrator on 2026-11-19: folder files stay in
the private reuse evidence of a marked compilation, so render keys, published
identities, and Changes stay equal. Adding them to the metadata digests of
both modes was rejected, because a change of an inactive manifest or PnP state
would then change shared render keys. A new result field was rejected,
because it changes the wire format.

Decision by Cal on 2026-11-27: keep the recorded kind of each workspace lookup
so that presence checks need no file reads. Cal rejected limiting path-only
entries to workspace targets (A), adding a separate result field (B), and
moving both capture modes to one typed observation model (C).

## Metadata Bounds

The sidecar reads the package metadata of the importer's own package and of
installed, linked, and PnP packages within its existing metadata bounds: a
byte bound for each metadata file, a byte bound for all of them together, and
a depth bound of 32 nested levels for its walk of a package `imports` map.
That walk continues in the package map of the package that a bare target of
an `imports` folder mapping selects, so the depth bound also applies there.
When a bound stops it before it can tell whether an import selects through a
folder mapping, the `full` evidence is incomplete, and a `serveEdit`
compilation carries no marker. So a compilation loses edit reuse when such a
walk reaches the depth bound, also for an import that selects through no
folder mapping. This changes no compile result.
Decision of the performance orchestrator on 2026-11-19: correct output and
bounded memory outrank reuse at a bound. Reading past the bounds was rejected,
because edit reads would grow without limit.
Decision of the performance orchestrator on 2026-11-20: the depth bound
withholds the marker as the byte bounds do, because a walk that stops early
can hide a target that selects through a folder mapping. Correct output
and unchanged bounds outrank reuse in a layout that real catalogues almost
never have. A walk without the depth bound was rejected, because it changes a
bound for a rare case. A deferral was rejected, because Serve would keep a
stale module on this route.

## PnP Package Roots

In a PnP project, the `full` capture and the marked checks take the package
roots of a bare import from the PnP registry. Both keep only the reachable
roots. A root is reachable when its package reference, or an alias to it, is
the target of the requested name in the dependencies of a registry package
that contains a folder from which esbuild resolves the import, of the
top-level package, or of the fallback pool. These folders include each folder
from which the sidecar resolves the import again under the
[module source rules](./mokly-sidecar-modules.md#source-and-dependency-files).
For a resolve folder that the sidecar cannot cover, it keeps every root of the
name. Reachable roots overlap when the package maps of two or more of them can
place the same selected module. The folder mappings of each overlapping root
then add their checks. So an import that native resolution selects without a
folder mapping can carry these checks in both modes, and a change in those
folders ends its reuse.
Decision of the performance orchestrator on 2026-11-20: the `full` capture
and the marked checks keep the reachable roots, a sound superset that never
omits a real folder candidate, because reliability comes before speed. Exact
native ownership was rejected, because one wrong parity rule could drop a
real candidate and keep a stale module. Ownership from the native compile was
rejected, because the pinned esbuild interface does not expose it.

When the filter removes a root whose folder mapping matches the request, both
modes drop the folder checks of that root, but they keep their observation of
the PnP state file. A marked compilation then keeps that observation in its
private table, also for an import that selects through no folder mapping. A
change of the registry ends the reuse, and a change in a folder of the
removed root does not. The filter and this observation read no new file, add
no field and no bound, and add no process or native operation. They change
no compile result, no metadata digest, and no render key.
Decision of the performance orchestrator on 2026-11-20: the state-file
observation stays when the filter removes a matching root, because a
registry edit can make that root the native owner, and correct output comes
first. The filter alone was rejected, because a registry-only edit could then
keep a stale module.
