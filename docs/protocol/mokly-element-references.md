# Element References

Status: An absent instance key still makes `highlightInstances` and `scrollToInstance` reject without the `missing-instance` code, until [the instance rejections item](../../plans/follow-ups/instance-call-rejections-lack-missing-instance.md) gives them the code. A description's `position` still comes from the visible boxes of the element and of its owner's top elements, after clipping and covers, so a scroll changes it, until [the scroll position item](../../plans/follow-ups/element-position-changes-with-scroll.md) decides what a description keeps.

An element reference is what a host keeps of a chosen element, such as the
element of a comment. The reference describes the element. The viewer finds
the described element in the live
[element layers](./mokly-frame-elements.md#element-layers) of a frame. This
page defines the description, how the viewer makes one, and how it matches
one.

## Element Reference

```ts
type ElementOwner =
  { kind: "root" } | { kind: "instance" | "slot"; key: string; copy: number };
interface ElementRef {
  screenPath: string;
  stepIndex?: number;
  viewport: "mobile" | "desktop";
  colorScheme: "light" | "dark";
  /** The owner region, or null for an element outside every region. */
  owner: ElementOwner | null;
  /** The child indexes from the owner region down to the element. */
  path: readonly number[];
  tag: string;
  id: string | null;
  className: string | null;
  /** The own-text digest. */
  text: number;
  /** The element's place in the owner box, or null without a box. */
  position: { x: number; y: number } | null;
}
type ElementMatch = "exact" | "guess";
```

An `ElementRef` has the scope fields of an
[`InstanceRef`](./mokly-instances.md#identity-and-scope): the entry path, the
flow step when present, the viewport, and the colour scheme. The other fields
describe the element in its owner region.

- `owner` is the element's owner region. `root` is the root region of a
  component's own page. An instance region or a slot region gives its kind,
  its key, and `copy`: the place of the region, from 0, among the regions of
  that kind and key in the order of the view's
  [usage records](./mokly-component-usage-records.md#ownership-and-ordering).
  `owner` is null for an element outside every region.
- The **top elements** of an owner are its layers whose parent has another
  owner, or which are children of `body`. `path` starts with the index of the
  element's top element among the top elements of its owner, in tree order.
  Each next index gives the next element on the way down, among the layers
  whose parent is the element before it, in tree order. Each index counts
  from 0.
- `tag`, `id`, `className`, and `text` are the values of the element's
  [layer](./mokly-frame-elements.md#element-layers).
- The **owner box** is the smallest rectangle that holds the border boxes of
  the owner's top elements. `position` is the top-left corner of the
  element's first box minus the top-left corner of the owner box, in CSS
  pixels. It is null when the element or the owner renders no box.

A description holds no document key and no build identity. The viewer matches
it against the frame that shows its scope, in whatever build that frame
shows.

## Making A Description

The viewer makes a description from the layers and the measurement of the
element's frame. A host gets one in the `element` of `onInstanceHover` and
`onInstanceClick`, and from an element pick, under the
[element host features](./mokly-viewer-element-host-features.md). The viewer
makes the description at the event, so that it describes the page as the
reader saw it.

## Matching

The viewer matches a description against the layers of a mounted Current
frame whose scope matches the description, as an instance marker's scope
matches. It uses the layers as the frame last listed them, and it matches
again after each list. It matches in these steps:

1. It finds the owner region. A null owner is the region outside every
   region. A `root` owner is the root region. An instance or slot owner is the
   region of that kind and key at the place `copy`. When the frame has no such
   region, the result is `unavailable`.
2. It follows `path` from the owner's top elements. When the path ends on an
   element whose tag, `id`, `class`, and text digest equal the description's,
   the result is that element, an `exact` match.
3. Otherwise it scores each layer of the owner region with the description's
   tag. Equal `id`, `class`, and text digest, a path that differs in fewer
   indexes, and a position near the description's give points. The best
   candidate is the result, a `guess` match, when its score reaches the
   minimum and leads the next score by at least the lead.
4. Otherwise the result is `unavailable`.

The viewer fixes the weights, the minimum, and the lead. They are integers,
so every platform gives the same answer, and the tests hold them.

A match is stale when the frame lists its layers again or resets them before
the viewer uses the match, or when the frame answers a request for a matched
or measured element with `missing-instance`, because the page removed the
element. The viewer then waits for the frame's next list, which the frame's
`layers` event starts, and matches again in that list. A highlight of several
frames matches again only the frames whose match is stale, and it changes
only when the match of each frame comes from the frame's latest list. A stale
match is never `unavailable`: only the latest list can make a result
`unavailable`.

Decision: the viewer matches again, and does not clear a highlight or fail a
call, because a page that replaces an element, such as on a render, often
holds an equal element that the description still matches.

Decision: the viewer matches a description against the live layers, in
TypeScript, because a host keeps a description and the viewer already holds
the layers. A Rust crate on the server and the same crate in WebAssembly were
rejected, because both need element numbers that the build shares. A match in
the frame was rejected, because the probe has a size budget and runs beside
the page's scripts.

Decision: a description, not an element number, because no number is shared
between the build, the frame, and the host. A description survives a new
build, an inserted element, and a style edit, and the match says when it is a
guess. A key from the owner and the tag path alone was rejected, because an
insert among equal siblings moves it to a neighbour with no sign. A unique
identity only was rejected, because most elements have none in their owner
region.

## Results

A match has one of three results:

- `exact`: the element at the description's path has the same tag, `id`,
  `class`, and text digest.
- `guess`: the scored candidate. A host shows it as a guess.
- `unavailable`: no frame shows the scope, the frame has no element layers,
  the owner region is gone, or no candidate qualifies.

An [element marker](./mokly-viewer-element-host-features.md#markers-highlights-and-scroll)
reports the kind of its match. A highlight and a scroll use the same match. A
host that keeps a description across builds needs no other step, because the
viewer matches against the build that it shows. The server cannot match a
description without a browser.

## Related Docs

- [Frame elements](./mokly-frame-elements.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Element host features](./mokly-viewer-element-host-features.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
- [Component instance identity](./mokly-instances.md)
