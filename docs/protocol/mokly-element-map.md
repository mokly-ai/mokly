# Element Map

Status: The viewer reads no maps yet. [Milestone 7 of the element inspection plan](../../plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) adds the reads.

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
  placement: number,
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
[usage records](./mokly-component-usage-records.md) record, at index `n`.
`kind` is `root` for the root region of a component's own page, `instance`
for an instance region, and `slot` for a slot region. `key` is the instance key
of an instance region, the slot key of a slot region, and null for the root
region. `placement` counts from 0 among the regions of the same kind and key,
in region order, because slot content that a component renders more than once
places one key more than once.

The map holds no text, no attribute value other than `id` and `class`, no CSS
rule, no absolute path, and no document key. Decision: only these values,
because the element details need no others, and each other value grows every
map. Decision: no document key in the map, because light and dark views
usually have the same body, so their maps have equal bytes, and a host can
store them once.

## Checksum And Digest

The tag checksum and the text digest are 32-bit FNV-1a hashes: the offset
basis is 2166136261 and the prime is 16777619, and each value is an unsigned
32-bit integer.

- The tag checksum hashes the UTF-8 bytes of each row's tag, in
  element-number order, with one zero byte after each tag.
- The text digest hashes the UTF-8 bytes of the element's own text. The own
  text joins the element's child text nodes in tree order. Each run of ASCII
  whitespace becomes one space, and the leading and trailing spaces go. An
  HTML `noscript` element has no own text. An element without own text has
  the digest of the empty string, 2166136261.

Decision: a short non-cryptographic hash, because the frame probe computes
the tag checksum and has no room for SHA-256, and the frame is not trusted
anyway. The checksum sits beside the count, because a moved element keeps the
count but shifts the numbers. The digest holds no text, and it lets the
[alignment](./mokly-element-references.md#alignment) tell siblings apart.

## Routes

The [element map routes contract](./mokly-element-map-routes.md) defines the
path of each map and the routes that deliver the map.

## Reads

The viewer reads a map when a frame first shows in Inspect, or in another tab on
the frame's [first element interaction](./mokly-viewer-element-selection.md#maps),
and keeps each map for its document key until its source changes.
It sends an ordinary GET to the source origin, with the credentials of the
[fetch rules](./mokly-shell-fences.md#fetch-and-fences), or passes the read to
its [host transport](./mokly-shell-fences.md#host-transport). It accepts the
answer only when its final URL is the map's URL, its status is OK, and its
content type is `application/json`.

A failed read, an answer that fails these checks, and an
[invalid map](#valid-maps), such as a map with another `schemaVersion`, make
element details unavailable for the frames of that document key. They are not
a version failure of the catalogue, and component inspection goes on. Such a
read emits no `onError`, because the Selection section already names the
state. A host call that needs the map rejects under its own rules. The viewer
keeps a 404 answer and an invalid map for the document key, because neither
changes for one key. After any other failure, it reads the map again when a
frame next shows in Inspect, or in another tab on its next element interaction.

### Valid Maps

Every reader checks each map under these rules. A map that breaks one rule is
invalid as a whole.

- `schemaVersion` is 1. A reader checks it before any other field, under the
  [version gate](./mokly-format-versions.md#rejection-before-interpretation).
- The file has at most 64 MiB, the
  [regular-file limit](./mokly-export.md#assembly-and-installation). A reader
  checks the size before it parses the JSON.
- The map is a JSON object with the fields of the [format](#format), each
  with its type. Every count, index, parent, and placement is a non-negative
  integer. A line and a column are integers of at least 1. The tag checksum
  and each text digest are integers from 0 to 4,294,967,295. The namespace is
  0, 1, or 2. A region has exactly three values, a row exactly eight, and a
  source exactly three. A reader ignores an object field that the format does
  not name.
- The map has at most 1,000,000 rows.
- `count` equals the number of rows.
- `tagChecksum` equals the [tag checksum](#checksum-and-digest) of the rows.
- Every string index of a row is less than the number of strings: the index
  of its tag, its `id`, its `className`, and its source path. Every region
  index is less than the number of regions.
- Every parent number is less than the element number of its row. Each element
  between a parent and its child in number order descends from that parent.
- A `root` region has a null `key`. An `instance` or a `slot` region has a
  string `key`. A map has at most one `root` region.
- The placement of each region equals the number of earlier regions in the
  table with the same kind and key.
- Each source path follows the path rules of the
  [invocation source](./mokly-instances.md#optional-invocation-source).

The viewer also checks the region table against the view's
[usage records](./mokly-component-usage-records.md). The table holds one
region for each range `r-n`, at index `n`, with the kind and the key of that
range. Only the viewer checks this rule, because the map reader of a host has
no usage records. The canonical form of the format, with its key order and
each string once in the order of its first use, is a rule for the writer, and
no reader checks it. One corpus of invalid maps and of maps that the core
writes tests every reader against these rules. A host that aligns two maps
follows no reference across a pair with an invalid map, under the
[element references contract](./mokly-element-references.md#implementation).

Decision: every reader checks each map of a supported version. Without the
check, an invalid map could loop a walk up its parents, show wrong element
details, or give a certain match from an invalid row. No check, and a
tolerant read that shows an invalid value as no value, were rejected. One
rule list and one shared corpus keep the readers from drifting apart.

## Related Docs

- [Frame elements](./mokly-frame-elements.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Element references](./mokly-element-references.md)
- [Element map routes](./mokly-element-map-routes.md)
- [Format versions](./mokly-format-versions.md)
- [Component usage records](./mokly-component-usage-records.md)
