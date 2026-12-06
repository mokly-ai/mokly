# Imported Stylesheet Routes Of Later Graphs

Status: Mokly does not compile the app setup of a part yet. So no later graph has the route of an app setup, and no route writes the repository root as `x~`. [Milestone 10 of the configuration parts plan](../../plans/config-parts.md#milestone-10-each-parts-own-vite-setup) builds the app setup of each part, and [Milestone 11 of the configuration parts plan](../../plans/config-parts.md#milestone-11-stylesheets-and-renderer-routes-of-part-setups) gives its later graphs this route. Only one renderer has a bundled stylesheet in each graph yet, and only in a graph that renders a screen or a component. [Milestone 8 of the configuration parts plan](../../plans/config-parts.md#milestone-8-renderer-of-each-part-in-keys-and-renderer-stylesheets) delivers the stylesheet of the renderer of each part in each graph whose copy a document links.

This page continues the
[routes of the imported stylesheet contract](./mokly-imported-styles.md#routes-and-ownership).
It defines the routes of the renderer stylesheets that the Vite adapter
bundles in more than one graph.

## Routes Of Later Graphs

Under the Vite adapter, a renderer module can deliver one
[bundled renderer stylesheet](./mokly-vite-adapter-styles.md#folder-graphs)
for each graph that bundles a copy of it. The first such graph, in the order
of the graphs, delivers it at the route of the renderer module. Each later one
delivers it at a route that names its setup:

- `styles/{folder path}/{renderer module path}.css` for the merged setup of a
  Storybook folder, where `{folder path}` is the repository-relative path of
  that folder.
- `styles/{base folder path}/vite-app/{renderer module path}.css` for the app
  setup of a part, where `{base folder path}` is the repository-relative path
  of the base folder of that part. The path of the repository root is one
  empty segment, which the folder escape below writes as `x~`.

The renderer module path takes the base form. Each folder segment takes the
base form when that form satisfies the
[segment rule](./mokly-imported-styles.md#routes-and-ownership), with the
[npm scope segment rule](./mokly-imported-styles-assets.md#assets-links-and-delivery),
at its position. Otherwise it is written as `x~` and the lowercase hexadecimal
of the UTF-8 bytes of the source segment, which decodes back to that segment.
So with the renderer `src/renderer.tsx`, the folders `packages/ui/.storybook`
and `packages/@acme/ui/.storybook` deliver
`styles/packages/ui/dot-storybook/src/renderer.tsx.css` and
`styles/packages/x~4061636d65/ui/dot-storybook/src/renderer.tsx.css`. The app
setup of a part with the base folder `apps/site` delivers
`styles/apps/site/vite-app/src/renderer.tsx.css`, and the app setup of a part
whose base folder is the repository root delivers
`styles/x~/vite-app/src/renderer.tsx.css`. A real directory whose name
equals an escaped form keeps its name. A route of a later graph can thus equal
another route, and such a pair fails with the
[route collision diagnostic](./mokly-imported-styles-errors.md#build-build-invalid).

Decision: the route of a later graph names its setup, and such a route appears
only when two graphs bundle a copy of one renderer stylesheet. The app setup
of a part has no folder to name, so its route names the base folder of the
part. The segment `vite-app` keeps that route apart from the module route of a
file in the base folder. The repository root takes the escape of an empty
segment, `x~`. A route without a folder segment was rejected, because it
equals the module route of a file in a `vite-app` folder at the repository
root.

Decision: a folder segment that cannot form a route takes the escape, so every
folder path satisfies the segment rule and no route that formed without it
changes. The escape starts with a letter and holds only letters, digits, and
`~`, so it also satisfies the asset segment rule. Rejected: a build failure,
because a valid folder path then stops the build. Rejected: a route that
numbers the later graphs, because a new or removed setup then moves routes.
Rejected: one route for all graphs whose bundles are equal, which makes a
route depend on the CSS.

## Related Docs

- [Imported stylesheet delivery](./mokly-imported-styles.md)
- [Vite adapter stylesheets](./mokly-vite-adapter-styles.md)
- [Vite adapter folder graphs](./mokly-vite-adapter-folder-graphs.md)
- [Artifact paths](./mokly-artifact-paths.md)
