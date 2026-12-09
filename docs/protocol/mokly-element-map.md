# Element Map

Status: A parser copy of a misnested formatting element still gets the source of the authored tag, until [the parser copies item](../../plans/follow-ups/element-map-parser-copies-take-authored-source.md) leaves it without one. An authored element whose tag the parser renames, such as `<image>`, still gets no source, until [the renamed tags item](../../plans/follow-ups/renamed-tags-lose-their-source.md) gives it the source of its start tag.

An element map lists the elements of one view, so that the viewer and a frame
can name an element by its number. The
[frame elements contract](./mokly-frame-elements.md) gives the frame side, the
[element selection contract](./mokly-viewer-element-selection.md) gives the
viewer side, and the [element references contract](./mokly-element-references.md)
gives the alignment of two maps.

## Scope

The core writes one map for each view of a screen, component parent, or
variant with usage records. This includes each viewport and colour scheme of
Storybook views, including [failed stories](./mokly-storybook-failures.md#the-error-document).
A use case step shows the same document and reuses its screen view's map.
Pages, Markdown documents, comparison documents, and previous versions have
no map.

Decision: a map beside each HTML view, not a JSON page tree that a Mokly
script builds in each frame. The map gives element selection, element details,
and element references, and the frames, the frame security rules, and pages
that open from disk stay as they are. A JSON page tree was rejected, because
Serve frames would then need scripts, and each page would need the script to
show anything. The map is a subset of such a tree, so it does not stop one
later.

## Element Numbers

The element numbers count every element of the tree under `body`, in tree
order, from 0. The `body` element has no number. HTML, SVG, and MathML
elements count.

- The numbering skips HTML `template` elements and their content.
  The skip applies whether the browser attaches a shadow root or leaves the
  template in the light DOM.
- An HTML `noscript` element counts, but its content does not. A frame that
  runs scripts parses that content as text, and a frame without scripts parses
  it as elements, so the numbers must not depend on it. The served bytes end
  each HTML `noscript` at the same point in both kinds of frame, under the
  [comparison tree model](./mokly-comparison-tree.md).
- The head does not count. The frame probe and its metadata, which the static
  build adds to the head, therefore change no number.

The core numbers the tree that the HTML parser builds from the composed
bytes, with scripting off, under the
[comparison tree model](./mokly-comparison-tree.md). That tree is the parse of
the served bytes, so the numbers are the parser's numbers. A frame's document
can still differ from that tree. A browser can parse some bytes in another
way, and a consumer script can change the page. The
[runtime check](./mokly-frame-elements.md#runtime-check) finds a difference
that changes the count or the tag checksum. A change that keeps both values is
outside what the check can see.

Decision: numbers from the body only, because the head holds no content that
a reader selects, and the static build adds to the head. Decision: no second
parse at build time, because the composed tree is already the parse of the
served bytes.

A view with more than 1,000,000 elements gets no map, because the wire bounds
each element number. A view whose map exceeds the 64 MiB
[regular-file limit](./mokly-export.md#assembly-and-installation) gets no map
in any delivery path. Serve, build, and publication continue to deliver the view
when its map exceeds a limit. The build reports no warning for an omitted
map. Decision: a map that exceeds a limit is left out, not an error, because a
view without a map is already normal. Decision: no warning, because a new
warning fails `build --strict`.

## Format

A map is canonical JSON. Its object keys sort under the
[canonical bytes rule](./mokly-catalogue-serialization.md#canonical-bytes),
and each array keeps the order that this section gives.

```ts
interface ElementMapV1 {
  schemaVersion: 1;
  /** The number of rows, at most 1,000,000. */
  count: number;
  /** The tag checksum of the rows, an unsigned 32-bit integer. */
  tagChecksum: number;
  /** Each string that the rows name, once. */
  strings: readonly string[];
  /** One entry for each region `r-n` of the view, at index `n`. */
  regions: readonly ElementRegion[];
  /** One row for each element, in element-number order. */
  rows: readonly ElementRow[];
}
type ElementRegion = readonly [
  kind: "root" | "instance" | "slot",
  key: string | null,
  place: readonly [parent: number | null, position: number] | null,
];
type ElementRow = readonly [
  tag: number,
  namespace: 0 | 1 | 2,
  parent: number | null,
  region: number | null,
  id: number | null,
  className: number | null,
  source: readonly [path: number, line: number, column: number] | null,
  text: number,
];
```

`strings` holds each distinct string once, in the order of its first use: the
rows in element-number order, and in each row its tag, its `id`, its `class`,
and its source path. A row names a string by its index in `strings`.

- `tag` is the element's local name, as the parser gives it: lowercase for an
  HTML element, and in the case of its specification for an SVG or MathML
  element.
- `namespace` is 0 for HTML, 1 for SVG, and 2 for MathML.
- `parent` is the element number of the parent element, or null for a child
  of `body`. A parent always has a smaller number than its children.
- `region` is the index of the element's owner region, or null for an element
  outside every region. The owner region is the innermost instance, slot, or
  root region that holds the element, under the
  [comparison tree model](./mokly-comparison-tree.md). Ignore regions are not
  owner regions.
- `id` and `className` name the authored values of the `id` and `class`
  attributes, or are null when the element has no such attribute.
- `source` gives the repository-relative path, the line, and the column of
  the element's start tag, both 1-based. Only an element that an HTML screen or
  an HTML component template authored has a source. An element that the parser
  implies, saved slot content, a React render, and a story have none. A source
  follows the path rules of the
  [invocation source](./mokly-instances.md#optional-invocation-source).
- `text` is the digest of the element's own text.

The region table has one entry for each region `r-n` that the view's
[usage records](./mokly-component-usage-records.md#ownership-and-ordering)
record, at index `n`. So the table keeps the tree start order of the regions.
`kind` is `root` for the root region of a component's own page, `instance`
for an instance region, and `slot` for a slot region. `key` is the instance key
of an instance region, the slot key of a slot region, and null for the root
region. One kind and key can occur more than once, because slot content that a
component renders more than once places one key more than once.

A region holds an element when a row names the region, or a region inside it,
as its owner. `place` is null for a region that holds an element, because its
first element gives its place. For a region that holds no element, such as an
instance that renders nothing or a slot that holds only text, `place` is
`[parent, position]`:

- `parent` is the element number of the nearest element with a number that
  holds the region, or null when no element with a number holds it.
- `position` is the number of children with a number of that element, or of
  `body`, that come before the region in tree order. These children are the
  rows whose `parent` equals the place's `parent`.

So a region inside the content of an HTML `noscript` has that `noscript` as its
parent and the position 0. A region inside an HTML `template` has the place of
the `template`, because a `template` and its content have no numbers.

Decision: the order of the table, not a stored count, tells apart the regions
of one kind and key. A stored count can disagree with that order, and a reader
that does not check it lets a host give a certain wrong match. Decision: the
map records the place of each region without an element, so that the
[Layers tree](./mokly-viewer-layers.md#rows) can show the row of that region
at its place on the page. A row after the element rows of the enclosing region
was rejected, because it can stand away from its place. A place that each frame
reports was rejected, because it needs a new reply on the
[frame probe wire](./mokly-frame-probe-wire.md).

The map holds no text, no attribute value other than `id` and `class`, no CSS
rule, no absolute path, and no document key. Decision: only these values,
because the element details need no others, and each other value grows every
map. Decision: no document key in the map, because light and dark views
usually have the same body, so their maps have equal bytes, and a host can
store them once.

## Checksum And Digest

The [element map checksum contract](./mokly-element-map-checksum.md) defines
the tag digest, the tag checksum, and the text digest.

## Routes

The [element map routes contract](./mokly-element-map-routes.md) defines the
path of each map and the routes that deliver the map.

## Reads

The frame's map is the map that every element inspection rule uses for a
frame. For a saved view, it is the map of the view's document key. For a
control preview of Serve, it is the map at one fixed path under the preview's
render id, such as `/mokly-viewer/components/renders/<render-id>/elements.json`.
The viewer keeps the map of a saved view for its document key until its source
changes. It keeps a preview's map for that preview, apart from the saved view's
map.

The viewer reads the frame's map when the frame first shows in Inspect, or in
another tab on the frame's
[first element interaction](./mokly-viewer-element-selection.md#maps). While a
host listens to `onInstanceHover` or `onInstanceClick`, the viewer reads the
map and runs the [runtime check](./mokly-frame-elements.md#runtime-check) of
each frame that shows, in every tab. It sends an ordinary GET to the source
origin, with the credentials of the
[fetch rules](./mokly-shell-fences.md#fetch-and-fences), or passes the read to
its [host transport](./mokly-shell-fences.md#host-transport). It accepts the
answer only when its final URL is the map's URL, its status is OK, and its
content type is `application/json`.

A failed read, an answer that fails these checks, and an
[invalid map](#valid-maps), such as a map with another `schemaVersion`, make
element details unavailable for the frames of that map. They are not a version
failure of the catalogue, and component inspection goes on. Such a read emits
no `onError`, because the Selection section already names the state. A host
call that needs the map rejects under its own rules. The viewer keeps a 404 or
a 410 answer at the map's URL, for a saved view and for a control preview, and
an invalid map, because none of them changes for one document key or one
render. After any other failure, it reads the map again at the next of these
moments: when a frame next shows in Inspect or while a host listens, or in
another tab on its next element interaction.

Decision: the viewer keeps a 410 as it keeps a 404, because a 410 is at least
as final as a 404, so one kept rule fits HTTP. A read again after a saved
map's 410 was rejected.

Decision: a preview's map has a fixed path under its render id, because a
preview has no document key, and the saved view's map keeps old classes after a
prop edit. A map URL or the map in the render response, and a document key for
each preview, were rejected, because they add a response field, a second read
path, or a second meaning of the document key.

Decision: a host that listens to hover or click gets the reads, so these events
name the element under the pointer in every tab and only such a host pays for
the reads. Reads only in Inspect, at each first show, or at the first event, and
a viewer prop, were rejected, because they name no element on other frames,
cost reads without a host, miss the first event, or add a public prop.

### Valid Maps

The [element map validity contract](./mokly-element-map-validity.md) gives the
rules of a valid map, which every reader checks.

## Related Docs

- [Frame elements](./mokly-frame-elements.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Element references](./mokly-element-references.md)
- [Element map routes](./mokly-element-map-routes.md)
- [Element map validity](./mokly-element-map-validity.md)
- [Element map checksum and digest](./mokly-element-map-checksum.md)
- [Format versions](./mokly-format-versions.md)
- [Component usage records](./mokly-component-usage-records.md)
