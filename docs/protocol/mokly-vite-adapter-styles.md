# Vite Adapter Stylesheets

Status: A stylesheet whose CSS is several megabytes can still fail its transform with `Maximum call stack size exceeded`. The large stylesheet item (`plans/follow-ups/large-inline-stylesheet-overflows-the-stack.md`) removes the limit.

This page continues the [Vite adapter contract](./mokly-vite-adapter.md). It
defines how the setup of the adapter transforms stylesheets.

## Stylesheet Transforms

Under the adapter, the setup transforms each local stylesheet in place of the
`postcss` module of each part. The transform applies the preprocessor of the
stylesheet's language and the PostCSS config that Vite loads. It also applies
the `css` options of the setup and the stylesheet transforms of its plugins,
such as Tailwind's Vite plugin. Mokly requests each stylesheet through the
setup as an inline module. When the parts have several setups, the
[folder graph rules](./mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file)
choose the setup of each stylesheet.

Under the adapter, Vite's stylesheet languages are stylesheets: `.css`,
`.scss`, `.sass`, `.less`, `.styl`, `.stylus`, `.pcss`, `.postcss`, and
`.sss`. Mokly's handling of `.css` and `.module.css` imports covers each of
these languages. A `.module.` stylesheet in one of these languages is a CSS
Module.

