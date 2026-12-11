# Frame Probe Wire Protocol v7

Status: Version 7 still carries the map-based `check-elements` request and element numbers of an element map beside the session ids, until [Milestone 3 of the element data plan](../../plans/element-data-from-the-page.md#milestone-3-viewer-reads-layers-from-the-frame) removes them.

This continues the
[frame probe handshake and wire protocol](./mokly-frame-probe-wire.md). It
defines version 7 of the wire: its element messages, which name elements by
session id, and its `layers` event.

## Version 7

Version 7 keeps the messages and rules of
[version 6](./mokly-frame-probe-wire-v6.md), except its element messages,
which this page replaces. Its envelope carries `version: 7`. It keeps the
`inspect` request, the `external-link` event, and the
[list parts](./mokly-frame-probe-wire-v6.md#list-parts) of version 6.

A `subscribe` request can also name `layers`, and its list holds at most 14
unique names. The probe sends `layers` under the
[layer change rule](./mokly-frame-elements.md#element-layers), at most one per
animation frame and at most 60 per second.

## Element Messages

| Type                 | Direction | Additional fields                                                        |
| -------------------- | --------- | ------------------------------------------------------------------------ |
| `list-layers`        | H → F     | `requestId`                                                              |
| `element-layers`     | F → H     | `requestId`, `layers: WireLayer[]`, `places: WirePlace[]`, `more?: true` |
| `list-elements`      | H → F     | `requestId`, `elements: number[]`                                        |
| `element-boundaries` | F → H     | `requestId`, `boundaries: ElementBoundary[]`, `more?: true`              |
| `measure-element`    | H → F     | `requestId`, `element: number`                                           |
| `scroll-to-element`  | H → F     | `requestId`, `element: number`                                           |
| `pick-elements`      | H → F     | `requestId`, `active: boolean`                                           |
| `layers`             | F → H     | none                                                                     |

```ts
type WireLayer = [
  element: number,
  tag: string,
  namespace: 0 | 1 | 2 | 3,
  parent: number | null,
  region: string | null,
  id: string | null,
  className: string | null,
  text: number,
];
type WirePlace = [region: string, parent: number | null, position: number];
```

Each `WireLayer` gives the fields of one
[element layer](./mokly-frame-elements.md#element-layers) in this order. The
namespace is 0 for HTML, 1 for SVG, 2 for MathML, and 3 for any other
namespace. Decision: an array for each layer, because a list of many elements
then needs the fewest bytes. The adapter gives each layer as an object.

`list-layers` returns `element-layers` or `error`. A list whose reply passes
the message cap comes as several `element-layers` messages with `more`, under
the list parts rules. Each part holds at least one layer or one place. The
host joins the layers of the parts in order, and then the places of the parts
in order. All parts of one list come from one state of the document.

The joined list meets these rules, or the request fails with
`invalid-message`:

- It holds at most 1,000,000 layers and at most 4,096 places.
- Each session id is an integer from 1 to 9,007,199,254,740,991, and it
  occurs once.
- Each parent is null or the session id of an earlier layer.
- Each tag is a string of 1 to 1,024 code points. Each `id` and each `class`
  is null or a string of at most 1,024 code points.
- Each text digest is an integer from 0 to 4,294,967,295.
- Each region id names a region of the mount's validated usage. A place names
  each such region at most once, and no layer names that region as its owner.
- Each place's parent is null or the session id of a layer. Its position is an
  integer from 0 to the number of layers whose parent equals the place's
  parent.

`list-elements` returns `element-boundaries` or `error`. `ElementBoundary` has exactly the fields
`element` and `boxes`. The boundaries hold each requested session id once,
sorted by id, and their boxes follow the box bounds of version 3.
`measure-element` returns the version 4 `box-model` reply or `error`.
`scroll-to-element` and `pick-elements` return `ack` or `error`.

`hover` and `click` accept the optional field `element`, a session id. A
`click` accepts `key: null` with an empty `boxes` list, and a `click` carries
a key, an element, or both. An `elements` list holds at most 1,024 unique
session ids. A result holds at most 8,192 boxes, with at most 64 boxes for
each element.

The errors keep the codes of version 3. A session id that the frame does not
hold gets `missing-instance`, and a result or a list outside the bounds gets
`limit`. Version 7 has no element check request.

The element data of version 7 follows the
[trust rule](./mokly-frame-elements.md#trust-rule) of the frame elements
contract. The other inspection data keeps the rule of version 3.

## Related Docs

- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame probe wire protocol v6](./mokly-frame-probe-wire-v6.md)
- [Frame elements](./mokly-frame-elements.md)
- [Frame probes of earlier releases](./mokly-frame-probe-wire-earlier.md)
- [Frame probe](./mokly-frame-probe.md)
