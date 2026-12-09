# Frame Elements

Status: `postMessageAdapter` still rejects some invalid element requests with `invalid-message`, such as a list of more than 1,024 numbers or a negative number, where this page states another code, until [the request codes item](../../plans/follow-ups/element-request-codes-differ-by-adapter.md) gives both adapters the same codes.

This continues the [viewer frame adapter contract](./mokly-frame-adapter.md).
It defines the element methods of a mounted frame. The
[element map contract](./mokly-element-map.md#element-numbers) defines the
element numbers, the tag checksum, and the map that the viewer reads.

## Public Interface

```ts
interface ElementCheck {
  count: number;
  tagChecksum: number;
}
interface ElementBoundary {
  element: number;
  boxes: readonly Box[];
}
interface MountedFrame {
  checkElements?(check: ElementCheck): Promise<void>;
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
[the element under the pointer](#element-under-the-pointer) defines.

`sameOriginAdapter` and version 6 `postMessageAdapter` mounts implement every
method of this page. Both use one runtime to number, hit-test, and measure
elements. A custom adapter can omit these methods. The viewer uses element
support only on a mount that has every method of this page. A mount without
them keeps component inspection.

Element requests and element events need the same ready usage as instance
inspection, under the [usage rule](./mokly-frame-usage.md#inspection-needs-usage).
The methods reject
with the frame error codes of the adapter contract, and obsolete or disposed
work follows its rules too. A result carries numbers only: element numbers,
boxes, and box-model values. No tag, text, attribute, or selector leaves the
frame. The viewer reads each element's details from the map.

## Runtime Check

`checkElements(check)` carries the count and the tag checksum of
[the frame's map](./mokly-element-map.md#reads). The frame computes both for
its document, under the rules of the element map contract. It resolves when
both match, and it rejects with `invalid-boundary` when either differs. The
viewer calls it before the first other element request of a mount, and again
when the [map rules](./mokly-viewer-element-selection.md#maps) say.

Each later element request compares the count and the tag checksum of the
last passed check with the document as it is when the frame answers. A failed
check clears those values. A request rejects with `invalid-boundary` when the
mount has no such values, or when the document no longer matches them.
Component inspection goes on in both cases.

Element events use the same values, under
[the element under the pointer](#element-under-the-pointer). Element requests
and element events therefore use a number only while the document has the
count and the tag checksum of a passed check. A change of the page that keeps
both values is outside what the check can see.

Decision: a count and a checksum, not a check of each element, because they
cost one message, and the checksum finds a moved element that changes the
order of the tag names.

## Element Under The Pointer

A `hover` or `click` event can carry `element`: the number of the element
under the pointer, in the document as it is at that event. It is the
innermost numbered element that holds the event's target: the target of the
browser's own hit test, or the activated element of a click without a pointer
position. An event has no `element` when the target is `body`, `html`, or no
numbered element. `key` follows the hover rule of the adapter contract in
every mode, and `element` names the element under the pointer whatever the
mode.

An event carries `element` only when the mount's last runtime check passed
and the document at the event still has the count and the tag checksum of
that check. These are the values that element requests compare. A mount with
no passed check reports no `element`. When the document has those values
again, its events carry `element` again.

Decision: the frame withholds an element's number when the page no longer
matches the check, because the number can name another element of the map. A
number paired with the count and the checksum at the event was rejected,
because each host would then have to compare them.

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

The viewer reads the details of an event's element from the map that it
checked for the mount. Each element request for that number checks the
document again when the frame answers.

## Measurement

`listElementBoundaries(elements)` resolves with one `ElementBoundary` for
each listed number, sorted by number. `boxes` holds one box for each fragment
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

A list holds at most 1,024 numbers, each once. A result holds at most 8,192
boxes, with at most 64 boxes for each element, within the box bounds of the
wire. A larger result rejects with `limit`. A number at or above the checked
count rejects with `missing-instance`, as an absent instance key does. The
frame never cuts a list or a box short. The viewer measures again after a
`geometry` event, as it lists instance boundaries again.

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
a numbered element, so a link in the page does not navigate. The frame's
[input listeners](./mokly-frame-canvas-input.md#input-listeners) say which
listener of the page can hear such a click first. The stop needs no passed
runtime check, so it also covers a click whose event reports no `element`. The
click reports `element` under the rule of
[the element under the pointer](#element-under-the-pointer). A stopped click
with neither a key nor an element sends no event.

An instance box limit leaves the element pick active. For this limit, the
pick sends `hover` and `click` with `key: null` and `boxes: []`. The frame
suppresses the `limit` event. A usage or marker error ends the pick, also
when a request meets it. The request rejects with its code.

The viewer never runs an element pick and an instance pick in one frame at
the same time. It sets the instance mode `off` before it starts an element
pick.

## Wire Messages

Version 6 of the [frame probe wire](./mokly-frame-probe-wire-v6.md) adds these
element messages, and the `inspect` message of the
[Inspect state](./mokly-frame-inspect-state.md).

| Type                 | Direction | Additional fields                                           |
| -------------------- | --------- | ----------------------------------------------------------- |
| `check-elements`     | H → F     | `requestId`, `count: number`, `tagChecksum: number`         |
| `list-elements`      | H → F     | `requestId`, `elements: number[]`                           |
| `element-boundaries` | F → H     | `requestId`, `boundaries: ElementBoundary[]`, `more?: true` |
| `measure-element`    | H → F     | `requestId`, `element: number`                              |
| `scroll-to-element`  | H → F     | `requestId`, `element: number`                              |
| `pick-elements`      | H → F     | `requestId`, `active: boolean`                              |
| `inspect`            | H → F     | `requestId`, `on: boolean`                                  |

`check-elements`, `scroll-to-element` and `pick-elements` return `ack` or
`error`. `inspect` returns `ack`. The probe answers `inspect` also when its
published map is missing or reports an error, as it answers
`measure-content`. `list-elements` returns `element-boundaries` or `error`. A
list whose reply passes the message cap comes as several `element-boundaries`
messages with `more`, under the
[list parts rules](./mokly-frame-probe-wire-v6.md#list-parts).
`measure-element` returns the version 4 `box-model` reply or `error`.
`ElementBoundary` has exactly the fields `element` and `boxes`. The
boundaries hold each requested number once, sorted by number, and their boxes
follow the box bounds of version 3.

`hover` and `click` also accept the optional field `element`, and `click`
accepts `key: null` with an empty `boxes` list. A `click` carries a key, an
element, or both. `count` is an integer from 0 to 1,000,000, and `tagChecksum`
an integer from 0 to 4,294,967,295. Each element number is an integer from 0
to 999,999. The probe reports no `element` for an element whose number is
1,000,000 or more. An `elements` list holds at most 1,024 unique numbers. A
result holds at most 8,192 boxes, with at most 64 boxes for each element.

The errors keep the codes of version 3. A failed or missing runtime check
gets `invalid-boundary`, a number at or above the checked count gets
`missing-instance`, and a result outside the bounds gets `limit`. Element data
contains element numbers, the count, the checksum, and boxes only, never a
tag, text, attribute, or selector.

## Related Docs

- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Element map](./mokly-element-map.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Frame box model](./mokly-frame-box-model.md)
- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame probe wire protocol v6](./mokly-frame-probe-wire-v6.md)
- [Frame Inspect state](./mokly-frame-inspect-state.md)
