# Module Resolution Configuration

Continuation of [Mokly Configuration](./mokly-configuration.md). This page
defines the `moduleResolution` field.

## Module Resolution

`moduleResolution` has no defaults beyond esbuild's platform behaviour in the
[sidecar](./mokly-sidecar.md#bundling) and the default delivery of
[JavaScript asset imports](./mokly-imported-assets.md#imported-types). Package roots must be in-repository
directories containing `package.json`; their `node_modules` directories
supplement consumer lookup. Alias keys and targets accept bare package
specifiers only. JavaScript and CSS apply one longest-key alias substitution.
Alias targets resolve from the
configuration directory through Node's ancestor lookup, then the configured
package roots.
Conditions, package fields, and extensions are ordered,
deduplicated lists: duplicate values are removed and the first occurrence
keeps its position. Loader keys are extensions and values are supported JavaScript-safe
esbuild loader names. The `css` loader is rejected for every extension because
it would emit an undelivered sibling stylesheet. React and React DOM resolve
from the consumer through the sidecar's bundle, so these options cannot
introduce a second React runtime. For the base side of a comparison the
settings name the ancestor and explicit `node_modules` directories that the
[dependency tiers](./mokly-comparison.md#sides) chose. Each importer starts at its
matching directory, including outside-configuration and nested workspace imports.
Configuration ancestors and explicit package roots provide fallback lookup.
An unmappable lookup or a [used directory](./mokly-base-dependencies.md#installation-and-bundle-settings) missing from the base installation produces a `base-dependencies` warning naming its directory.

Mokly applies the
[workspace package source rule](./mokly-comparison-packages.md#workspace-package-sources)
automatically after module lookup, on both compile paths. On the esbuild
path, for JavaScript targets, the rule keeps the `resolveExtensions` order
and tries only extensions with a script suffix.

The [Vite adapter](./mokly-vite-adapter.md#replaced-settings) names the
settings of this section that the project's Vite setup replaces.

## Source Packages

`sourcePackages` adds layouts to the
[layout order](./mokly-comparison-packages.md#layout-order) of the workspace
package source rule.
Each key is a bare package name, such as `@acme/ui`. Each entry is `false`,
which ends the layout order with the original target, or a map from build
folder to source folder, such as `{ "esm": "source", "cjs": "source" }`.
Folders are POSIX paths relative to the package root, such as `esm` or
`dist/esm`. Mokly reads `./esm` and `esm/` as `esm`. A source folder can be
`.`, for sources at the package root. Validation rejects a key that is not a
bare package name, an empty map, and a build folder `.`, which would hold
every file of the package. It also rejects a folder that is empty or
absolute, or that has a `..` or `node_modules` segment. It also rejects an
entry that names one build folder twice after normalization, such as `esm`
and `./esm`. One pair with role names, such as
`{ "dist": "esm", "src": "source" }`, was rejected, because it cannot state a
second build folder.
