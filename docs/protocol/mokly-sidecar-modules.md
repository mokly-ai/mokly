# Sidecar Module Sources

Status: When a project loads a file whose name equals another import with its suffix, such as `value.mjs#own.mjs` beside `value.mjs`, the module graph, the reuse evidence, and the source locations can still name the wrong one of the two. The suffixed name item (`plans/follow-ups/file-name-equals-suffixed-import.md`) decides whether that stays. Serve can also miss a better file of a nearer package copy in two cases. In the first, the import takes a package that is one file, such as `node_modules/ui.js`, until the one-file package item (`plans/follow-ups/serve-misses-a-package-that-is-one-file.md`) records the better file. In the second, a folder has the place of the better file, until the folder place item (`plans/follow-ups/folder-in-place-of-a-package-file-hides-it.md`) records that place.

This page expands the [sidecar bundling contract](./mokly-sidecar.md#bundling).
The source root and dependency roots identify one comparison side. All roots
are resolved to real filesystem paths before identity and confinement checks.

## Source Root Workers

Each process keeps one source working directory for its whole lifetime,
including delayed callbacks. The working directory and `PWD` name the
canonical source directory.

Sidecars and PostCSS children omit every inherited variable whose name starts
with `MOKLY_`, and `INIT_CWD`, `npm_package_json`, and
`npm_config_local_prefix`. Mokly then sets its own names, such as
`MOKLY_POSTCSS_PHASES`. Windows matches the prefix without case. Other
environment values are inherited. Only a base gets another
[`NODE_OPTIONS`](./mokly-sidecar-preloads.md). The [token exposure rule](./mokly-upload.md#token-exposure)
states the result for the publish token and the limit of this protection.

Decision: one removed prefix keeps every other variable. An allowed list as
for [base installs](./mokly-base-install-processes.md#environment)
was rejected, because consumer PostCSS settings and render code read other
variables.

A process serves one source root. A request for another root replaces the
process before replay, and a debug event records the slot and both roots. All
roots share the configured pool bound, so a one-worker pool replaces its
process when the source root changes. All requests of one live PostCSS context
reach the same process. A
[prepared context](./mokly-sidecar-postcss-preparation.md#prepared-contexts) lives in the
process that runs its `bundle` request, so its later requests and its release
reach that process. The
[source root scheduling rules](./mokly-sidecar-root-scheduling.md) choose the
process that changes root.

Decision: the process of the `bundle` request keeps each prepared child of
its context, one for each PostCSS module. Placement at the first `processCss`
request was rejected, because that request usually reaches another idle
process, which has no prepared child.

## Source And Dependency Files

A selected dependency root is the `node_modules` directory of a configured
package root, or a `node_modules` directory named directly by the request.
A resolved real file inside it is a dependency, even when the directory also
lies inside the source root. JavaScript and CSS imports use this same rule.
The first dependency root uses the logical prefix `node_modules/`. Additional
roots use `node_modules/.mokly-roots/{index}/`, with their zero-based position
in the selected root list, followed by the path relative to that root.
Logical names use POSIX separators and contain no absolute or parent path.
`node_modules/.mokly-roots/` is reserved for Mokly logical names and
installation metadata. Source and installed package paths must not use it.
The core applies the base-source precedence below before reading installation bytes.

Other files inside the source root use source-relative names. A source-relative
name that contains a `node_modules` segment is also a dependency. Dependency
files contribute to the module graph and stylesheet closure, but never to
catalogue entry discovery, source attribution, or the catalogue source
inventory. Git tracking does not change that dependency classification.
A tracked file in the base Git tree supplies its base bytes before an installed
copy, including with equal dependency inputs. A source copy beneath a selected
package-root directory uses that root's logical prefix on both sides.
The core supplies the installation repository as `moduleResolution.dependencyRoot`.
After source-side resolution, bare imports start at the matching importer
directory in that tree. Nested dependencies outside selected roots keep their
repository-relative names, including `node_modules`. JavaScript, CSS, and
PostCSS use the same source precedence.

A workspace or local `file:` package can resolve outside `node_modules`
through a package-manager link. When its real path lies inside a supplied
repository root, it uses the same relative path inside the side's source
root. The mapped file must be regular and its real path must stay inside
that source root. npm and pnpm links follow the same rule. A file outside
source, repository mapping, and selected dependencies fails closed for
JavaScript and CSS alike.

On the esbuild path, the graph lists each module's imports in record order from
the bundler's metafile, re-exports and dynamic imports included. A template
import, such as ``import(`./${name}.js`)``, lists every file that it bundles,
sorted by name. The [module graph rules](./mokly-vite-adapter.md#module-graph)
define the graph of a Vite compile. Stylesheets use their resolved logical names.
The binary watches source files, hashes dependency inputs, and reads stylesheet
order from these edges under the
[imported stylesheet contract](./mokly-imported-styles.md#roots-collection-and-deduplication).

On the esbuild path, an import can add a suffix that starts with `?` or `#`. The
lookup of the whole name comes first, for a file and for a folder. When it finds
nothing, esbuild drops the suffix and looks for the rest of the name. Imports of
one file with different suffixes or import attributes evaluate as separate
modules, but React and each wrapped style library stay one module. The module
graph, the reuse evidence, the watch inputs, the change dependencies, and the
source locations name the file, and never the dropped suffix. The graph has one
module for the file. The [Vite adapter](./mokly-vite-adapter.md#module-graph)
gives a query its own meaning.
Decision: a Serve edit compilation with a dropped suffix carries no
[marker](./mokly-sidecar-recipes.md#capture-modes), so the next request compiles
again. Live checks of both lookups were rejected, because such imports are rare.

`bundle` and `processCss` results can include `unmappedDependencyDirectories`:
used repository-relative `node_modules` directories outside the configured
root lookup. Missing data means an empty list. Observation retains lexical
package-directory links as well as canonical module paths, including pnpm
stores and outside-configuration importers. The core maps repository-relative
lookup through `dependencyRoot` and checks used directories in tier two.
Only a directory that cannot map produces the
[lookup fallback warning](./mokly-base-preparation.md#installation-and-bundle-settings).
These records never enter source inventory. A restored or reused compilation
reports the same records.

A `bundle` result can include `readStates`. It maps the logical name of each
file that the request read to the state of its file, taken before the read. A
Vite compile takes it before its final check of the read bytes. A reused
compilation gives the states that its reuse checks took. The state is
`device:file:length:modified` in decimals, with the modification time in
nanoseconds since 1970. An esbuild compile gives no state for a stylesheet,
because the core reads stylesheets itself. Missing data means that no state is
known. A result over the frame limit drops this field before its reuse evidence.
No recipe holds it. The binary uses it for the
[watch readiness check](./mokly-watch.md#watch-targets-and-readiness).
When a renderer does not compile, `missingPlaces` of the Vite recipe maps each
path that can give its missing import a target to its state, or to `null` for no
file. The reuse evidence proves these states without a read of the content. A good
build does not watch these paths, but the [repair watch](./mokly-watch-runtime.md#rebuilds) does.

For each import of a package that a bundle resolves, these files are metadata
inputs: the `package.json` of each nearer copy, present or absent, each absent
file there that can supply the import, and each absent file of the supplying copy
that the lookup tries before the selected one. So Serve rebuilds when a better
file appears. A place that a link puts outside the allowed roots, or that cannot
be read, is not an input and fails no request.

Source-side tsconfig paths take precedence over package lookup. A mapped bare
package resolves inside its selected package scope, with the same conditions,
main fields, and extension settings. This prevents working tsconfig paths from
changing historical imports. Workspace metadata links map to the base source
tree. PostCSS static, dynamic, record-form, and synchronous requires use the
same importer mapping. Installation metadata outside the source root is read
from the selected installation, even when a tracked source directory has the
same logical name.

The [workspace package source rule](./mokly-comparison-packages.md#workspace-package-sources)
applies to bundled imports of bare package specifiers, including JavaScript
imports of CSS. It also covers missing build targets for requires that Node
loads. Both bundle capture modes keep the workspace layout probes of every
layout that the rule tries in private reuse evidence, including when no
source matches. Each `package.json` that the rule reads to find a package
root and its `name` enters the same evidence, because an entry of
`moduleResolution.sourcePackages` applies by that `name`. In marked edit
evidence, build files, export targets, and source files that a lookup checks
for presence use path-only entries. Manifests and layout files carry digests.
A build file known to be a target of the restored Node `require` when the
bundle records the lookup also carries a digest. Build files read by a
synchronous PostCSS `require` carry digests in the stylesheet input evidence.
Layout files and package manifests used for build targets also enter the
bundle metadata. A layout file behind a link that gives it no logical name
stays in the private reuse evidence only. The bundle keeps the absent build
and source candidates of every tried layout as watch inputs. Selected source
contents enter through the module graph and stylesheet inputs.

Under the [Vite adapter](./mokly-vite-adapter.md#replaced-settings), the rule
applies to the file that the project's Vite setup selects, on the head and the
base. It covers a catalogue import, an import in the Vite config file, a
JavaScript import of a package CSS file, and a stylesheet `@import` of a
package CSS file. It also covers missing build targets for modules that Node
loads for the Vite config.

Each bundle starts from a virtual entry, or from one virtual entry for each
[folder graph](./mokly-vite-adapter-folder-graphs.md) of the Vite adapter. A
virtual entry imports each configured entry module and stories file of its
graph, each renderer that runs in its graph, and the selected preview file of
each [Storybook folder](./mokly-storybook.md#storybook-folders) of those
stories files, and each import loads that file. On the esbuild path, the
renderers of all [parts](./mokly-configuration-parts.md) run in the one graph,
and the virtual entry imports each renderer module once. In each folder graph,
the virtual entry defers each renderer import. The compiled recipe of a graph
records the answer of Vite to each import once, by the URL of the import and
its importer. It keeps the answers below a renderer import only when that
renderer compiles. TypeScript `paths` never apply to these imports, in any
attempt of a compile.
Decision: the imports of the virtual entry never follow `paths`, also when a
`paths` key matches the path of a configured file. Imports that follow `paths`
were rejected, because the
[marker rule](./mokly-sidecar-recipes.md#capture-modes) would then have to
count them. Every Serve edit compile would then lose its marker whenever the
sidecar cannot tell whether a key matches, as with an
[unreadable `extends` chain](./mokly-sidecar-extends.md#unreadable-chains).

## Authoring And Evaluation

Bundle parsing ignores each module's package `type` and `tsconfig.json` parse
settings. A source `@jsxImportSource` pragma can select that module's JSX import
source; a tsconfig `jsxImportSource` setting does not. Use the source pragma
when a JSX library requires its own runtime. This parsing policy does not
disable the source-side tsconfig path resolution described above. Under the
[Vite adapter](./mokly-vite-adapter.md#moklys-plugin), the project's Vite
setup decides these parse settings instead. That setup also
[resolves imports](./mokly-vite-adapter.md#replaced-settings), so the
source-side tsconfig path resolution does not apply.

Repository-owned imports of `@mokly/mokly` receive the attributed authoring
facade. Installed dependencies receive the unattributed API. Their JSX
wrapper call sites omit optional catalogue source metadata. The virtual
entry, authoring facade, and JSX shim do not appear as catalogue modules.
The [JSX development shim](./mokly-sidecar.md#bundling) attaches invocation
metadata under the
[instance rules](./mokly-instances.md#optional-invocation-source). Invocation
source file names resolve from the configuration directory before conversion
to repository-relative invocation paths.

On the esbuild path, the core scopes each `*.module.css` stylesheet after
PostCSS. The
[Vite adapter stylesheet rules](./mokly-vite-adapter-styles.md#css-modules)
define the CSS Modules of a Vite compile. The core supplies all class maps
with `cssModules` before `describe` evaluates the bundle.
`cssModules` installs the maps without bundling or reading source files. A
root import and a subpath import of a style library use the same package copy
of its style registry. Wrappers keep the importer's CommonJS default-import interop:
Node's rule for `.mjs` and `.mts` importers, the `__esModule` default otherwise.
The rule matches unwrapped imports in the same Mokly bundle.
A wrapper diagnostic names the importer's logical source path as its location
and the wrapped file's logical name when it describes that module's exports.
Peers resolve from the configuration directory. When `@storybook/react` does
not resolve there, it resolves under the
[framework lookup](./mokly-storybook-main.md#the-framework-lookup). Virtual
modules do not enter the source inventory. CSS Modules in dependencies use the
same logical dependency names as their graph records.
A changed map uses a new evaluation digest and retains the old generation
until its final graph or request releases it.
An evaluation-only change reuses compiled code without another compilation.
Replays never compile the current filesystem for an old generation.

The bundle keeps the authored name of every function and class, also when
two modules declare the same top-level name. A function's `name` and its
stack frame names show the authored name. Decision: names stay authored, so
a module outside a definition's imports cannot change its render. A guide
note alone was rejected, because a cached render could then stay stale.

The sidecar performs no file writes. A resolution diagnostic names the logical module and the
authored importer location. It does not expose another checkout, a dependency
cache, or the bundler's implementation path.

## Compiled Recipes And Release

[Compiled recipes and release](./mokly-sidecar-recipes.md) define the
compiled recipe of each `bundle` result, the capture modes of a `bundle`
request, reuse and identity, released recipes, bundle cache seeding, and the
operation events of a worker.
