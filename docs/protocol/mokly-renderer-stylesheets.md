# Renderer Stylesheets

Status: A document still uses the stylesheet rules of every part. [Milestone 5 of the configuration parts plan](../../plans/config-parts.md#milestone-5-stylesheet-rules-of-each-part) limits it to the rules of its entry's part. A document still links the stylesheets of one renderer only. [Milestone 8 of the configuration parts plan](../../plans/config-parts.md#milestone-8-renderer-of-each-part-in-keys-and-renderer-stylesheets) links the renderer stylesheet of its own part and of each other part of its React content. Under the Vite adapter, a part can still compile in several graphs, one for each Storybook folder of its roots. [Milestone 4 of the configuration parts plan](../../plans/config-parts.md#milestone-4-storybook-folder-on-the-part) moves the Storybook folder to the part.

This page continues the [rendering contract](./mokly-rendering.md). It owns
the complete stylesheet list of a screen or component document and its order.

## Stylesheet List

The core writes the list into the document head after the collected style
elements; the renderer and the sidecar add no links. Stylesheet rules are the
ordered, declarative [configuration](./mokly-configuration.md) of each part. A
document uses only the rules of its entry's
[part](./mokly-configuration-parts.md#membership-and-order). Their globs match
the entry route `<path>/index.html` before views are derived, so one exact
rule applies to both viewports and every enabled scheme. The head links these
hrefs, in this order:

1. The shared list of the first matching rule of the entry's part: each local
   path as its bundled route and each HTTP(S) URL unchanged, with the entry's
   declared component stylesheets at the `$componentStylesheets` marker of
   that list, or after the shared entries when the list has no marker, under
   the [component stylesheet contract](./mokly-component-stylesheets.md).
2. That rule's scheme-specific list for the view's colour scheme, in the
   same form.
3. In a screen or component document, the bundled stylesheet of its own part's
   renderer first, then that of the renderer of each other part of its React
   content, in configuration order, each when that renderer imports CSS. A
   screen or component document with no React content links the bundled
   stylesheet of its own part's renderer at the route of the renderer module,
   when that route exists. In a story document, the renderer module's bundled
   stylesheet, when the renderer imports CSS. Under
   [folder graphs](./mokly-vite-adapter-folder-graphs.md#folder-graphs), a
   story document links none.
4. In a story document only, the bundled stylesheet of the story's
   [preview file](./mokly-storybook.md#storybook-folders), when that preview
   file imports CSS. Screens, other components, and pages link no preview
   stylesheet.
5. The entry's bundled stylesheet, when the entry module or stories file
   imports CSS.

The React content of a screen or component document is a set of modules. It
holds the module of the entry, when that module exports the screen or the
component. It also holds the module of each JavaScript component that the
entry's markup uses as a custom element. Each renderer stylesheet is linked
once. Under the Vite adapter, the stylesheet of the renderer of a part of the
React content is the one of the graph of that part, under the
[renderer stylesheet rules of the adapter](./mokly-vite-adapter-styles.md#folder-graphs).

Decision: a document uses only the rules of its entry's part. The rules of
every part were rejected, because the rules of one product must not style
another product.

Decision: a document links the renderer stylesheet of its own part first, then
that of each other part of its React content, because the document belongs to
its own part, and each embedded component renders with the renderer of its own
part. Rejected: the stylesheets of the React content only, because a document
whose only React content is a component of another part then loses the global
CSS of its own part. Rejected: the stylesheet of the document's own part or of
the first part only, because an embedded component of another part then lacks
the CSS of its renderer.

Decision: a story document links its preview file's bundled stylesheet,
because the preview file is the stories' version of the renderer.
Documentation alone was rejected, and so was `preview-head.html` in addition
to the preview CSS. Outside folder graphs, a story document still links the
renderer's stylesheet, because its removal would change existing catalogues.

Decision: under folder graphs, a story document links no renderer stylesheet,
as in its own Storybook, because the graphs can bundle the renderer's CSS
differently. Rejected: the renderer stylesheet of the first graph or of one
setup in every document, and a renderer stylesheet that the graph of the story
bundles only for its CSS, whose compile can fail.

A configured local stylesheet is bundled like an imported one, and bundled
stylesheets exist without a configured rule. The
[imported stylesheet contract](./mokly-imported-styles.md) defines the
delivery roots and the routes. A local href resolves relative to the view's
route, with each segment URL-encoded: from `home/index.mobile.html` to
`styles/src/home.mockup.tsx.css` the href is
`../styles/src/home.mockup.tsx.css`. The same order applies to dark views,
component parents, variants, and stories. A `definePage` page, a `.page.html`
page, and a Markdown document receive no configured link and no bundled link;
a `definePage` module that imports CSS still has a bundled stylesheet route,
which the page's author may link with a relative URL. A configured file that a declaration also
names is linked once, at the configured position. A pending bundled route is
a valid link and resource target during validation, before anything is
written. Shell and canvas-frame CSS is package-owned and self-contained;
product CSS is never copied into the npm package.

## Related Docs

- [Rendering and document assembly](./mokly-rendering.md)
- [Configuration parts](./mokly-configuration-parts.md)
- [Component stylesheets](./mokly-component-stylesheets.md)
- [Imported stylesheet delivery](./mokly-imported-styles.md)
- [Vite adapter stylesheets](./mokly-vite-adapter-styles.md)
