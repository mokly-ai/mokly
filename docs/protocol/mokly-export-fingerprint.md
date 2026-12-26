# Static Build Input Fingerprint

This continues the [static build contract](./mokly-export.md#input-fingerprint).
It defines which inputs `build` fingerprints and how it checks them again
before installation.

## Fingerprinted Inputs

`build` fingerprints every inventoried source, the configuration, the renderer
module and the configured stylesheets of each
[part](./mokly-configuration-parts.md), the authored closure, Storybook
discovery inputs, and each root's membership. It captures root membership at
the start of the build, before catalogue preparation. An edit to a
fingerprinted input during the build stops it with `export-invalid` and the
instruction to build again. The earlier output stays in place.

Root membership includes matching regular files and folder records under the
discovery rules. Each root uses its own file patterns and resolved directory
identity. Child symlinks do not add root members or linked-directory walks.
The output and reservation directories are excluded by both logical and
resolved paths. Unrelated repository files do not participate. Explicit
inventoried inputs and reached closure files participate even beneath
excluded directory names. A selected path resolves inside the real
repository, and the fingerprint hashes the bytes of its target. Only an input
of a [link-only read](./mokly-storybook-main.md#inputs) of `main.*` can resolve
outside it, because that read selects no source of the build.

Installed stylesheets that Mokly resolves itself, their `url()` assets, the
`package.json` files that this resolution reads, PostCSS plugin modules, and
the package manifests that PostCSS module resolution names participate. The
fingerprint excludes JavaScript modules that the sidecar bundles from
`node_modules`, files under `node_modules` that a PostCSS plugin reports,
`.gitignore` and the Git index, ancestor `tsconfig.json` files, ancestor
`package.json` files that PostCSS module resolution does not name, other
missing resolution candidates, the file list of a directory that a PostCSS
plugin reports, files that a PostCSS plugin reads without reporting them and
without a [read witness](./mokly-sidecar-postcss.md#read-evidence), and files
that a render callback reads without an import. An edit to one of these
during a build is not detected. These include an installed stylesheet that a
PostCSS plugin inlines. Decision: the fingerprint covers only the build's
inputs. A walk of every repository file was rejected because it hashes
unrelated files on every build and stops a build when an unrelated file
changes.

## Baselines And The Final Check

The baseline of a bundled JavaScript module is the digest of the exact bytes
that the sidecar bundled. Ordinary reads keep the first captured digest.
Before walking the roots, `build` checks every observed version and absent
`main.*` candidate from Storybook discovery. A PostCSS input also counts as
changed when it conflicts with a read witness of the
[PostCSS evidence contract](./mokly-sidecar-postcss.md#read-evidence),
including a changed target with equal bytes. Bundled modules and PostCSS
witnesses are compared before document callbacks run. PostCSS coverage stays
incomplete under its [coverage rules](./mokly-sidecar-postcss.md#incomplete-coverage),
so an edit between an unobserved read and its capture is not detected. An
opaque CSS asset follows the
[asset delivery rules](./mokly-imported-styles-assets.md#validation-and-the-render-cache):
a mismatch with its first captured digest is an input change.

An unreadable input or directory has a fixed unreadable marker. Catalogue
discovery and validation report required-input failures first. An unreadable
excluded input does not fail the fingerprint check unless its marker changes.

Before installation, `build` checks every input again: root membership,
unreadable markers, resolved identities, and digests. Any change from a
captured baseline aborts with the input-change outcome above.

## Related Docs

- [Static build](./mokly-export.md)
- [PostCSS evidence](./mokly-sidecar-postcss.md)
- [Imported stylesheet assets and delivery](./mokly-imported-styles-assets.md)
