# Extended Configurations

These rules extend the
[reuse rules](./mokly-sidecar-recipes.md#reuse-and-identity) of compiled
recipes for a `tsconfig.json` or `jsconfig.json` with an `extends` chain. A
base file is a file that an `extends` value can name.

## Base Files

The sidecar reads each relative and absolute `extends` value. For a package
name, such as `expo/tsconfig.base`, it lists every base file that esbuild can
select:

- each `node_modules` level, from the real folder of the configuration that
  names the package up to the filesystem root;
- each `exports` target of the package for the requested subpath, under every
  condition;
- each path from the `tsconfig` field of the package manifest, and the
  written path in the package, each as `tsconfig.json` in a folder of that
  name, as the exact file, and with a `.json` suffix.

The reuse evidence records each listed file, present or absent, each package
manifest, and each link on their paths. When none of the listed files is
present, esbuild reads no base for that value, and the evidence is still
complete.

The list can hold more than one present base file, and the sidecar does not
tell which one esbuild selected. It then uses the `paths` and `baseUrl` of
every possible chain, so a `full` request records the targets of each one.
Decision: the list is a superset of the esbuild lookup. A difference between
the two lookups then costs reuse and never gives an old module. An exact copy
of the lookup was rejected, because one wrong rule in it gives complete
evidence for the wrong base file.

## Unreadable Chains

These rules also cover a configuration without `extends`. The sidecar cannot
read a chain that has one of these:

- an `extends` value that is not a string;
- a package value with an invalid package name, a `\`, or a `%`;
- an `exports` target with a `%` that matches the requested subpath;
- an absolute path, in `extends` or in the `tsconfig` field, that has an empty,
  `.`, or `..` segment, or that has no drive on Windows;
- a package name while a Yarn PnP file exists in a folder above the
  configuration that names it, or above the configuration directory;
- a package map that it cannot walk;
- a configuration that it cannot parse, or whose `compilerOptions`, `baseUrl`,
  or `paths` value it does not support, such as a `paths` pattern with two `*`;
- a cycle, or more than 32 configurations;
- more than 16 possible results.

A `full` compilation of such a chain has incomplete evidence. In a `serveEdit`
compilation, no `paths` or `baseUrl` of the chain adds a live check, local or
inherited, and the compilation keeps its marker. A file that then appears at
an earlier target of such a mapping, or a changed base file, can keep the old
module until another live input changes.
Decision: an unreadable chain keeps the marker, because most of these
compilations select the same modules at the next edit. Withholding the marker
was rejected, because it removes the edit reuse of every PnP project with a
package `extends`.

## Serve Edit Checks

A marked compilation also keeps the listed files, the package manifests, and
their links in its private lookup files, for the chain of the configuration
directory and for each chain that its mapped imports use. A change of one
entry, such as a package upgrade that moves a link, ends the reuse. These
entries move no render input key and are not watch inputs, so the change takes
effect at the next bundle.

The sidecar reads the chain of the configuration directory before the compile.
The compilation carries no marker when one of these files changed by the time
of the record: a listed file of this chain, or a `tsconfig.json` or
`jsconfig.json` that selected it.

The sidecar reads each other chain after esbuild can have read it. Such a
compilation carries no marker when a listed file, a folder or link on its path,
or the nearest present folder of an absent file changed after the compile
started or directly before it. It also carries no marker when a link on the path
of an absent file has no target.
Decision: this age rule covers only the files of an `extends` chain, so it can
cost the marker only of a compilation that runs while such a file changes. A
rule that withholds the marker of each chain that the sidecar reads late was
rejected, because it removes the edit reuse of a monorepo whose packages extend
a shared configuration.

With several possible chains, the
[mapped folder checks](./mokly-sidecar-recipes.md#reuse-and-identity) apply to
each one. The compilation carries no marker when one of them cannot place the
selected module, or when the sidecar cannot record the entries.
Decision: the base files are private lookup files, as the
[package folder files](./mokly-sidecar-folder-reuse.md#private-folder-files)
are. Metadata digests were rejected, because an upgrade of a configuration
package would then move shared render input keys.
