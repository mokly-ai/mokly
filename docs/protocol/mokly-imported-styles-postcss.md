# Imported Stylesheet PostCSS And Dependency Inventory

This is the PostCSS and inventory companion to the
[imported stylesheet contract](./mokly-imported-styles.md).
[Exact diagnostics](./mokly-imported-styles-errors.md) apply throughout. Under
the [Vite adapter](./mokly-vite-adapter-styles.md#stylesheet-transforms), the
Vite setup takes the place of the `postcss` module of each part.

## PostCSS Module

The optional `postcss` field of a
[part](./mokly-configuration-parts.md#part-fields) names a regular `.ts`,
`.mts`, `.js`, `.mjs`, or `.cjs` module inside the repository, relative to the
[base folder](./mokly-configuration-parts.md#paths) of the part; there is no
discovery. The module default-exports a non-array object whose
`plugins` is an ordered array of PostCSS 8 plugins, that is instances,
uncalled creators with `postcss: true`, plain plugin functions, and objects
with a `postcss` factory, or an insertion-ordered record that maps package
names to plain option objects. `map` is accepted and ignored; Mokly emits no
source maps. Any other key, a missing or invalid `plugins`, an escaping path,
or a failed package resolution fails configuration. PostCSS normalizes array
elements; a normalization failure maps to the indexed diagnostic.

The sidecar loads each module under its
[consumer PostCSS rules](./mokly-sidecar.md#consumer-postcss): once for each
pair of explicit stylesheet context and module, in a fresh isolated module
context. The plugins are instantiated once and reused for every stylesheet
that the module transforms in that context. So a stateful plugin cannot keep
candidates across contexts, modules, or watched rebuilds. The PostCSS modules
of all parts share the one [context](./mokly-sidecar-postcss.md#contexts) of
each graph preparation. With each request, the core supplies the context id,
the module of the root's owner part, the source root, repository roots, and
resolution settings.
`disposeContext` releases that context independently of bundle generations. The sidecar
bundles the module's local imports with esbuild, resolves every bare package
import from its importer with Node's `import` conditions and the
[authored conditions](./mokly-configuration-module-resolution.md#conditions),
and externalizes it, so plugin packages and native bindings run unbundled from the consumer's
`node_modules`; a record-form package name resolves the same way from the
module's directory. `import.meta.url`, `import.meta.dirname`, and
`import.meta.filename` of each bundled local source are rewritten to that
source's real location. `import.meta.resolve` of each local source gives the
address that Node gives there, with Node's `import` conditions only. On the
base side, an address of a repository file or a selected dependency is one of
that side. A workspace package without a build gives its source. CommonJS modules and local `.cts` helpers use
`require` conditions, keep Node built-ins, and receive `require`,
`__dirname`, and `__filename` rooted at the real module path. The module's
local imports are private, watched stylesheet inputs in the source
inventory; a change rebuilds the stylesheet bundles. Repository-owned configuration, plugins, presets, and local helpers resolve
through the side's repository-root mapping, including record-form packages,
static imports, dynamic imports, and module-bound CommonJS requires. Linked
workspace packages are bundled from the mapped source copy; installed
packages stay unbundled. The [module rules](./mokly-sidecar-modules.md) own
confinement and dependency names. A synchronous require of
a repository source, such as a require with a computed name, selects a file in
the order of the [path requests](#path-requests-of-synchronous-requires). An
`import()` in a module that such a require loads finds a package from that
module first, and then from Mokly. Only `postcss` is there always the copy that
processes the stylesheet. On the base side of a comparison the module
runs with the base commit's sources and selected dependencies
under the [dependency tiers](./mokly-comparison.md#sides).

## Repository Files That Node Loads On A Base

Node loads each installed package, and an `import()` with options of a
repository file. On the base side, the repository mapping also applies to each
`import`, `import()`, `require`, and `require.resolve` of these modules. A
package import of a file in the base sources uses the selected installation. The
`exports` and `main` of a workspace package on the base select its file. The
head uses Node alone.

Node gives a file of the working tree, and the base loads the first of these:

1. The ignored build of an unchanged workspace package, when a package name
   reaches it and the base lacks it. The package is unchanged when the working
   tree holds equal bytes for each file of the package folder in the base. The
   workspace packages that its manifest names must be unchanged too, because a
   build can hold their code.
2. The base file with the same path, or the source of the build under the
   [source rule](./mokly-comparison-packages.md#workspace-package-sources). A
   TypeScript source can name the JavaScript file beside it, as in a
   [path request](#path-requests-of-synchronous-requires).
3. The file of the working tree that code in this process wrote with `node:fs`.
4. The file of the working tree that Git ignores, or that only a nested
   checkout or a submodule has. No commit of the repository has it. For a build
   that a package name reaches, only its own package must be unchanged.

Otherwise, the load fails with Node's code for a missing module, so a package
can handle an optional file. So does a file that only the head commit has, or
that is new and not ignored, also when an unchanged build asks for it. For a
changed package without a build, the message names the package, the first changed
file, and `moduleResolution.sourcePackages`. Node loads no `.tsx` or `.jsx` file.

The files that decide this are [read evidence](./mokly-sidecar-postcss.md#read-evidence)
of the base: the loaded file, the compared files, and the ignore files. The
head gives the [`ignored-module` warning](./mokly-comparison-packages.md#ignored-modules)
for an ignored file, because Changes can miss a difference there.

Four limits apply. A package that reads an ignored file with `node:fs` finds no
file in the base. A tool that finds a build itself and loads it by its path gets
it also from a changed package. A repository link gives its target of the working
tree. Serve does not see a new `.gitignore` in a folder without one.

Decision: an unchanged package keeps the build of the head, so a source that only
a bundler can read does not stop Changes. Rejected: the build of a changed
package, which hides the change, and the rule of the
[Vite adapter](./mokly-vite-adapter-installed-packages.md), which refuses each
ignored file, so that a project loses Changes without a wrong file.

## Path Requests Of Synchronous Requires

A path request is a relative or an absolute path in a synchronous `require`
or `require.resolve` of a repository source. Node's own lookup comes first, so
a file that Node finds keeps its place. When Node finds no file, Mokly tries
these candidates, in this order. A request that ends in `.json` or `.node`
names no script and keeps Node's error.

1. The path with each resolve extension that ends in a script extension, in
   the configured order. Then the TypeScript name of a JavaScript path, as
   esbuild gives it, such as `label.ts` and `label.tsx` for `label.js`. Then a
   `.js`, `.mjs`, or `.cjs` path with its extension replaced by each of these
   resolve extensions, except `.js`, `.mjs`, and `.cjs`. A path that ends in
   `/`, `.`, or `..` skips this step.
2. The `main` target of the `package.json` of the folder, as a file and then
   as a folder with an index file.
3. The index file of the folder, with each of these resolve extensions.

A candidate must be a regular file whose real path is a repository source of
the side, and its written path must be under the real path of the source root.
The request keeps Node's error when no candidate matches. A path request never
maps a build folder to a source folder. It tries only the folder of the
requiring file, or each folder of the `paths` option in turn.

Decision: Node's lookup comes first, so a source that loads without this rule
keeps its files. The order of the PostCSS bundler for every request was
rejected, because it can select another file than Node.

## Transform

The core calls `processCss` once per distinct effective stylesheet input,
with `from` set to the physical source path and `map: false`, after
renderer-exclusion pruning and before CSS Modules scoping and `lightningcss`
bundling. The effective input is the source path, the set of local prelude
imports pruned from that file for this root, and the PostCSS module of the
root's owner part. The same file with different pruning or another module is
a distinct input, and equal inputs are processed once per generation. Mokly
supplies PostCSS; the consumer supplies the
plugins and their versions. The request has the sidecar's `processCss`
deadline. A plugin that throws fails with the catalogued diagnostic; a
sidecar crash, timeout, or protocol error uses the sidecar's fail-closed
codes.

In the text that the plugins receive, each kept `@import` that the
[workspace package source rule](./mokly-configuration-imported-styles.md#workspace-package-imports)
maps to a source names that source by a path. Its `layer()`, `supports()`,
and media parts stay. An import keeps its authored name when the path holds
`#`, `?`, `"`, `\`, or a control character, or starts with `//`, because plugin
resolvers misread such a path. Every other import, `@reference`, and `@config`
keep their authored names. An import that the plugins leave in the output gets its
authored name again. Decision: the plugin reads the selected source at its
own path, so the relative URLs and `@source` paths of that source stay
correct. Rejected: the text of the source in place of the import, because it
breaks those paths.

A plugin can inline nested local `@import`s from disk and bypass pruning. For
each processed input, the core walks the kept local prelude-import tree with
the stylesheet resolver, without running plugins. When an excluded renderer
file is reachable at depth two or more through a kept intermediate file and
a plugin reports that excluded file as a `dependency`, the build fails with
the nested-import diagnostic before the inventory checks; it never silently
duplicates the file. The diagnostic names the intermediate file that imports
the excluded file, which for a deeper chain is its direct importer. When no
plugin reports it, the bundler prunes it at the nested file as usual. Under
the Vite adapter, this check does not run, as the
[import rule of the adapter](./mokly-vite-adapter-styles.md#imports-inside-stylesheets)
says.

## Dependency Inventory

`processCss` returns the plugins' `dependency` and `dir-dependency`
messages. A `dependency.file` or `dir-dependency.dir` that is not absolute is
relative to its stylesheet. A physical path that a plugin reports under a
symlinked repository root is translated to the logical root, and the real
alias is kept for confinement and privacy checks. Reports outside the
repository's physical root or physically under `node_modules` are ignored
before normalization. A logical `node_modules` symlink into an in-repository
workspace package is different: its physical source and its logical alias
stay inventoried as exact required inputs, including CSS `url()` assets, and
a change to either path rebuilds.

For a directory message, the core walks regular files from the reported
directory with the discovery walk's denied directory list, does not honour
`.gitignore`, and matches each path relative to the reported directory with
its `glob` pattern, or `**/*` when absent, with `dot: true` and
case-sensitive matching. The reported in-repository directory must exist and
be a directory even when it matches no file. The walk skips
`node_modules`, denied trees, and paths outside the repository, and never
follows a symlink below the reported directory; the reported directory itself
may be an in-repository symlink to an in-repository directory, whose matching
files keep both aliases. An allowed directory is registered for watching
additions as well as its current matching files.

An explicit `dependency.file` is an exact required input: an existing file
under `dist`, `target`, `coverage`, `test-results`, `playwright-report`, or
`.context` stays inventoried and watched, while a broad directory scan still
prunes those trees. Every reported file joins the source inventory of the
[source protection contract](./mokly-source-protection.md) and the watch
set. A reported file becomes a protected input, so a document that
references it
as a public file fails with the protected-target diagnostic of the
[referenced closure](./mokly-public-closure.md), whose reason names the
plugin and the Tailwind exclusion. The in-repository regular files are then
validated: a malformed message and a missing explicit file fail as the
catalogue states, and among missing inputs, exact files come before
directories. Diagnostics and inventory order compare paths by UTF-16 code
units without locale collation.

## Tailwind

Tailwind v4 recursively inlines local imports even without a Tailwind
directive, reports inlined and scanned files as dependencies, and reports
scanned directories with extension globs. Its default `base` is the process
working directory, its default `optimize` follows
`NODE_ENV === "production"`, and its default `transformAssetUrls` rebases
assets from inlined files. For reproducible output, prefer
`tailwindcss({ base: import.meta.dirname, optimize: false })`, or
`@import "tailwindcss" source(none)` with explicit `@source` paths.
`@source not "<path relative to the stylesheet>"` excludes direct scans of a
directory, but an ancestor directory dependency may still report a glob that
matches files that documents reference as public assets; exclude the
reported ancestor, or use
`source(none)` with explicit authored trees. Mokly never silently skips an
otherwise public matching file because Tailwind did not list it
individually. A component or CSS Module that needs Tailwind context but not
emitted CSS uses `@reference`; when the renderer of the entry's part already
delivers Tailwind, the entry's direct Tailwind import is pruned and `@apply`
needs `@reference`.

## Dependency Retention

Processed CSS and its dependency metadata count toward the PostCSS cache's
64 MiB byte bound; an oversized result is returned without cache retention.
A stylesheet bundle is reused across preparations while its sources, its
assets, each plugin-reported file, the file list and the file contents of each
reported directory, its private PostCSS read evidence, and the files, candidates,
and directories that resolve its imports are unchanged. Decision:
the private evidence of one PostCSS context is kept and checked once for all
bundles of that context. A larger stylesheet cache bound was rejected, because
a copy of that evidence in each bundle fills any fixed bound at a few hundred
stylesheet roots.
