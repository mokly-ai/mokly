# Imported Stylesheet Delivery

Status: Under the Vite adapter, a local `@import` after a style rule does not fail yet with an older supported Vite such as 8.1.7. The late import item (`plans/follow-ups/vite-floor-accepts-late-css-import.md`) makes it fail there too. Without the Vite adapter, a stylesheet `@import` can also select the file that a package exports only for the `import` condition, which the resolution rule of this page does not name. The import condition item (`plans/follow-ups/css-import-implicit-import-condition.md`) decides whether that stays. An export target that names one file, such as `./x`, can also select `x.css`, which esbuild refuses. The exact export target item (`plans/follow-ups/css-exact-export-target-tries-more-names.md`) decides whether that stays. Without the Vite adapter, an `@import` does not read a `package.json` that is itself a symbolic link yet, so the main fields and the `exports` of that file do not apply. The linked manifest item (`plans/follow-ups/css-symlinked-manifest-is-not-read.md`) decides which linked manifests Mokly reads.

## Delivery

A configured or component-declared local stylesheet, and CSS that an entry module, a stories file,
or the renderer of a part imports with `import "./theme.css"` or
`import styles from "./card.module.css"`, reach documents one way. Under the
[Vite adapter](./mokly-vite-adapter-styles.md#stylesheet-transforms), the
rules of this page for `.css` and `.module.css` imports cover each of Vite's
stylesheet languages. So `import "./theme.scss"` and
`import styles from "./card.module.scss"` reach documents the same way. Mokly
bundles each delivery root into one stylesheet on `lightningcss`, resolves its
`@import` chain and `url()` assets, and delivers the stylesheet and its
verified assets under the `static/mokly-generated/` namespace. A configured HTTP(S) URL is linked
unchanged and never fetched. The sources stay private. This contract extends
[imported CSS configuration](./mokly-configuration-imported-styles.md),
[rendering](./mokly-rendering.md), and [source protection](./mokly-source-protection.md).
[Exact diagnostics](./mokly-imported-styles-errors.md) are normative. The
[CSS Modules](./mokly-imported-styles-modules.md), [PostCSS](./mokly-imported-styles-postcss.md),
[assets](./mokly-imported-styles-assets.md), and
[later graph route](./mokly-imported-styles-graph-routes.md) pages continue it.

The selected file, not the written name, makes an import a stylesheet import,
as when an alias or a package export selects a `.css` file. Under the Vite
adapter, a query can select a [stylesheet value](./mokly-vite-adapter-styles.md#stylesheet-values).

An import of a plain `.css` file with the import attribute `{ type: "css" }`,
a CSS module script, is a stylesheet import like the same import without the
attribute. Its CSS reaches the document as a document stylesheet, and the
imported value is an empty object, not a `CSSStyleSheet`. Decision: Mokly
accepts such an import. Rejected: a failure, as in esbuild, because the styles
still reach the document. Rejected: a `CSSStyleSheet` value, because Mokly
renders in Node, which has no CSS object model.

## Routes And Ownership

The routes are relative to the `static/mokly-generated/` namespace of the
[artifact path contract](./mokly-artifact-paths.md):
`styles/<root module path>.css` for the bundle of a module root,
`styles/<stylesheet path>` for the bundle of a configured or
component-declared local stylesheet, and `assets/<asset path>` for an asset.
Each of these paths is the repository-relative path of the file, or the
[logical name](./mokly-sidecar-modules.md#source-and-dependency-files) of a
dependency file, in the route form below. The module extension is kept before
`.css`: `src/home.mockup.tsx` delivers `styles/src/home.mockup.tsx.css`, and
the configured `design/base.css` delivers `styles/design/base.css`. The two
forms can give one route. For example, the stylesheet of the entry module
`src/a.tsx` delivers at `styles/src/a.tsx.css`. A configured or declared
stylesheet `src/a.tsx.css` delivers at the same route. Such a pair fails with
the [route collision diagnostic](./mokly-imported-styles-errors.md#build-build-invalid).
Under the
[Vite adapter](./mokly-vite-adapter-styles.md), a configured or declared
stylesheet whose path does not end in `.css` delivers at its route plus
`.css`, as a module root does: `design/base.scss` delivers
`styles/design/base.scss.css`. Decision: such a route ends in `.css`, because
a static host chooses the MIME type from the file extension. Under the
adapter, the configured stylesheets `design/base.scss` and
`design/base.scss.css` thus share one route. Such a pair fails with the
[route collision diagnostic](./mokly-imported-styles-errors.md#build-build-invalid).
`styles` and `assets` are reserved as the
first segment of document routes. [No Writes](./mokly-runtime.md#no-writes) lists the files that commands write into the repository.
Serve answers the routes through
[generation delivery](./mokly-imported-styles-assets.md#validation-and-the-render-cache),
`build` writes them into its
output directory, publish uploads that output, and the base side of a
comparison bundles the base commit's sources the same way under the
[dependency tiers](./mokly-comparison.md#sides).

In the route form, each path segment that starts with a dot is written as
`dot-` and the rest of the segment. In this base form, every other segment
stays the same; the route of a
[later graph](./mokly-imported-styles-graph-routes.md#routes-of-later-graphs)
also escapes its folder. So
`.storybook/preview.tsx` delivers `styles/dot-storybook/preview.tsx.css`, and
the file with Mokly's logical name `node_modules/.mokly-roots/1/pkg/icon.svg`
delivers `assets/node_modules/dot-mokly-roots/1/pkg/icon.svg`. A source path, a
logical name, and a diagnostic that names either keep the dot. A route in
this form can equal the route of another file, such as a file in a real
`dot-storybook` folder. Such a pair of bundles fails with the
[route collision diagnostic](./mokly-imported-styles-errors.md#build-build-invalid),
and such a pair of asset files fails under the
[collision rule](./mokly-artifact-paths.md#layout) of the output inventory.
Decision: the `dot-` form keeps routes readable, and it passes static hosts
that skip dot folders and the
[private-file rule](./cloud/publication-plan-validation.md#hosting-policy)
of Mokly Cloud. Dot segments in routes were rejected, because such hosts and
Mokly Cloud refuse them. A leading `_` was rejected, because static hosts such
as Jekyll also skip it. The accepted cost is that such a route does not copy
its exact source path.

Under the Vite adapter, a renderer module can deliver one
[bundled renderer stylesheet](./mokly-vite-adapter-styles.md#folder-graphs)
for each graph that bundles a copy of it. The first such graph delivers it at
the route of the renderer module, and each later one at a
[route that names its setup](./mokly-imported-styles-graph-routes.md#routes-of-later-graphs).

Each route segment in the route form starts with a letter, digit, underscore,
or hyphen; later characters may also be a dot or a tilde. Windows device-name
stems and trailing dots are invalid. A root module whose file or directory
name cannot form a route fails with the catalogued message, even when the
entry declares a valid `path`: the `path` override changes entry identity
only, never the stylesheet route. Portable module and stylesheet paths give
identical routes on every platform.

## Roots, Collection And Deduplication

The delivery roots are each configured or component-declared local stylesheet,
the renderer module of each part, each [preview
file](./mokly-storybook.md#storybook-folders) that reaches CSS, and every entry
module and stories file that reaches CSS, sorted by repository-relative POSIX
path within each kind. A renderer module is one root, also when several parts
name it. Under [folder
graphs](./mokly-vite-adapter-folder-graphs.md#folder-graphs), it is one root for
each graph whose copy of its stylesheet a document links, under the [adapter's
rule](./mokly-vite-adapter-styles.md#folder-graphs). There are no other delivery
roots. A local stylesheet root has that file as its only direct stylesheet;
nothing is pruned from it or by it. A module that exports only a folder record
is still a root. Two entries that share a stylesheet each deliver it in their
own bundle. When no root reaches CSS, the catalogue has no stylesheet node.

Each delivery root has one owner part, under the
[owner part rule](./mokly-configuration-imported-styles.md#stylesheet-inputs).
The PostCSS module of the owner part transforms the root under the
[bundling rules](#bundling). Under the Vite adapter, the
[adapter's stylesheet rules](./mokly-vite-adapter-styles.md#stylesheet-transforms)
give the setup of each root.

The sidecar's [`bundle` call](./mokly-sidecar.md#bundling) reports the module
graph. A preview root uses the graph name from its [selection
record](./mokly-sidecar-recipes.md#preview-selection), a renderer root its renderer name, and an
entry root the path of its file, under the [module name rules](./mokly-renderer-stylesheets.md#renderer-names). The core reads
each root's stylesheet imports in first-reachability depth-first order of the
JavaScript imports, including re-exports and dynamic imports, with modules and
stylesheets keyed by their resolved logical path, so one root lists a file at
most once. A CSS import may resolve inside the source root or a selected
dependency root. A package stylesheet uses its stable dependency name, such as
`node_modules/pkg/style.css`, on both sides. The binary reads it from that
installation and excludes it from catalogue sources. Repository packages use the
side's mapped copy under the [sidecar module rules](./mokly-sidecar-modules.md).
An import outside all allowed roots fails at the authored importer. A diagnostic
names the logical module and never shows a virtual module or an absolute path.

The core then resolves nested local `@import`s, quoted and `url()` forms, to
form each root's complete stylesheet closure. The closure of a renderer or of a
preview file includes its top-level stylesheets. Before a preview root or an
entry root is bundled, the files of a renderer's closure are removed from the
root's direct list and from every depth of its `@import` tree, and an excluded
nested `@import` is removed before PostCSS runs; nothing is pruned by selector
or by emitted text. An entry module root and a stories file root remove only the
closure of the renderer of their own part. A preview root removes only the files
that the closures of the renderers of all parts with its Storybook folder hold,
so each story still links a renderer stylesheet with each removed file. A
stories file root also drops every file of its preview's closure in the same
way. Thus a renderer that imports `tokens.css` and `dark-theme.css` never sees
`tokens.css` reappear through the component CSS of an entry of its part. The
first linked root wins across the renderer, the preview, and the entry; within
one root, JavaScript first reachability wins, and a repeated CSS `@import` keeps
CSS's last-position rule. A file shared by two entry roots is not suppressed.
Both removals drop a plain stylesheet under each path of its physical file, such
as a package link, and a CSS Module only when the bundle of the renderer or of
the preview has a class map for the same path. So two roots can each deliver a
copy of one CSS Module file, and the later copy supplies the scoped selectors of
its own path.

Decision: a stories file root drops the files that its preview delivers,
because Storybook loads each CSS module once, and the renderer rule does the
same. A second copy in the stories file's stylesheet was rejected. Decision: a
CSS Module counts as delivered by an earlier bundle only under a path that has
a class map in that bundle, because JavaScript uses the class map of its own
path. Dropping it under another name was rejected, because the story or entry
would then lose its scoped selectors.

Remote `@import`s, `"https://..."` and `url("https://...")`, stay external:
never fetched, never inventoried. Prelude imports are placed at the start of
the bundle in their order; a local `@import` after a style rule fails at its
authored file.

Under the Vite adapter, the
[import rule of the adapter](./mokly-vite-adapter-styles.md#imports-inside-stylesheets)
replaces the resolution and the pruning of nested imports in this section.
Under folder graphs, each root removes the closure of a renderer in its own
graph, under the
[folder graph rule](./mokly-vite-adapter-styles.md#folder-graphs) of the
adapter.

`@import` resolution prepends `style` to the consumer's [conditions](./mokly-configuration-module-resolution.md#conditions) and main
fields, or to `main,module` when the consumer sets no main fields, because no default includes `style`.
Package `exports` follow esbuild's key and path rules, and an import fails when its active target is `null` or not a path inside the package.
When no export matches, or its path is malformed or absent, lookup goes on to outer package folders. A base with working-tree
dependencies can need the outer copy after an upgrade. Rejected: esbuild's stop at the nearest package.
Every other module resolution setting, including aliases, package roots, extensions, and
the symlink policy, is shared with the JavaScript graph. As in esbuild, an `@import` tries no script, JSON, or text extension. In a folder, it tries the files that the main fields of the folder's own `package.json` name, then the `index` file, with the other extensions. When they leave out `.css`, `index.css` counts only when no other path of the whole lookup gives a file. For a folder that a package export selects, `index.css` is the only choice, unless the export key ends with a slash and has no `*`. The stylesheet pass evaluates no consumer JavaScript.
HTML-only comparison uses working-tree package stylesheets on both sides
and warns when dependency identities differ under the
[HTML dependency policy](./mokly-comparison.md#html-package-styles).
An aliased `@import` skips relative-file lookup; a plain bare `@import` first
tries a relative URL from the importing stylesheet's directory, then Node
package lookup from that directory. As in esbuild, both start from the directory of the stylesheet's real path. So when `node_modules/ui` links to `packages/ui`, `../base.css` in that package names `packages/base.css`, never `node_modules/base.css`, and `theme/x.css` names `packages/ui/node_modules/theme/x.css` before `node_modules/theme/x.css`. On the base side, a committed link leads to its target in the base commit, never to the target that it has in the working tree. After the folders above the real path come the selected dependency roots. When the same import from the written path gives the same file, the file keeps the name of that path, because routes and scoped class names use it. Decision: for a package lookup, the copy from the written path also stays when both copies are the same version of a package, the file has the same bytes in both, and no asset route can name the folder of the real one, as in pnpm's store, because its images would fail the build. It also stays when the lookup from the real path gives no file. Otherwise, a link outside `node_modules` on the real path gives no file. As in esbuild, a path from that directory that ends in `/` names a folder only, and a path that starts with `.` also does when its last segment is `.` or `..`. As in esbuild, a stylesheet can import its own package by name. Its own package is the folder of the nearest `package.json` above its real path, or above the configuration directory for an aliased import. When that manifest has the imported name and `exports`, only this package can give the file: an import that its `exports` do not match fails, also when an installed copy has the file. A manifest without a name or without `exports` changes nothing, and no manifest above it counts. Stylesheets do not follow TypeScript mappings, which esbuild tries first. So when the nearest `tsconfig.json`, else `jsconfig.json`, outside `node_modules` sets `paths`, `baseUrl`, or `extends`, or is unreadable, an installed file still wins over the own package, and its lookup starts from the written path. Decision: such an import does not go on to an installed copy, because the manifest and the stylesheet come from the same side of a comparison.

## Bundling

A root's stylesheet is built again when its stylesheet sources, its assets,
the PostCSS module of its owner part, or the resolution settings change. Under
the Vite adapter, the
[inputs of a Vite compile](./mokly-vite-adapter-inputs.md#inputs-and-serve)
take the place of the PostCSS module in this rule. For each stylesheet of the closure the core reads the text from the working tree,
or from a Git blob on the base side, with package inputs read from the
selected dependency root; runs the PostCSS plugins of the root's owner part
through the sidecar's `processCss` when that part names a `postcss`
module; scopes a `*.module.css` file under the
[CSS Modules contract](./mokly-imported-styles-modules.md); and then bundles
the root on `lightningcss`: `@import`s inlined in prelude order, `url()`
references rewritten to asset routes, no minification, no source maps, no
syntax lowering, no vendor prefixing, and one trailing newline. Under the
[Vite adapter](./mokly-vite-adapter-styles.md#stylesheet-transforms), the
setup's transform takes the place of the `processCss` step and of the scoping
step. `lightningcss` reprints the stylesheet, so an authored comment may be
dropped. Repeated
builds with the same inputs and deterministic plugins give byte-identical
output; plugin determinism is the consumer's responsibility. The plain and the
module form of a stylesheet differ only in their scoped names. Under the
[Vite adapter](./mokly-vite-adapter-styles.md#css-modules), the module form
can also use the features of Vite's CSS Modules, such as `@value`, `:export`,
and a `composes` from another file. A module form that uses them differs from
the plain form in more than its scoped names.
Mokly supports at least 32 levels of nested rules, at-rules, selector
functions, and value functions. A deeper stylesheet can exceed the CSS
parser's recursion limit and stop the process. Decision: Mokly accepts this
parser limit. A nesting bound was rejected because real stylesheets nest far less deeply.

Changes analyses the delivered stylesheets, not the sources, under
[CSS change attribution](./mokly-css-attribution.md); equal normalized
before and after rule tuples join copies across roots under the
[membership rule](./mokly-css-attribution-rules.md). Private CSS inputs are
rebuild inputs only.

## CSS Modules And Import Loaders

See the [CSS Modules contract](./mokly-imported-styles-modules.md) for
rename-only scoping, composition, exports, and import loaders.

## PostCSS And Dependency Inventory

See the [PostCSS contract](./mokly-imported-styles-postcss.md) for module
loading, transform order, and reported dependencies.

The contract continues in
[Imported Stylesheet Assets And Delivery](./mokly-imported-styles-assets.md).
