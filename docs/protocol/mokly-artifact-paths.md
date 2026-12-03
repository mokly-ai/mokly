# Path-Derived Artifact Paths

Status: Mokly does not compile the app setup of a part yet, so no route names the base folder of an app setup. [Milestone 10 of the configuration parts plan](../../plans/config-parts.md#milestone-10-each-parts-own-vite-setup) builds the app setup of each part, and [Milestone 11 of the configuration parts plan](../../plans/config-parts.md#milestone-11-stylesheets-and-renderer-routes-of-part-setups) gives its later graphs their route.

## Layout

Every entry owns one directory named by its path under the
`static/mokly-generated/` namespace. Its own document, when it has one, is
`index.html` inside that directory, and its rendered views sit beside it with
viewport and scheme suffixes. Path segments contain no dot, so no child entry
directory can collide with these file names, and a folder page coexists with
the folder's children on every static host.

| Kind                         | Documents under `static/mokly-generated/`        |
| ---------------------------- | ------------------------------------------------ |
| Screen                       | `<path>/index.<viewport>[.dark].html` per view   |
| Component, parent or variant | `<path>/index.<viewport>[.dark].html` per view   |
| Page                         | `<path>/index.html`                              |
| Document                     | `<path>/index.html` and `<path>/index.dark.html` |
| Use case                     | none; the shell composes its steps               |

`<viewport>` is `mobile` or `desktop`; the `.dark` infix is present only for
`colorScheme: "dark"`. A component parent renders its own props, so it has
views like a variant. The logical entry route of every kind is
`<path>/index.html`; for a screen, a component, or a use case it is a durable
identifier and not a document.

Resources share the namespace: a root's bundled stylesheet at
`styles/<module path>.css`, or at the
[route of its setup](./mokly-imported-styles-graph-routes.md#routes-of-later-graphs)
for the renderer stylesheet of a later Vite graph, and a stylesheet or
JavaScript asset at `assets/<asset path>` under the
[imported stylesheet contract](./mokly-imported-styles.md) and the
[JavaScript asset contract](./mokly-imported-assets.md). Each such path is a
repository-relative or logical path in the
[route form](./mokly-imported-styles.md#routes-and-ownership) of the imported
stylesheet contract. The route of a later graph names its Storybook folder, or
the base folder of its app setup, and it escapes each folder segment that
cannot form a route. A Markdown
document's resource is a closure file at `static/<repository-relative path>`
under the [documents contract](./mokly-documents.md); no copy is made under
`static/mokly-generated/`. `styles` and `assets` are
reserved as the first segment of a document route. An entry's first path
segment cannot equal `mokly-generated`, compared case-insensitively, under
the [segment grammar](./mokly-paths.md#segment-grammar). No kind prefix
exists, so a top-level folder may be named `screens`, `pages`, or
`components`.

The namespace is a route prefix, not a directory in the repository. Serve
answers `/static/mokly-generated/<route>` through
[generation delivery](./mokly-imported-styles-assets.md#validation-and-the-render-cache), and `build`
writes `static/mokly-generated/<route>` into its output directory under the
[shell delivery contract](./mokly-shell-delivery.md). A route uses the
authored case of each segment, except that an escaped folder segment writes
its hexadecimal in lowercase; the output inventory rejects two files whose
case-folded paths collide, including a resource against a document directory.
Nothing is read from disk by route.

## Shared Functions

`@mokly/viewer/data` exports the shared pure path functions:

```ts
type EntryKind = "component" | "document" | "page" | "screen" | "use-case";
type ViewKind = "component" | "screen";
type SnapshotSide = "before" | "after";

function entryRoute(path: string): string;
function viewRoute(
  path: string,
  viewport: "mobile" | "desktop",
  colorScheme: "light" | "dark",
): string;
function documentRoute(path: string, colorScheme: "light" | "dark"): string;
function viewHref(path: string): string;
function parseViewHref(pathname: string): string | undefined;
```

`entryRoute` returns `<path>/index.html`. `viewRoute` returns
`<path>/index.<viewport>[.dark].html`. `documentRoute` returns
`<path>/index[.dark].html` for pages and documents. `viewHref` returns the
canonical URL `/view/<path>/`. `parseViewHref` accepts `/view/<path>/`,
`/view/<path>`, and `/view/<path>/index.html`, decodes percent-encoded
segments, validates the result as a path, and returns the path; any other
pathname, including one with a query or fragment, returns `undefined`. The
parser knows no kinds: the shell resolves the path against the catalogue
index and opens the missing view when no current or removed entry has it.
Property names inherited from JavaScript objects, including `constructor`,
`__proto__`, and `toString`, are ordinary segments that resolve against the
catalogue like any other and never against object prototypes.

Entry and view routes are relative to `mokly-generated/`; `GENERATED_DIRECTORY`
names that route segment. The resource helpers
`generatedResourcePath` and `generatedResourceRoute` join and remove that
exact prefix. `currentDocumentPath` adds `static/` for a frame URL. Authored
closure resource paths stay repository-relative under `static/`.

## Comparison And Preview Paths

The same module exports:

```ts
function snapshotViewPath(
  side: SnapshotSide,
  path: string,
  viewport: "mobile" | "desktop",
  colorScheme: "light" | "dark",
): string;
function snapshotDocumentPath(
  side: SnapshotSide,
  path: string,
  colorScheme: "light" | "dark",
): string;
function snapshotSidePath(side: SnapshotSide): string;
function snapshotResourcePath(side: SnapshotSide, route: string): string;
function previewMetadataPath(path: string): string;
```

`snapshotViewPath` returns `snapshots/<side>/mokly-generated/<viewRoute(...)>`.
`snapshotDocumentPath` returns
`snapshots/<side>/mokly-generated/<documentRoute(...)>`; a removed page or
document has a before side only. `snapshotSidePath` returns the directory
prefix `snapshots/<side>/`, including its trailing slash.
`snapshotResourcePath` appends one nonempty repository-relative path to that
prefix. It rejects absolute paths, empty or dot segments, backslashes, colons,
and NUL. `previewMetadataPath` returns
`previews/<path>/index.json`. Each path is relative to the comparison
generation `mokly-viewer/diffs/generations/<generation>/`, and each function
validates its typed axes and its path before composing a relative POSIX
path.

These functions define the snapshot and preview layout. Every producer and
reader of a comparison generation derives its paths from this layout. An after
snapshot path names a file of a selected generation of Serve only. A
generation of `build` holds no after side, and a pinned after pane uses the
current document path `static/mokly-generated/<viewRoute(...)>` instead. The
catalogue index and the entry details carry paths and axes, never these file
names. A generation also holds the viewer's faces at
`snapshots/mokly-viewer/fonts/Geist-Variable.woff2` and
`snapshots/mokly-viewer/fonts/GeistMono-Variable.woff2`, where the relative face
address of a snapshot document resolves, under the
[closure contract](./mokly-public-closure.md#serve-reads-and-the-static-output).

## Shell Documents And Browser Paths

`build` writes the shell stub once per shell route: `view/<path>/index.html`
for every current and removed entry, `index.html` for the home, and
`404.html` for the not-found view, under the
[shell delivery contract](./mokly-shell-delivery.md). A static host serves
`view/<path>/index.html` for `/view/<path>/` without rewrites, which is why
the canonical URL carries a trailing slash. Serve answers `/view/<path>`,
`/view/<path>/`, and `/view/<path>/index.html` with the same stub, and the
shell normalises its history entries to the canonical form. Hosts that
remove `index.html` or add or remove a trailing slash therefore need no
Mokly adapter; `parseViewHref` accepts every form.

`@mokly/viewer/data` also exports:

```ts
function providerNormalizedHtmlPath(pathname: string): string | undefined;
```

It accepts a canonical shell pathname produced by `viewHref`, a
`/view/<path>/index.html` document path, or a confined `/static/**.html`
artifact path and returns the form a host serves for it: the canonical
trailing-slash URL for shell documents and static `index.html` documents,
and the pathname without its final `.html` for other static artifacts. A
query, fragment, encoded separator, dot segment, or other prefix returns
`undefined`; callers preserve an already separated query and hash. `viewHref`
of a path with no entry opens the missing view.

## Frames And Reverse Mapping

The catalogue index and the entry details carry paths and view axes and no
route or layout-prefix field; a reader derives every current URL from the path
through the shared functions, and disk existence, host settings, and payload
metadata select no other layout. A reader rejects another `schemaVersion`
before it derives a URL. The viewer derives its paths from the same functions
and constructs no second route map. It encodes validated segments once. It
keeps a query and a fragment under the
[navigation contract](./mokly-navigation.md). It resolves an
artifact-relative path at the source origin root, not at the JSON directory
or an embedding application's URL. An adapter validates a current
document's path under `/static/mokly-generated/`, strips that fixed prefix
once, resolves the logical route through the path functions, and keeps a
valid fragment separately; authored closure URLs are resources, not entry
routes. In Serve, the comparison snapshots of a current
[compared row](./mokly-selected-comparisons.md) resolve from the generation of
the row's own selection. Every other comparison snapshot, a removed entry's
included, and every removed preview resolve from the generation that the
index's `comparisonUrl` names. Their `snapshots/before/` and `snapshots/after/`
paths are generation-local, never current `/static/` paths. No frame adapter
mounts a comparison pane or a removed preview, also when a pinned pane fetches
a current document under `/static/mokly-generated/`. The
[pane contract](./mokly-comparison-panes.md#presentation) and the
[removed preview contract](./mokly-removed-previews.md#frames-and-lifecycle)
give their fetch and presentation. Transient renders under
`mokly-viewer/components/renders/` of the
[component controls contract](./mokly-component-controls.md) use their own
adapter. A provider-normalized extensionless URL identifies the same document
through `providerNormalizedHtmlPath`.

## Reserved Prefixes And Validation

`view/`, `static/`, `mokly-viewer/`, `snapshots/`, `previews/`, and
`mokly-generated/` are reserved artifact prefixes. `static/mokly-generated/`
holds only rendered documents, bundled stylesheets, and stylesheet and JavaScript assets. `static/<repository-relative path>` holds the referenced
authored closure, whose paths cannot start with `mokly-generated/`. Each
helper keeps its stated scope: namespace-relative, static-relative,
generation-relative, or origin-relative; `viewHref` and
`providerNormalizedHtmlPath` begin with `/`. The functions compose names
only. They do not check the output inventory, case-folded collisions, source
exclusion, file types, or generation confinement. A returned path does not
authorise a read or a write.
