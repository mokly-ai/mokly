# Frame Elements

Status: No frame lists its element layers or binds session ids yet, and the frames still number elements against an element map and run a runtime check, until [Milestone 2 of the element data plan](../../plans/element-data-from-the-page.md#milestone-2-frame-element-layers) builds the layers. `postMessageAdapter` still rejects some invalid element requests with `invalid-message`, such as a list of more than 1,024 elements or a negative number, where this page states another code, until [the request codes item](../../plans/follow-ups/element-request-codes-differ-by-adapter.md) gives both adapters the same codes.

This continues the [viewer frame adapter contract](./mokly-frame-adapter.md).
It defines the element methods of a mounted frame: the element layers of its
live document, and the requests that measure, scroll to, and pick an element.

## Public Interface

```ts
interface ElementLayer {
  /** The session id of the element. */
  element: number;
  tag: string;
  namespace: "html" | "svg" | "mathml" | "other";
  /** The session id of the parent layer, or null for a child of `body`. */
  parent: number | null;
  /** The `r-n` id of the owner region, or null outside every region. */
  region: string | null;
  id: string | null;
  className: string | null;
  /** The own-text digest. */
  text: number;
}
interface RegionPlace {
  region: string;
  parent: number | null;
  position: number;
}
interface ElementLayers {
  layers: readonly ElementLayer[];
  places: readonly RegionPlace[];
}
interface ElementBoundary {
  element: number;
  boxes: readonly Box[];
}
interface MountedFrame {
  listElements?(): Promise<ElementLayers>;
  listElementBoundaries?(
    elements: readonly number[],
  ): Promise<readonly ElementBoundary[]>;
  elementBoxModel?(element: number): Promise<InstanceBoxModel | null>;
  scrollToElement?(element: number): Promise<void>;
  pickElements?(active: boolean): Promise<void>;
}
```

The methods extend the `MountedFrame` of the adapter contract. Its `hover`
and `click` events carry the optional `element` that
[the element under the pointer](#element-under-the-pointer) defines. Its
`FrameEvent` adds `{ type: "layers" }`, which says that the layers changed.

`sameOriginAdapter` and version 7 `postMessageAdapter` mounts implement every
method of this page. The same-origin adapter reads the frame's document
directly. The cross-origin adapter asks the
[frame probe](./mokly-frame-probe.md) under the
[version 7 messages](./mokly-frame-probe-wire-v7.md#element-messages). Both
give the same results for one document. A custom adapter can omit these
methods. The viewer uses element support only on a mount that has every
method of this page. A mount without them keeps component inspection.

Element requests and element events need the same ready usage as instance
inspection, under the [usage rule](./mokly-frame-usage.md#inspection-needs-usage).
The methods reject with the frame error codes of the adapter contract, and
obsolete or disposed work follows its rules too.

## Element Layers

`listElements()` resolves with the layers of the document as it is when the
frame answers. The layers hold one entry for each element under `body`, in
tree order. The `body` element has no layer. A parent therefore always comes
before its children.

- The list skips HTML `template` elements and their content.
- An HTML `noscript` element has a layer, but its content has none.
- The head has no layers.
- The list holds the light tree only. The content of a shadow root has no
  layer.

`tag` is the element's local name. `namespace` names the HTML, SVG, or MathML
namespace, and `other` names any other namespace. `id` and `className` are the
current values of the `id` and `class` attributes, or null when the element
has no such attribute. `text` is the [own-text digest](#own-text-digest).

`region` is the owner region of the element: the innermost instance, slot, or
root region of the mount's usage that holds the element, from the
[range markers](./mokly-frame-probe.md#range-markers). An element outside
every region has the region null.

`places` gives the place of each region of the mount's usage that holds no
layer, such as an instance that renders nothing or a slot that holds only
text. `parent` is the session id of the nearest layer that holds the region,
or null when no layer holds it. `position` is the number of children of that
layer, or of `body`, that have a layer and come before the region in tree
order. A region inside an HTML `template` has the place of the `template`. A
region that holds a layer, also only in a region inside it, has no place.

A list holds at most 1,000,000 layers. A larger list rejects with `limit`, and
the frame never cuts a list short. The frame cuts a tag, an `id`, or a `class`
value to its first 1,024 code points.

Decision: the frame reports the layers of its live document. A map file beside
each view, or in the page head, was rejected, because it repeats data that the
page already holds. A parse of the stored page in the viewer, and a frame
report with numbers that the build shares, were rejected, because the live
page can break such numbers with no sign.

The frame emits a `layers` event after a change of the layers or the places.
A change of a layer is an element that comes, goes, or moves, a new `id` or
`class` value, or a new own text. The events coalesce to one per animation
frame, at most 60 per second. The viewer lists the layers again after the
event. Decision: an event of its own, not the `geometry` event, because a
`geometry` event comes after each scroll and resize, which change no layer.

## Session Ids

The frame gives an element a session id when it first reports the element, in
a list or in an event. The id is bound to the element's node for the life of
the document. A moved element keeps its id. A new element gets a new id,
also when it takes the place of a removed one. The frame never reuses an id in
one document. Each id is an integer from 1 to 9,007,199,254,740,991.

A request names an element by its session id. An id that the frame never
gave, or whose element is no longer in the light tree under `body`, rejects
with `missing-instance`, as an absent instance key does.

Decision: ids bound to the nodes, because a request then names the element
that the reader chose, also after an insert or a swap of two siblings. Numbers
from the build were rejected, because they can name another element after a
change of the page. An id attribute on each element was rejected, because it
adds bytes to every page.

## Own-Text Digest

The own-text digest is a 32-bit FNV-1a hash: the offset basis is 2166136261,
the prime is 16777619, and the value is an unsigned 32-bit integer. It hashes
the UTF-8 bytes of the element's own text. The own text joins the element's
child text nodes in tree order. Each run of ASCII whitespace becomes one
space, and the leading and trailing spaces go. An HTML `noscript` element has
no own text. An element without own text has the digest of the empty string, 2166136261.

Decision: a short non-cryptographic hash, because the frame probe has no room
for SHA-256, and the digest only tells siblings apart. The digest holds no
text.

## Trust Rule

The frame is not trusted. A version 7 frame sends the tag, the namespace, the
`id` and `class` values, the region id, the parent, and the text digest of
each layer. It sends no text, no other attribute, no HTML, no CSS, and no URL.
Whether a frame sends the source line of an element that an HTML file wrote
waits for decision 3 of the
[element data plan](../../plans/element-data-from-the-page.md#3-source-lines-of-html-elements-without-maps).

The viewer validates each list under the
[version 7 rules](./mokly-frame-probe-wire-v7.md#element-messages). It shows
the tags and the `id` and `class` values as plain text only. It never uses
them as HTML, as a selector, as a URL, or as a style. Each value has at most
1,024 code points, and a list at most 1,000,000 layers.

A page can therefore mislabel its own layers, for example with a wrong tag or
a wrong parent. The viewer then shows and matches the page's labels for the
frame of that page only. Decision: the viewer accepts this, because the page
is the content under inspection, and its scripts can already change what the
frame shows. The strings stay plain text and bounded, so a page cannot run
code in the viewer or reach another frame.

## Element Under The Pointer

A `hover` or `click` event can carry `element`: the session id of the element
under the pointer, in the document as it is at that event. It is the
innermost layer that holds the event's target: the target of the browser's
own hit test, or the activated element of a click without a pointer position.
An event has no `element` when the target is `body`, `html`, or no layer.
`key` follows the hover rule of the adapter contract in every mode, and
`element` names the element under the pointer whatever the mode.

In mode `off`, a click with no instance under the pointer carries
`key: null` and empty `boxes`. In mode `highlight` or `pick`, hover and click
report only the keys of the latest `highlight` call, so a click outside them
sends no event. A click with neither a key nor an element sends no event.
Hover exit carries `key: null`, empty `boxes`, and no `element`.

The frame measures no element for a hover or a click. It measures an element
only on request, so hover and click keep reusing the last instance
measurement under the [wire's reuse rule](./mokly-frame-probe-wire.md#wire-protocol-v3).
Decision: the browser's own hit test, because one measurement of a large page
can take longer than a frame.

## Measurement

`listElementBoundaries(elements)` resolves with one `ElementBoundary` for
each listed session id, sorted by id. `boxes` holds one box for each fragment
of the element's border box, such as each line of an inline element that
wraps, under the box and clipping rules of the adapter contract. An element
that renders no box has an empty list.

`elementBoxModel(element)` measures one element under the
[frame box model rules](./mokly-frame-box-model.md): its border box, and the
widths of its border and its padding on each side. It resolves with null when
the element renders no box.

`scrollToElement(element)` scrolls the element's first box into the nearest
view, including inner scroll containers. An element without boxes is a
successful no-op.

A list holds at most 1,024 session ids, each once. A result holds at most
8,192 boxes, with at most 64 boxes for each element, within the box bounds of
the wire. A larger result rejects with `limit`. The frame never cuts a list or
a box short. The viewer measures again after a `geometry` event, as it lists
instance boundaries again.

Both adapters return every list within these bounds. A cross-origin reply that
passes the message cap comes in parts, under the
[list parts rules](./mokly-frame-probe-wire-v6.md#list-parts).

## Element Pick

`pickElements(true)` starts an element pick in the frame, and
`pickElements(false)` ends it without an event. Escape ends the pick with
`pick-end`, as it ends an instance pick, and sends no `escape` canvas key. A
usage update ends the element pick without an event. In `postMessageAdapter`,
a `pickElements` call settles under the rules of its
[state channel](./mokly-frame-adapter-cross-origin.md#state-channel).

While the pick is active, the frame stops the default action of each click on
an element with a layer, so a link in the page does not navigate. The frame's
[input listeners](./mokly-frame-canvas-input.md#input-listeners) say which
listener of the page can hear such a click first. The click reports `element`
under the rule of [the element under the pointer](#element-under-the-pointer).
A stopped click with neither a key nor an element sends no event.

An instance box limit leaves the element pick active. For this limit, the
pick sends `hover` and `click` with `key: null` and `boxes: []`. The frame
suppresses the `limit` event. A usage or marker error ends the pick, also
when a request meets it. The request rejects with its code.

The viewer never runs an element pick and an instance pick in one frame at
the same time. It sets the instance mode `off` before it starts an element
pick.

## Related Docs

- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame probe wire protocol v7](./mokly-frame-probe-wire-v7.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Element references](./mokly-element-references.md)
- [Frame box model](./mokly-frame-box-model.md)
