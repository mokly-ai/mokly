# Path Evidence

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
reads no change stamp and resolves nothing again. An unrelated change during a
compile keeps the reuse.

The check covers relative, absolute, and aliased imports, `paths` and
`baseUrl`, and packages in `node_modules` folders with their `exports`,
entry fields, and index files. It proves nothing, and keeps the evidence, for
these lookups:

- an import with `?`, `#`, `%`, or `*`
- a package under Yarn PnP
- a package import from a file that the
  [module resolution](./mokly-configuration-module-resolution.md) moves to another folder
- a recorded file that the sidecar replaces with a source file, unless that
  source file is the selected module
- a lookup that the evidence does not list up to the selected module, or that
  never reaches it

A `serveEdit` compile records no evidence, so the check does not run for it.

Decision: the check uses the recorded files, and only a contradiction ends the
reuse. A rule that also ends the reuse for a lookup without a known order was
rejected, because it takes the reuse from correct compilations. Change stamps
were rejected, because an unrelated change in a recorded folder would end the
reuse. A second resolve by esbuild was rejected, because it adds an esbuild run
to each compile and has its own window.
