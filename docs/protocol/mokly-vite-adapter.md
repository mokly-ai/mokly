# Vite Adapter

Status: A Vite diagnostic still cuts a path at a `)`, and it can keep an absolute path that `:`, `=`, or `|` joins to a path under a known root. The [path boundary item](../../plans/follow-ups/story-reason-path-boundaries.md) gives the rewrite one path-end rule. CI tests only two releases of the `vite` peer range: its floor, Vite 8.1.6, and Vite 8.3.8 of the lockfile. No test runs a newer Vite 8 release. The [version range item](../../plans/follow-ups/vite-version-range-ci.md) decides how CI tests the newest release of the range.

This page extends the [sidecar bundling contract](./mokly-sidecar.md#bundling)
and the [module source rules](./mokly-sidecar-modules.md). It defines the Vite
adapter. The [Storybook setup rules](./mokly-vite-adapter-storybook.md) and the
[folder graph rules](./mokly-vite-adapter-folder-graphs.md) continue it.

## Boundary

The Vite adapter is a second compile path of the `bundle` request. The esbuild
path is the default. When the adapter is off, the esbuild path applies, and no
rule of this page applies. When the adapter is on, Mokly compiles JavaScript
and transforms stylesheets through the project's own Vite setup. The setup is
the Vite configuration that Mokly uses for one side of a comparison.

Decision: an optional adapter uses the project's Vite setup for JavaScript and
stylesheets. Vite is Storybook's default builder, and the adapter replaces
Mokly's copies of that setup. Rejected: esbuild plugins, an adapter for
JavaScript only, Vite for every project, and webpack and Rspack adapters.

## The `vite` Field

The top-level `vite` field of the [configuration](./mokly-configuration.md) is
`true`, `false`, or an object. `true` or an object turns the adapter on.
`false` or no field keeps the esbuild path. The optional `config` field of the
object is a config-relative path to the [optional file](#the-optional-file).
Without `config`, Mokly uses no optional file, as for `renderer` and
`postcss`. `config` follows the path rules of the other
[filesystem fields](./mokly-configuration.md#shape), including the
[traversal rejection](./mokly-configuration.md#validation).

The field is a bundle setting. A change to it gives a new generation and moves
every [render input key](./mokly-watch.md#invalidation-through-the-render-graph).
Each side reads the field from its own configuration.

## Loading Vite

`vite` resolves from the side's configuration directory through the side's
selected installation, as React does under the
[bundling rules](./mokly-sidecar.md#bundling). Mokly ships no Vite.
`@mokly/mokly` declares an optional peer dependency on `vite` that names the
supported range. CI tests that range, and it runs the Vite-dependent adapter cases again at its floor.

When the side cannot load `vite`, `bundle` fails with `bundle-failed`, and its
message names `vite`, as for a missing
[`@storybook/react`](./mokly-sidecar.md#storybook). Decision: a missing `vite`
fails the bundle. A warning and an esbuild compile were rejected, because the
output could then differ from the project's build with no clear failure.

After `vite` loads, a failure to load the setup or to run Vite fails `bundle`
with `bundle-failed`. Its message names the installed Vite version and the
tested range. Decision: Mokly adds no version check. A version check was
rejected, because it adds a new error.

## The Setup

With one [Storybook folder](./mokly-storybook.md#storybook-folders) or none, one setup per side
compiles every entry module, stories file, renderer, and selected preview file.
With a Storybook folder, every JavaScript entry uses [Storybook's merged Vite setup](./mokly-vite-adapter-storybook.md#storybooks-merged-setup).
When the roots name several folders, each folder has its own setup under the [folder graph rules](./mokly-vite-adapter-folder-graphs.md).

Without a Storybook folder, Mokly loads the app setup for every JavaScript
entry. The setup uses the first config in the configuration directory in Vite's
file name order. Vite's defaults apply when there is no file. Mokly loads the
same ES module and CommonJS config files as Vite's default loader.

Decision: with one Storybook folder or none, one setup compiles every
JavaScript entry, and a Storybook folder selects Storybook's merged setup.
Stories then match Storybook, and each module loads once. Rejected: the app
setup for every catalogue, a setup file that the project writes, and two setups.

Mokly loads the setup with Vite's command `serve` and Vite's mode `development`.
Unless the process sets `NODE_ENV`, it is `development` for each setup load,
transform, evaluation, and render, also after a restore. The esbuild path keeps
the inherited value. Unless the setup sets a root, the Vite root is the parent
of the setup's Storybook folder, or the configuration directory without a
folder. Decision: one command and one mode give one render behaviour for Serve,
`build`, and both sides. The development JSX runtime also gives invocation
source. A Vite command and mode that follow the Mokly command were rejected.

### The Optional File

`vite.config` names the optional file. Mokly calls its default export once for
each setup, and the default export returns the setup that Mokly uses, under the
[optional file rules](./mokly-vite-adapter-storybook.md#the-optional-file).

## The Vite Server

Every setup, also one that the optional file returns, runs under these rules:

- Vite runs with no HTTP server, no hot module replacement, no file watcher,
  no dependency pre-bundling, and no pre-transform requests.
- Mokly's use of Vite writes no file, also no temporary config bundle and no
  cache directory.
- Modules run in Vite's server environment, with the resolve options of that
  environment and Vite's server conditions, and with the conditions that
  [Storybook's setup](./mokly-vite-adapter-storybook.md#storybooks-merged-setup) adds.

Each sidecar process runs one Vite server for each setup of its source root.
The plugins of each setup keep the consumer build's trust, as consumer PostCSS
does under the [sidecar security rules](./mokly-sidecar-security.md).

## Mokly's Plugin

Mokly adds its own plugins to every Vite setup. These plugins handle the
items below. Each item keeps its rule from the esbuild path, except the class
map of a CSS Module and the choice of an asset import. Mokly's plugins handle
each import in this list before every plugin of the setup:

- the virtual entry, which exports every entry module, stories file, and
  selected preview file of its graph, and the renderer, deferred in a folder
  graph, under the [module source rules](./mokly-sidecar-modules.md#authoring-and-evaluation);
- the attributed authoring facade for repository-owned importers of
  `@mokly/mokly`, and the unattributed API for installed packages, under the
  same rules;
- Mokly's reserved runtime module: a consumer import of it fails `bundle`;
- `.css` and `.module.css` imports, which give an empty module or the class
  map of the
  [Vite adapter stylesheet rules](./mokly-vite-adapter-styles.md#css-modules),
  and enter the module graph as stylesheets;
- JavaScript asset imports, which give the asset tokens of the
  [asset import rules](./mokly-imported-assets.md#imported-types);
- React, React DOM, and the JSX development shim, under the
  [bundling rules](./mokly-sidecar.md#bundling);
- confinement and logical names, under the
  [source and dependency file rules](./mokly-sidecar-modules.md#source-and-dependency-files);
- consumed bytes and the [module graph](#module-graph).

The setup decides the parse and JSX settings of each module, such as
`tsconfig.json` options. The esbuild
[parsing policy](./mokly-sidecar-modules.md#authoring-and-evaluation) does not
apply. The JSX development shim attaches
[invocation source](./mokly-instances.md#optional-invocation-source) when the
setup emits the development JSX runtime.

## Module Graph

Each module that Vite transforms is a module of the graph. It has the digest of
its consumed bytes and its imports: static imports and re-exports, then dynamic
imports, each in source order, with stylesheets among them. Decision: dynamic
imports come last, because a module evaluates every static import first, as in
the project's own Vite build. The esbuild path's interleaved order was rejected
under the adapter. A file that a query selects, such as `?raw`, `?url`, or
`?react`, counts as its file with its bytes. A plugin's virtual module is not a
module of the graph. The files that it imports count as imports of its importer.

A dependency that the setup externalizes is a module of the graph with the
digest of its resolved file and no imports. Node then loads it and its own
imports at evaluation. A package that a preview
[mocks](./mokly-vite-adapter-storybook.md#mocks) compiles in Vite instead. Files
outside the source root and the selected dependency roots fail closed under the
[confinement rules](./mokly-sidecar-modules.md#source-and-dependency-files). The
diagnostic of a transform or resolution failure names the logical module, the
plugin, and the plugin's message. A failure to load the setup names the Vite
config file or the config import that failed. No Vite diagnostic or `diagnostic`
event shows an absolute path or a virtual module.

## Evaluation And One React Runtime

The [sidecar bundling rules](./mokly-sidecar.md#bundling) say which code
`bundle` runs. `describe` evaluates the virtual entry of each module graph
through Vite's module runner, after `cssModules` installed the class maps.
Each module evaluates once in each module graph that loads it. With one setup,
React and React DOM resolve from the side's configuration directory through
the same lookup as any other import, so a setup alias of `react` or
`react-dom` selects the side's one React runtime. With several setups, one
setup selects it for every graph, under the
[folder graph rules](./mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file).
Every module that Vite runs, every dependency that Node loads for it, the JSX
development shim, and the render use that runtime. Decision: a setup alias
selects React. Forcing the default React and ignoring the alias was rejected,
because the esbuild path also lets the side's aliases select React.

## Recipes And Reuse

A Vite compile returns a
[compiled recipe](./mokly-sidecar-recipes.md#compiled-recipe). So
`restoreGeneration` replays it in another process without a read of a current
source file and without a transform. The toolchain identity also digests the
version and the real path of the Vite package.

A Vite compile records no resolver evidence, because Vite's resolver and plugins
do not report the candidates that they probe. So, under the
[reuse rules](./mokly-sidecar-recipes.md#reuse-and-identity), the
[bundle cache](./mokly-base-cache.md#bundle-entries) never stores a Vite
compile, and a `full` request never reuses it. A `serveEdit` request can reuse a
marked one under the live checks, which include its preview link targets. A Vite
compile emits the [operation event](./mokly-sidecar-recipes.md#operation-events)
`vite`, as an esbuild call emits `esbuild`.

## Replaced Settings

Under the adapter, the setup takes the place of the `postcss` module and of
the `moduleResolution` fields `aliases`, `conditions`, `mainFields`,
`resolveExtensions`, and `loaders`. The setup resolves imports, so Mokly's
[tsconfig `paths` rule](./mokly-sidecar-modules.md#source-and-dependency-files)
does not apply. Decision: the setup replaces these settings, so Mokly keeps no
copy of the project's setup. `packageRoots` still names the dependency roots.
On both sides, the `node_modules` directories of the package roots supplement
the setup's lookup as the last fallback, as on the
[esbuild path](./mokly-configuration-module-resolution.md#module-resolution).
The [workspace package source rule](./mokly-comparison-packages.md#workspace-package-sources)
and `sourcePackages` still apply after the setup selects a file.

Mokly's `"empty"` opt-outs for `.css` and `.module.css` still apply, and they
cover every stylesheet language. `.css` skips every plain and module
stylesheet. `.module.css` skips every module stylesheet.

Under the adapter, each replaced setting that the configuration holds gives
one `vite-replaced-setting` configuration warning, also when its list or map
is empty. `loaders` is the exception: it gives the warning only when it holds
a key other than `.css` and `.module.css`. `{field}` names the setting, such
as `postcss` or `moduleResolution.aliases`. `{keys}` lists the other keys in
lexical order, each JSON-quoted, joined with `, `. The messages are:

```text
setting "{field}" has no effect under the Vite adapter, because the Vite setup replaces it. Remove it, or move it to the Vite setup.
setting "moduleResolution.loaders" has no effect under the Vite adapter for keys {keys}, because the Vite setup replaces them. Remove those keys, or move them to the Vite setup.
```

The [strict rule](./mokly-build-warnings.md#strict-mode) counts the warning.
Decision: a warning names each setting that has no effect, as the
[warnings contract](./mokly-build-warnings.md#scope) does for an ignored
input. Rejected: no warning, a `config-invalid` failure, and Mokly's aliases
after the setup's own aliases, which would give two alias sources.

## Inputs, Serve, And Stylesheets

The [Vite adapter input rules](./mokly-vite-adapter-inputs.md) define the
inputs of a Vite compile, how Serve rebuilds, and the setup of the base side.
The [Vite adapter stylesheet rules](./mokly-vite-adapter-styles.md) define how
the setup transforms each local stylesheet.

## Related Docs

- [Vite adapter inputs](./mokly-vite-adapter-inputs.md) and [stylesheets](./mokly-vite-adapter-styles.md)
- [Vite adapter Storybook setup](./mokly-vite-adapter-storybook.md) and [folder graphs](./mokly-vite-adapter-folder-graphs.md)
- [JavaScript asset imports](./mokly-imported-assets.md)
- [Render sidecar](./mokly-sidecar.md) and
  [sidecar module sources](./mokly-sidecar-modules.md)
- [Compiled recipes and release](./mokly-sidecar-recipes.md)
- [Mokly configuration](./mokly-configuration.md) and
  [imported CSS configuration](./mokly-configuration-imported-styles.md)
- [Imported stylesheet delivery](./mokly-imported-styles.md)
- [Watched catalogue development](./mokly-watch.md)
- [Base source and dependency preparation](./mokly-base-preparation.md)
- [Rust core architecture](../architecture/rust-core.md) and
  [package boundary](../architecture/package-boundary.md)
