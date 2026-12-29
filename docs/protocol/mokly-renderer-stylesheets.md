# Renderer Stylesheets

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
3. The bundled stylesheet of the renderer of the entry's part, also in a
   screen or component document with no React content and in a story
   document. Then, in a screen or component document, that of the renderer of
   each other part of its React content, in configuration order. Each
   stylesheet comes when its renderer imports CSS.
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
once. Under the Vite adapter, the stylesheet of the renderer of a part is the
copy of the graph of that part, under the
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

Decision: every screen, component, and story document of a part links the
stylesheet of its own part's renderer, on both compile paths and with any
number of parts, because the CSS that a renderer imports, such as global fonts
and tokens, belongs on every document of its part. Rejected: no renderer
stylesheet in a story document, as in its own Storybook, or in a document with
no React content, because such a document then loses the CSS that the
renderer of its part imports. Rejected: a part field that turns the link on or
off, which adds a field and both behaviours. Rejected: a link that depends on
the Storybook folder of the part, on the setups of the catalogue, or on the
graphs that render a screen or a component of the part, because a part that
joins the catalogue could then remove the renderer CSS of the documents of
another part.

Decision: a story document links its preview file's bundled stylesheet,
because the preview file is the stories' version of the renderer.
Documentation alone was rejected, and so was `preview-head.html` in addition
to the preview CSS.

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

## Renderer Names

The sidecar records the name that the module graph gives each entry module,
stories file, and renderer, by its repository-relative path. A renderer under
a selected dependency root has its
[logical name](./mokly-sidecar-modules.md#source-and-dependency-files) there.
Its stylesheet route, the links to that route, and the
[render input keys](./mokly-watch.md#invalidation-through-the-render-graph)
of the entries of its part use the graph name. A diagnostic of a compiler or a
stylesheet can also name the graph name, as the
[collection rules](./mokly-imported-styles.md#roots-collection-and-deduplication)
say for a stylesheet. A message about the configuration names the configured
file. Decision: the compiler names each renderer. Rejected: the configured path
as the graph name, because the graph then has no renderer with that name, and
the documents lose its CSS.

A root can lie behind a symbolic link, such as `specs` that leads to
`real/specs`. The graph then names the entry module `specs/u.mockup.tsx` by its
real path, `real/specs/u.mockup.tsx`. The stylesheet imports and the render
input key of an entry module or a stories file start from its graph name, so
its documents get the same CSS as those of an ordinary root. Its stylesheet
route keeps the path of the file under its root, `styles/specs/u.mockup.tsx.css`.
Decision: the route of an entry keeps that path, so that a root that changes
between a folder and a link keeps its routes. Rejected: the graph name in that
route.

The same rules hold for an entry module under a selected dependency root, whose
graph name is its logical name. Such an entry and an ordinary entry of another
part can import one CSS Module and compile it with different PostCSS modules.
JavaScript then uses the class map of the ordinary entry.

## Related Docs

- [Rendering and document assembly](./mokly-rendering.md)
- [Configuration parts](./mokly-configuration-parts.md)
- [Component stylesheets](./mokly-component-stylesheets.md)
- [Imported stylesheet delivery](./mokly-imported-styles.md)
- [Vite adapter stylesheets](./mokly-vite-adapter-styles.md)
