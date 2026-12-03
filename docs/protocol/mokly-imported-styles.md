# Imported Stylesheet Delivery

## Delivery

A configured or component-declared local stylesheet, and CSS that an entry module, a stories file,
or the renderer module imports with `import "./theme.css"` or
`import styles from "./card.module.css"`, reach documents one way. Under the
[Vite adapter](./mokly-vite-adapter-styles.md#stylesheet-transforms), the
rules of this page for `.css` and `.module.css` imports cover each of Vite's
stylesheet languages. So `import "./theme.scss"` and
`import styles from "./card.module.scss"` reach documents the same way. Mokly
bundles each delivery root into one stylesheet on `lightningcss`, resolves its
`@import` chain and `url()` assets, and delivers the stylesheet and its
verified assets under the `static/mokly-generated/` namespace. A configured HTTP(S) URL is linked
unchanged and never fetched. The sources stay private. This contract
extends [imported CSS configuration](./mokly-configuration-imported-styles.md),
[rendering](./mokly-rendering.md), and
[source protection](./mokly-source-protection.md).
[Exact diagnostics](./mokly-imported-styles-errors.md) are normative. The
[CSS Modules](./mokly-imported-styles-modules.md),
[PostCSS](./mokly-imported-styles-postcss.md), and
[assets](./mokly-imported-styles-assets.md) pages continue it.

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
first segment of document routes. Nothing is written into the repository:
Serve answers the routes through
[generation delivery](./mokly-imported-styles-assets.md#validation-and-the-render-cache),
`build` writes them into its
output directory, publish uploads that output, and the base side of a
comparison bundles the base commit's sources the same way under the
[dependency tiers](./mokly-comparison.md#sides).

In the route form, each path segment that starts with a dot is written as
`dot-` and the rest of the segment. In this base form, every other segment
stays the same; a later renderer route, below, also escapes its folder. So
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
[private-file rule](./cloud/publication-upload-validation.md#hosting-policy)
of Mokly Cloud. Dot segments in routes were rejected, because such hosts and
Mokly Cloud refuse them. A leading `_` was rejected, because static hosts such
as Jekyll also skip it. The accepted cost is that such a route does not copy
its exact source path.

Under [folder graphs](./mokly-vite-adapter-folder-graphs.md#folder-graphs),
each graph that renders a screen or a component has its own
[bundled renderer stylesheet](./mokly-vite-adapter-styles.md#folder-graphs).
The first such graph delivers it at the route of the renderer module. Each
later one delivers it at `styles/<folder path>/<renderer module path>.css`.
`<folder path>` is the repository-relative path of the Storybook folder of the
graph. The renderer module path takes the base form. Each folder segment
takes the base form when that form satisfies the segment rule below, with the
[npm scope segment rule](./mokly-imported-styles-assets.md#assets-links-and-delivery),
at its position. Otherwise it is written as `x~` and the lowercase hexadecimal
of the UTF-8 bytes of the source segment, which decodes back to that segment.
So with the renderer `src/renderer.tsx`, the folders `packages/ui/.storybook`
and `packages/@acme/ui/.storybook` deliver
`styles/packages/ui/dot-storybook/src/renderer.tsx.css` and
`styles/packages/x~4061636d65/ui/dot-storybook/src/renderer.tsx.css`. A real
directory whose name equals an escaped form keeps its name. A route of a later
graph can thus equal another route, and such a pair fails with the
[route collision diagnostic](./mokly-imported-styles-errors.md#build-build-invalid).
Decision: the route of a later graph names its Storybook folder, and such a
route appears only when two graphs render screens or components. Decision: a
folder segment that cannot form a route takes the escape, so every folder path
satisfies the segment rule and no route that formed without it changes. The
escape starts with a letter and holds only letters, digits, and `~`, so it
also satisfies the asset segment rule. Rejected: a build failure, because a
valid folder path then stops the build. Rejected: a route that numbers the
later graphs, because a new or removed Storybook root then moves routes.
Rejected: one route for all graphs whose bundles are equal, which makes a
route depend on the CSS.

Each route segment in the route form starts with a letter, digit, underscore,
or hyphen; later characters may also be a dot or a tilde. Windows device-name
stems and trailing dots are invalid. A root module whose file or directory
name cannot form a route fails with the catalogued message, even when the
entry declares a valid `path`: the `path` override changes entry identity
only, never the stylesheet route. Portable module and stylesheet paths give
identical routes on every platform.

## Roots, Collection And Deduplication

The delivery roots are each configured or component-declared local stylesheet,
the configured renderer module, under folder graphs once for each graph that
renders a screen or a component, each
[preview file](./mokly-storybook.md#storybook-folders) that reaches CSS, and
every entry module and stories file that reaches CSS,
sorted by repository-relative POSIX path within each kind. There are no
other delivery roots. A local stylesheet root has that file as its only
direct stylesheet; nothing is pruned from it or by it. A module that exports
only a
folder record is still a root. Two entries that share a stylesheet each
deliver it in their own bundle. When no root reaches CSS, the catalogue has no
stylesheet node.

The sidecar's [`bundle` call](./mokly-sidecar.md#bundling) reports the module
graph. A preview root uses the logical graph name from its
[selection record](./mokly-sidecar-recipes.md#preview-selection). The core
reads each root's stylesheet imports in first-reachability depth-first
order of the JavaScript imports, including
re-exports and dynamic imports, with modules and stylesheets keyed by their
resolved logical path, so one root lists a file at most once. A CSS import may resolve inside the source root or a selected dependency
root. A package stylesheet uses its stable dependency name, such as
`node_modules/pkg/style.css`, on both sides. The binary reads it from that
installation and excludes it from catalogue sources. Repository packages
use the side's mapped copy under the
[sidecar module rules](./mokly-sidecar-modules.md). An import outside all
allowed roots fails at the authored importer. A diagnostic names the logical
module and never shows a virtual module or an absolute path.

The core then resolves nested local `@import`s, quoted and `url()` forms, to
form each root's complete stylesheet closure. The closure of the renderer or
of a preview file includes its top-level stylesheets. Before a preview root or
an entry root is bundled, every file of the renderer's closure is removed from
the root's direct list and from every depth of its `@import` tree, and an
excluded nested `@import` is removed before PostCSS runs; nothing is pruned by
selector or by emitted text. A stories file root also drops every file of its
preview's closure in the same way. Thus a renderer that imports `tokens.css`
and `dark-theme.css` never sees `tokens.css` reappear through an entry's
component CSS. The first linked root wins across the renderer, the preview,
and the entry; within one root, JavaScript first reachability wins, and a
repeated CSS `@import` keeps CSS's last-position rule. A file shared by two
entry roots is not suppressed. Both removals drop a CSS Module only when the
bundle of the renderer or of the preview has a class map for the same path.
So two roots can each deliver a copy of one CSS Module file, and the later
copy supplies the scoped selectors of its own path.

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
Under folder graphs, the
[folder graph rule](./mokly-vite-adapter-styles.md#folder-graphs) of the
adapter also sets which roots remove the files of a renderer's closure.

`@import` resolution prepends `style` to the consumer's conditions and main
fields, or to `main,module` when the consumer sets none, because the `style`
export condition and the `style` main field are not selected by default.
Every other module resolution setting, including aliases, package roots,
extensions, and the symlink policy, is shared with the JavaScript graph. The
stylesheet pass evaluates no consumer JavaScript.
HTML-only comparison uses working-tree package stylesheets on both sides
and warns when dependency identities differ under the
[HTML dependency policy](./mokly-comparison.md#html-package-styles).
An aliased `@import` skips relative-file lookup; a plain bare `@import` first
tries a relative URL from the importing stylesheet's directory, then Node
package lookup from that directory.

## Bundling

A root's stylesheet is built again when its stylesheet sources, its assets,
the PostCSS module, or the resolution settings change. Under the Vite adapter,
the [inputs of a Vite compile](./mokly-vite-adapter-inputs.md#inputs-and-serve)
take the place of the PostCSS module in this rule. For each stylesheet of the closure the core reads the text from the working tree,
or from a Git blob on the base side, with package inputs read from the
selected dependency root; runs the consumer's PostCSS plugins
through the sidecar's `processCss` when the configuration names a `postcss`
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

Each render generation keeps the text of the stylesheets that it delivers,
compressed and with their digests, until the generation ends. It keeps at most
64 MiB of compressed text. In the order of the delivery roots, a text that does
not fit the rest of that bound stays out, and a later text that fits stays in.
When the [render cache](./mokly-runtime.md#render-graph-and-cache) drops the
bytes of a kept stylesheet, a later read takes them from the kept text and does
not build the stylesheet again. A read of a stylesheet whose text stays out can
build that stylesheet again after the render cache drops its bytes. A
[comparison capture](./mokly-comparison-capture.md) uses the kept text of its
generation as its own copy of each kept stylesheet. So the generation and its
capture share one copy, and the capture charges that copy to its bound in
full. The kept text changes no output byte, warning, or failure.
Decision: each generation keeps its stylesheet text within its own 64 MiB
bound. A larger stylesheet cache bound was rejected, because at 1 GiB it took
about 290 MB more memory, left room for fewer sidecars, and slowed the
comparison. Kept text without a bound was rejected, because every other memory
owner of a build has a bound.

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