Only the lowercase forms of these suffixes make a file a stylesheet, as in the
project's own Vite build. A configured or declared stylesheet whose suffix is
not lowercase, such as `Action.CSS`, fails with the Vite setup row of the
[diagnostics](./mokly-imported-styles-errors.md#build-build-invalid). The
esbuild path keeps its case-insensitive `.css` rule.

Decision: the adapter matches suffixes as the project's own Vite build does,
because the adapter compiles through that build's setup. A case-insensitive
match was rejected under the adapter, because that build does not treat
`Action.CSS` as a stylesheet.

Mokly orders, bundles, delivers, and attributes the result under the
[imported stylesheet contract](./mokly-imported-styles.md), as on the esbuild
path. The files that the transform reports as dependencies are watched inputs.
Each such file also joins the source inventory of the
[source protection contract](./mokly-source-protection.md) as a protected
input, as on the esbuild path. A document that references such a file as a
public file fails with the protected-target diagnostic of the
[referenced closure](./mokly-public-closure.md). Its reason names the Vite
setup and the Tailwind exclusion, as the
[diagnostics](./mokly-imported-styles-errors.md#build-build-invalid) state.

Each file that a `composes` of a CSS Module reads is a protected input too,
even when no plugin reports it. A document that references a file that only a
`composes` reads fails with the protected-target diagnostic. Its reason is the
imported stylesheet reason, which names the CSS Module that composes from the
file, as the
[diagnostics](./mokly-imported-styles-errors.md#build-build-invalid) state.

Decision: reported files are protected inputs on both compile paths, so both
paths publish the same files. Inputs that are only watched were rejected under
the adapter, because a document could then publish a file that the esbuild
path protects. A file that a `composes` reads is protected too, because it is
a stylesheet source, and the source policy keeps stylesheet sources private.
A file that only a `composes` reads gets the imported stylesheet reason,
because a `composes` from another file imports that file. The stylesheet of
the CSS Module also delivers the CSS of that file. A new reason for this case
was rejected, because the imported stylesheet reason fits.

## Stylesheet Values

A stylesheet import whose query holds the word `raw`, `inline`, `url`,
`worker`, or `sharedworker` gives the value of Vite's own import, as in `vite dev`. For
example, `?raw` gives the source text, and `?inline` gives the transformed CSS
text. Such an import delivers no CSS to a document. A module can import one
stylesheet both ways. The document then gets the CSS of the import without the
query. Each other query, such as `?v=1`, leaves the import a stylesheet import.
Mokly's `"empty"` opt-outs do not change a value.

The file, each file that Vite reports or looks up for the value, and the
resolution files of all these files are inputs of the importing module only. The code of a value can import a module, for example
through a plugin. That module counts as an import of the importing module. The
text of an `?inline` import follows the import and `composes` resolution, the
CSS Modules names, and the
[confinement rules](./mokly-sidecar-modules.md#source-and-dependency-files) of a
delivered stylesheet. A `url()` that selects a local file is relative to the
folder of the stylesheet. Decision: rejected was Vite's own URL there, because
it can hold the path of the checkout.

Decision: the query decides, because Vite applies no CSS for exactly these
queries. Rejected: a stylesheet import for each query, because the component
then gets an empty object or a class map in place of text, and the document
gets CSS that the product's own build does not apply.

## Imports Inside Stylesheets

The setup resolves and inlines every import inside a stylesheet. The
stylesheets of a renderer are the files of its closure. Under the adapter,
that closure holds the renderer's top-level stylesheets and each file that
their transform reports as a dependency. Mokly removes each renderer
stylesheet only from the stylesheets that JavaScript imports. A CSS Module is
a stylesheet of a renderer only when that renderer's bundle has a class map
for its path. A CSS Module that Vite inlines into a renderer stylesheet as plain CSS
does not supply its scoped selectors. A renderer stylesheet that a preview or
entry stylesheet imports comes back after the renderer's CSS, as in the
project's own Vite build. The
[nested-import diagnostic](./mokly-imported-styles-postcss.md#transform) does
not apply under the adapter.

The closure of a [preview file](./mokly-storybook.md#storybook-folders) holds
its top-level stylesheets and each file that their transform reports as a
dependency, as the closure of a renderer does. For each stories file of the
preview, Mokly also removes each file of that closure, but only from the
stylesheets that JavaScript imports, and a CSS Module only when the preview's
bundle has a class map for its path. A preview stylesheet that an entry
stylesheet imports comes back after the preview's CSS.

Decision: the setup resolves these imports, as in the project's own Vite
build, and a shared Sass partial causes no false failure. Pruning at every
depth was rejected under the adapter, because it would stop the setup's own
inlining, which a transform of a whole import chain, such as Tailwind's,
needs.

## CSS Modules

Under the adapter, Vite's own CSS Modules scope each CSS Module, on both of
Vite's CSS transformers. The CSS Modules settings of the setup apply:
`css.modules`, or `css.lightningcss.cssModules` with the lightningcss
transformer. Mokly sets only the scoped names:

- On the default transformer, each scoped name follows the
  [naming rule](./mokly-imported-styles-modules.md#names) of the CSS Modules
  contract: `mokly_<hash>_<local>`. These names equal the names of the esbuild
  path.
- On the lightningcss transformer, each scoped name follows the pattern
  `mokly_[hash]_[local]`. Its hash is lightningcss's own hash of the
  stylesheet path. Both comparison sides give the same names. These names
  differ from the names of the esbuild path and of the default transformer.

The class map of a CSS Module comes from the result of Vite's CSS Modules.
Mokly's scoper and its checks do not run under the adapter. The
[input rules](./mokly-vite-adapter-inputs.md#inputs-and-serve) cover each file
that a `composes` reads.

Decision: Vite's own CSS Modules give the keys and the scoping of the
project's own Vite build, and each scoped name depends only on the stylesheet
path and the local name. Mokly's own scoper and the setup's own scoped names
were rejected under the adapter.

The named exports of a CSS Module are the named exports of Vite's own
stylesheet module, such as `class`. The core installs them with the class
maps through [`cssModules`](./mokly-sidecar.md#methods).

Decision: the esbuild [export
rule](./mokly-imported-styles-modules.md#composition-and-exports) was rejected
under the adapter, because it drops names that the project's own build exports.

## Catalogues Without JavaScript

Under the adapter, every local stylesheet goes through the setup, also in a
catalogue without JavaScript. A sidecar then starts, and the base side
extracts its sources and selects an installation, as for a `postcss` module.

Decision: the setup takes the place of each `postcss` module, so the CSS does
not change when the catalogue gets its first JavaScript file. Mokly's own
stylesheet pipeline for a catalogue without JavaScript was rejected.

## Folder Graphs

When the parts have several setups, each
[folder graph](./mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file)
can bundle its own copy of the stylesheet of the renderer of a part, when that
renderer imports CSS. A graph bundles a copy exactly when the
[stylesheet list](./mokly-renderer-stylesheets.md#stylesheet-list) selects
that copy for a document. A copy holds the closure of the renderer in its
graph, with the transforms of the setup of that graph. The renderer uses the
class maps and the named exports of the CSS Modules of that copy in that
graph. The graphs take the configuration order of the first part that uses
their setup. For each renderer module, the first graph that bundles a copy
delivers it at the route of the renderer module. Each later graph delivers its
copy at a route that names the setup of the graph: the route of its Storybook
folder, or of the base folder of its app setup, under the
[route rules](./mokly-imported-styles-graph-routes.md#routes-of-later-graphs).

The stylesheet list selects, for each part whose renderer stylesheet a
document links, the copy of the graph of the setup of that part, where the
entries of that part render. A screen or component document links the
stylesheet of its own part's renderer first, also when it has no React
content, then that of the renderer of each other part of its React content,
in the configuration order of the parts. These other parts are the parts of
the modules of the components that the entry's markup uses as custom
elements, because such a component renders with the renderer of its own part,
in the graph of its own module. A component that a module imports, such as
through its `Component` member, renders inside the render of its importer, in
the graph of its importer under the
[import rule](./mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file),
so it adds no link. The links of the other parts follow the configuration
order, so the global rules of the renderer of a later part win. Each
stylesheet is linked once. A story document links the copy of its own part's
renderer stylesheet. So a graph that renders only the stories or the HTML
entries of a part also bundles the copy of that part's renderer stylesheet.
The selection comes from the entry and the components that it uses, not from
a render, so the [document key](./mokly-rendering.md#document-assembly) and
the Serve watch cover each linked renderer stylesheet before the render.

The stylesheet of an entry module or of a stories file removes the files of
the closure of its own part's renderer in its own graph. The stylesheet of a
preview file removes the files that the closures of the renderers of all
parts with its Storybook folder hold in that graph. Both follow the
[import rule](#imports-inside-stylesheets). A configured or declared
stylesheet still bundles once, with the setup that the
[folder graph rules](./mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file)
give it. A catalogue with one setup keeps one bundled stylesheet of each
renderer, and the [stylesheet list](./mokly-renderer-stylesheets.md#stylesheet-list)
says which documents link it.

Decision: a graph bundles the copy of a part's renderer stylesheet exactly
when a document links that copy, and each document links the copy of the
graph of each part, because Tailwind's source detection and Vite's PostCSS
config lookup start at the Vite root of each setup, so one stylesheet can give
a different result in each graph. So a graph compiles the renderer of its part
for its CSS also when it renders only stories or HTML entries, and a renderer
that the setup of its part cannot compile fails the build. Rejected: one
renderer stylesheet from the first graph or from one setup for every document,
and the copy at the route of the renderer module for a document with no React
content, because its CSS can then come from the setup of another part.
Rejected: a failure when the graphs give different CSS, and a build in each
graph of every configured or declared stylesheet. Rejected: a copy of the
renderer of a part in the graph of that part also when no document links it,
and a copy of every renderer in every graph, because a graph then compiles a
renderer that no document needs.

Decision: a screen or component document links the stylesheet of its own
part's renderer first, then that of the renderer of each other part of its
React content, in the configuration order of the parts, each from the graph
of its part. The document belongs to its own part, and a component that
markup embeds renders with the renderer, the renderer CSS, and the CSS Module
class names of its own part and graph. Rejected: the stylesheets of the React
content only, which drop the global CSS of the document's own part when its
only React content is a component of another part, the stylesheet of the
document's own graph or of the first graph only, whose class names can differ
from the ones that the component uses, a list from each render, which the key
cannot know before the render, and renderer styles scoped to each fragment,
which change how renderer CSS reaches a document.

## Related Docs

- [Vite adapter](./mokly-vite-adapter.md),
  [Vite adapter inputs](./mokly-vite-adapter-inputs.md), and
  [Vite adapter folder graphs](./mokly-vite-adapter-folder-graphs.md)
- [Rendering and document assembly](./mokly-rendering.md)
- [Imported CSS configuration](./mokly-configuration-imported-styles.md)
- [Imported stylesheet delivery](./mokly-imported-styles.md),
  [CSS Modules](./mokly-imported-styles-modules.md), and
  [diagnostics](./mokly-imported-styles-errors.md)
- [Base source and dependency preparation](./mokly-base-preparation.md)
