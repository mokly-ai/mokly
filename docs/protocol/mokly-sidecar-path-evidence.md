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
a recorded whole listing needs no such record. A folder that the sidecar cannot
list, or a name whose entries it cannot read, gets no record.

Two names match when they are equal after these steps: each ASCII letter
becomes lowercase, `U+212A` becomes `k`, `U+0130` becomes `i`, and each other
character outside ASCII becomes one placeholder. Those two characters are the
only ones outside ASCII whose lowercase form in esbuild is ASCII. The
placeholder also matches some names that esbuild tells apart. The
[candidate names](./mokly-sidecar-plans.md#candidate-names) of a plan keep
their own rule.

Decision: the record holds only the entries that share a name, so an unrelated
new file in a parent folder, such as the home folder, keeps the reuse. Whole
listings of the parent folders were rejected, because each such file would end
it. The lowercase tables of Rust and JavaScript were rejected, because they
differ from the table of esbuild. A match that is too wide can only end a
reuse. It never hides a change.
