# Vite Adapter Stylesheets

This page continues the [Vite adapter contract](./mokly-vite-adapter.md). It
defines how the setup of the adapter transforms stylesheets.

## Stylesheet Transforms

Under the adapter, the setup transforms each local stylesheet in place of the
configured `postcss` module. The transform applies the preprocessor of the
stylesheet's language and the PostCSS config that Vite loads. It also applies
the `css` options of the setup and the stylesheet transforms of its plugins,
such as Tailwind's Vite plugin. Mokly requests each stylesheet through the
setup as an inline module. When the roots name several Storybook folders, the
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

## Imports Inside Stylesheets

The setup resolves and inlines every import inside a stylesheet. The
renderer's stylesheets are the files of the renderer's closure. Under the
adapter, that closure holds the renderer's top-level stylesheets and each file
that their transform reports as a dependency. Mokly removes each renderer
stylesheet only from the stylesheets that JavaScript imports. A CSS Module is
a renderer stylesheet only when the renderer's bundle has a class map for its
path. A CSS Module that Vite inlines into a renderer stylesheet as plain CSS
does not supply its scoped selectors. A renderer stylesheet that a preview or
entry stylesheet imports comes back after the renderer's CSS, as in the
project's own Vite build. The
[nested-import diagnostic](./mokly-imported-styles-postcss.md#transform) does
not apply under the adapter.

The closure of a [preview file](./mokly-storybook.md#storybook-folders) holds
its top-level stylesheets and each file that their transform reports as a
dependency, as the renderer's closure does. For each stories file of the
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

Decision: the esbuild
[export rule](./mokly-imported-styles-modules.md#composition-and-exports) was
rejected under the adapter, because it drops names that the project's own
build exports.

## Catalogues Without JavaScript

Under the adapter, every local stylesheet goes through the setup, also in a
catalogue without JavaScript. A sidecar then starts, and the base side
extracts its sources and selects an installation, as for the `postcss`
module.

Decision: the setup takes the place of the `postcss` module, so the CSS does
not change when the catalogue gets its first JavaScript file. Mokly's own
stylesheet pipeline for a catalogue without JavaScript was rejected.

## Folder Graphs

When the roots name several Storybook folders, each
[folder graph](./mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file)
that renders a screen or a component has its own bundled renderer stylesheet,
when the renderer imports CSS. It holds the closure of the renderer in that
graph, with the transforms of the setup of that graph. The renderer of that
graph uses the class maps and the named exports of the CSS Modules in that
stylesheet. A graph that renders only stories has none. The graphs take the
configuration order of the first root that names their Storybook folder. The
first graph that renders a screen or a component delivers its bundled
renderer stylesheet at the route of the renderer module. Each later one
delivers it at the
[route of its Storybook folder](./mokly-imported-styles.md#routes-and-ownership).

A screen or component document links the bundled renderer stylesheet of each
graph of its React content, under the
[stylesheet list](./mokly-rendering.md#renderer-stylesheets). These graphs are
the graph of its own module, when that module exports the screen or the
component, and the graph of the module of each component that the entry's
markup uses as a custom element, because such a component renders in the graph
of its own module. A component that a module imports, such as through its
`Component` member, renders in the graph of its importer under the
[import rule](./mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file),
so it adds no link. The links follow
the configuration order of the graphs, so the global rules of a later graph
win. Each stylesheet is linked once. A screen or component document with no
React content links the bundled renderer stylesheet at the route of the
renderer module. When that route does not exist, because the renderer of the
first graph that renders a screen or a component imports no CSS, the document
links no renderer stylesheet. A story document links none. The selection comes
from the entry and the components that it uses, not from a render, so the
[document key](./mokly-rendering.md#document-assembly) and the Serve watch
cover each linked renderer stylesheet before the render. The stylesheet
of a screen or component entry removes the files of the renderer's closure in
its own graph, under the [import rule](#imports-inside-stylesheets). The
stylesheets of a preview file and of a stories file remove no file of a
renderer's closure. A configured or
declared stylesheet still bundles once, with the setup that the
[folder graph rules](./mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file)
give it. A catalogue with one Storybook folder or none keeps one bundled
renderer stylesheet, which every screen, component, and story document links.

Decision: each graph that renders a screen or a component bundles the
renderer's CSS with its own setup, and a story renders without it, as in its
own Storybook, because Tailwind's source detection and Vite's PostCSS config
lookup start at the Vite root of each setup, so one stylesheet can give a
different result in each graph. Rejected: one renderer stylesheet from the
first graph or from one setup for every document, a failure when the graphs
give different CSS, a renderer stylesheet in every graph, also in one that
renders only stories, a renderer module for each folder, and a build in each
graph of every configured or declared stylesheet.

Decision: a screen or component document links the renderer stylesheet of
each graph of its React content, in the configuration order of the graphs,
because a component that markup embeds renders with the renderer CSS and the
CSS Module class names of its own graph. Rejected: the stylesheet of the
document's own graph or of the first graph only, whose class names can differ
from the ones that the component uses, a list from each render, which the key
cannot know before the render, and renderer styles scoped to each fragment,
which change how renderer CSS reaches a document. A document with no React
content links the stylesheet at the route of the renderer module, as every
document does with one Storybook folder, so that a root with only HTML entries
keeps the renderer CSS.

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
