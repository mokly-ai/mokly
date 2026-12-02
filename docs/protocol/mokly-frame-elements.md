# Frame Elements

Status: The frame probe and `postMessageAdapter` have no element methods and report no `element` yet. [Milestone 6 of the element inspection plan](../../plans/element-inspection.md#milestone-6-frame-probe-element-messages) adds them. `sameOriginAdapter` follows this page.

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

Both built-in adapters implement every method of this page with their one
shared runtime, so they number, hit-test, and measure elements in the same
way. A custom adapter can omit them. The viewer uses element support only on
a mount that has every method of this page. A mount without them shows no
element details, and its component inspection stays.

Element requests and element events need the same ready usage as instance
inspection, under the [usage rule](./mokly-frame-usage.md#inspection-needs-usage).
The methods reject
with the frame error codes of the adapter contract, and obsolete or disposed
work follows its rules too. A result carries numbers only: element numbers,
boxes, and box-model values. No tag, text, attribute, or selector leaves the
frame. The viewer reads each element's details from the map.

## Runtime Check

`checkElements(check)` carries the count and the tag checksum of the map
that the viewer read for the mount's document key. The frame computes both
for its document, under the rules of the element map contract. It resolves
when both match, and it rejects with `invalid-boundary` when either differs.
The viewer calls it before the first other element request of a mount.

Each later element request compares the values of the last check with the
document as it is when the frame answers. A request rejects with
`invalid-boundary` when no check passed on the mount, or when the document no
longer matches those values. Component inspection goes on in both cases. A
consumer script or a parser difference that changes the page therefore
cannot point the viewer at the wrong element.

Decision: a count and a checksum, not a check of each element, because they
cost one message, and the checksum finds a moved element that keeps the
count.

## Element Under The Pointer

Each `hover` and `click` event carries `element`: the number of the element
under the pointer, in the document as it is at that event. It is the
innermost numbered element that holds the event's target: the target of the
browser's own hit test, or the activated element of a click without a pointer
position. An event has no `element` when the target is `body`, `html`, or no
numbered element. `key` follows the hover rule of the adapter contract in
every mode, and `element` names the element under the pointer whatever the
mode.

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

The viewer uses an element number of an event only for a mount whose runtime
check passed, and only through element requests, which the frame checks
again.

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

## Element Pick

`pickElements(true)` starts an element pick in the frame, and
`pickElements(false)` ends it without an event. While the pick is active, a
click on a numbered element reports that element, and the frame stops the
click's default action, so a link in the page does not navigate. Escape ends
the pick with `pick-end`, as it ends an instance pick, and sends no `escape`
canvas key.

An instance box limit leaves the element pick active. For this limit, the
pick sends `hover` and `click` with `key: null` and `boxes: []`. The frame
suppresses the `limit` event. A usage or marker error ends the pick.

The viewer never runs an element pick and an instance pick in one frame at
the same time. It sets the instance mode `off` before it starts an element
pick.

## Wire Messages

Version 5 of the [frame probe wire](./mokly-frame-probe-wire.md#wire-protocol-v5)
adds these element messages.

| Type                 | Direction | Additional fields                                   |
| -------------------- | --------- | --------------------------------------------------- |
| `check-elements`     | H → F     | `requestId`, `count: number`, `tagChecksum: number` |
| `list-elements`      | H → F     | `requestId`, `elements: number[]`                   |
| `element-boundaries` | F → H     | `requestId`, `boundaries: ElementBoundary[]`        |
| `measure-element`    | H → F     | `requestId`, `element: number`                      |
| `scroll-to-element`  | H → F     | `requestId`, `element: number`                      |
| `pick-elements`      | H → F     | `requestId`, `active: boolean`                      |

`check-elements`, `scroll-to-element` and `pick-elements` return `ack` or
`error`. `list-elements` returns `element-boundaries` or `error`.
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
