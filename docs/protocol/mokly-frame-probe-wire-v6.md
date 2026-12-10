# Frame Probe Wire Protocol v6

This continues the
[frame probe handshake and wire protocol](./mokly-frame-probe-wire.md). It
defines version 6 of the wire: its element messages, its Inspect state
message, its list replies in parts, its external link event, and its pointer event.

## Version 6

Version 6 keeps the messages and rules of
[version 5](./mokly-frame-probe-wire.md#wire-protocol-v5). Its envelope
carries `version: 6`. It adds requests and replies for element inspection.
Hover and click can carry `element`. A click can carry `key: null` with empty
boxes when it carries `element`. See
[element messages](./mokly-frame-elements.md#wire-messages) and
[element pick](./mokly-frame-elements.md#element-pick).

Version 6 also adds the `inspect` request, which turns the frame's
[Inspect state](./mokly-frame-inspect-state.md) on and off. The
[wire messages](./mokly-frame-elements.md#wire-messages) give its fields and
its reply.

Version 6 also adds the `external-link` event. A `subscribe` request can name
it, and its list holds at most 14 unique names. The probe sends
`external-link` with one field, `url`, under the
[external link rules](./mokly-frame-link-navigation.md#external-links).

## Pointer

Version 6 also adds the `canvas-pointer` event. A `subscribe` request can name it.

| Type             | Direction | Additional fields                                                              |
| ---------------- | --------- | ------------------------------------------------------------------------------ |
| `canvas-pointer` | F → H     | `x: number \| null`, `y: number \| null`, `scrollX: number`, `scrollY: number` |

`x`, `y`, `scrollX` and `scrollY` are finite numbers in
`[-1000000, 1000000]`. `x` and `y` are both numbers or both null. The host
ignores a pointer message with an invalid value or an extra field, as it
ignores other malformed event messages. The probe reports the pointer and the
scroll position under the
[canvas pointer rules](./mokly-frame-canvas-pointer-focus.md#pointer). It
sends at most one pointer message per animation frame and at most 60 per
second.

Decision: `canvas-pointer` joins version 6, not version 5, because version 5
shipped in a release, and its probe refuses a subscription that names an event
that it does not know.

## List Parts

`boundaries` and `element-boundaries` accept the field `more`, whose only
value is `true`. A list whose reply fits one message comes as one reply
without `more`. A list whose reply passes the 262,144-byte
[message cap of version 3](./mokly-frame-probe-wire.md#wire-protocol-v3)
comes in parts. Each part is one message within the message cap. The parts of
one list come from one measurement.

Every part carries the `requestId` of its request. Each part except the last
carries `more: true`, and the last part has no `more`. The parts come in the
order of the list. Each part holds at least one boundary.

An instance boundary can continue in the next part. That part then starts
with a boundary of the same key, which holds the next ranges of that key. A
range and an element boundary never split. Each holds at most 64 boxes, and
64 boxes always fit one message.

## Joined List

The host joins the parts in order. A boundary that continues in the next part
joins with the first boundary of that part, and the joined boundary holds the
ranges of both in order. The joined list meets every rule that one reply of
its type meets. A part that breaks these rules, or a joined list that breaks a
rule of its type, fails the request with `invalid-message`.

A request stays pending until its last part comes. It counts among the 16
pending requests until then. The reply limit of five seconds runs from the
request to its last part. `postMessageAdapter` therefore returns every list
within the bounds of the wire, as `sameOriginAdapter` does.

Decision: a list that passes the message cap comes in parts, so both adapters
return the same lists. A larger message size was rejected, because the host
would parse a forged message of more than a megabyte before it knows its type.
A lower fixed total was rejected, because it refuses lists that Serve and the
static build inspect today. A byte rule was rejected, because one list could
pass at one zoom and fail at another.

Decision: one optional field, and whole ranges and element boundaries in each
part, because the usual reply stays as it is and the probe needs the fewest
bytes. Parts of one JSON text were rejected, because the host would then parse
JSON from inside a string.

## Related Docs

- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame probes of earlier releases](./mokly-frame-probe-wire-earlier.md)
- [Frame elements](./mokly-frame-elements.md)
- [Frame Inspect state](./mokly-frame-inspect-state.md)
- [Frame canvas pointer and focus](./mokly-frame-canvas-pointer-focus.md)
- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame probe](./mokly-frame-probe.md)
