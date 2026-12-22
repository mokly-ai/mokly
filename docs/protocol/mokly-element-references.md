# Element References

Status: An absent instance key still makes `highlightInstances` and `scrollToInstance` reject without the `missing-instance` code, until the instance rejections item (`plans/follow-ups/instance-call-rejections-lack-missing-instance.md`) gives them the code.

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

A description holds no document key and no build identity. The viewer matches
it against the frame that shows its scope, in whatever build that frame
shows. The viewer ignores each field of a stored description that this page
does not name.

## Making A Description

The viewer makes a description from the layers of the element's frame, as
the frame last listed them. A host gets one in the `element` of
`onInstanceHover` and `onInstanceClick`, and from an element pick, under the
[element host features](./mokly-viewer-element-host-features.md). The viewer
makes the description at the event, so that it describes the page as the
reader saw it. A hover or click event reaches the host at once, with its
description, in the order of its frame event.

The viewer measures nothing to make a description. A scroll, a clip, or
content that covers the element does not change a description.

Decision: a description holds no position, so no part of it depends on
layout. A position that the frame measures without clips, or with the scroll
offsets of its containers, was rejected, because it needs a measurement for
every description, and a later layout change of the owner still moves it.
The cost is that among equal siblings, a change of an element's own text can
leave its match `unavailable`.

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
3. Otherwise each layer of the owner region with the description's tag is a
   candidate, and the viewer scores it. An equal `id` gives 2 points, an
   equal `class` 2 points, and an equal text digest 5 points. Two null values
   are equal. The path gives 2 points, less 1 for each place where both paths
   hold an index and the indexes differ, and less 1 for each index that one
   path holds beyond the end of the other, and never fewer than 0 points. The
   best candidate is the result, a `guess` match, when its score is at least
   6, the minimum, and leads the next score by at least 2, the lead. A lone
   candidate needs only the minimum.
4. Otherwise the result is `unavailable`.

The weights, the minimum, and the lead are integers, so every platform gives
the same answer.

Decision: the minimum is 6, so that an element whose tag, `id`, `class`, and
path stay equal is still a guess after a change of its own text. A minimum of
7 was rejected, because such an element could then never be a guess.

Decision: the lead is 2, so that one path index alone, the only difference
between equal siblings, never decides a guess.

The viewer measures no element to match a description. A marker and a
highlight measure only the matched element, to draw it.

A match is stale when the frame lists its layers again or resets them before
the viewer uses the match, or when the frame answers a request for a matched
element with `missing-instance`, because the page removed the element. The
viewer then waits for the frame's next list, which the frame's `layers` event
starts, and matches again in that list. A highlight of several frames matches
again only the frames whose match is stale, and it changes only when the match
of each frame comes from the frame's latest list. A stale match is never
`unavailable`: only the latest list can make a result `unavailable`.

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
